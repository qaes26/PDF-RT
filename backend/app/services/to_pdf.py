"""To-PDF conversion engines (8 tools): Word, Excel, PowerPoint, HTML, TXT, JPG, PNG, Images."""

from __future__ import annotations

import base64
from html import escape as html_escape
import io
from pathlib import Path
import re
from typing import Any, Optional
from xml.sax.saxutils import escape as xml_escape

from bs4 import BeautifulSoup
from docx import Document as DocxDocument
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
import fitz
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageSequence
from pptx import Presentation
from pptx.enum.dml import MSO_FILL
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.enum.text import PP_ALIGN
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4, LETTER, landscape as rl_landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import Image as RLImage, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from xhtml2pdf import pisa

from app.models.schemas import CancelCheck, OutputArtifact, ProgressCallback, ToolResult
from app.services.utils import (
    check_cancel,
    contains_arabic,
    convert_with_soffice,
    find_arabic_font_path,
    get_page_dimensions,
    load_image_exif_corrected,
    register_reportlab_fonts,
    render_html_to_pdf_browser,
    report_progress,
    shape_arabic,
    unique_path,
)


def _pdf_page_count(pdf_path: Path) -> int:
    with fitz.open(str(pdf_path)) as doc:
        return doc.page_count


# ---------------------------------------------------------------------------
# 1. Word to PDF (.docx / .doc)
# ---------------------------------------------------------------------------

def _docx_alignment_css(align: Any, is_rtl: bool) -> str:
    if align == WD_ALIGN_PARAGRAPH.CENTER:
        return "center"
    if align == WD_ALIGN_PARAGRAPH.RIGHT:
        return "right"
    if align == WD_ALIGN_PARAGRAPH.LEFT:
        return "left"
    if align == WD_ALIGN_PARAGRAPH.JUSTIFY:
        return "justify"
    return "right" if is_rtl else "left"


def _docx_paragraph_is_rtl(p) -> bool:
    p_pr = p._p.pPr
    if p_pr is not None and p_pr.find(qn("w:bidi")) is not None:
        val = p_pr.find(qn("w:bidi")).get(qn("w:val"))
        if val not in ("0", "false", "off"):
            return True
    return contains_arabic(p.text)


def _docx_runs_to_html(p, doc: DocxDocument) -> str:
    fragments: list[str] = []
    # Extract inline drawings inside paragraph runs
    for run in p.runs:
        blips = run._element.findall(".//{http://schemas.openxmlformats.org/drawingml/2006/main}blip")
        for blip in blips:
            r_id = blip.get(qn("r:embed"))
            if r_id and r_id in doc.part.related_parts:
                part = doc.part.related_parts[r_id]
                mime = getattr(part, "content_type", "image/png") or "image/png"
                b64 = base64.b64encode(part.blob).decode("ascii")
                fragments.append(
                    f'<img src="data:{mime};base64,{b64}" '
                    'style="max-width:100%;height:auto;display:inline-block;margin:6px 0;" />'
                )

        text = run.text or ""
        if not text:
            continue
        safe = html_escape(text).replace("\n", "<br/>")
        styles: list[str] = []
        if run.bold:
            styles.append("font-weight:700")
        if run.italic:
            styles.append("font-style:italic")
        if run.underline:
            styles.append("text-decoration:underline")
        try:
            if run.font.color and run.font.color.rgb:
                styles.append(f"color:#{run.font.color.rgb}")
        except Exception:
            pass
        try:
            if run.font.size:
                pt = run.font.size.pt
                styles.append(f"font-size:{pt:.1f}pt")
        except Exception:
            pass

        if styles:
            fragments.append(f'<span style="{";".join(styles)}">{safe}</span>')
        else:
            fragments.append(safe)

    if not fragments and p.text:
        return html_escape(p.text).replace("\n", "<br/>")
    return "".join(fragments) or "&nbsp;"


def _docx_to_html(docx_path: Path, preserve_rtl: bool = True) -> str:
    doc = DocxDocument(str(docx_path))
    all_text = "\n".join(p.text for p in doc.paragraphs if p.text)
    doc_is_rtl = preserve_rtl and contains_arabic(all_text)

    body_parts: list[str] = []
    body = doc.element.body
    p_map = {p._element: p for p in doc.paragraphs}
    t_map = {t._element: t for t in doc.tables}

    for child in body:
        if child in p_map:
            p = p_map[child]
            style_name = (p.style.name or "").lower() if p.style else ""
            is_rtl = preserve_rtl and _docx_paragraph_is_rtl(p)
            align = _docx_alignment_css(p.alignment, is_rtl)
            dir_attr = 'dir="rtl"' if is_rtl else 'dir="ltr"'
            inner = _docx_runs_to_html(p, doc)

            if "title" in style_name and "sub" not in style_name:
                body_parts.append(f'<h1 {dir_attr} style="text-align:{align};font-size:22pt;margin:0 0 12px 0;">{inner}</h1>')
            elif style_name.startswith("heading 1"):
                body_parts.append(f'<h1 {dir_attr} style="text-align:{align};font-size:18pt;margin:14px 0 8px 0;">{inner}</h1>')
            elif style_name.startswith("heading 2"):
                body_parts.append(f'<h2 {dir_attr} style="text-align:{align};font-size:15pt;margin:12px 0 6px 0;">{inner}</h2>')
            elif style_name.startswith("heading"):
                body_parts.append(f'<h3 {dir_attr} style="text-align:{align};font-size:13pt;margin:10px 0 5px 0;">{inner}</h3>')
            else:
                body_parts.append(f'<p {dir_attr} style="text-align:{align};margin:0 0 8px 0;line-height:1.6;">{inner}</p>')

        elif child in t_map:
            tbl = t_map[child]
            tbl_text = " ".join(c.text for r in tbl.rows for c in r.cells)
            tbl_dir = 'dir="rtl"' if (preserve_rtl and contains_arabic(tbl_text)) else 'dir="ltr"'
            rows_html: list[str] = []
            for r_idx, row in enumerate(tbl.rows):
                tag = "th" if r_idx == 0 else "td"
                cells_html: list[str] = []
                for cell in row.cells:
                    cell_text = "<br/>".join(html_escape(cp.text) for cp in cell.paragraphs if cp.text or len(cell.paragraphs) == 1)
                    cell_dir = 'dir="rtl"' if (preserve_rtl and contains_arabic(cell.text)) else ""
                    bg = "#f1f5f9" if r_idx == 0 else "#ffffff"
                    cells_html.append(
                        f'<{tag} {cell_dir} style="border:1px solid #cbd5e1;padding:6px 8px;background:{bg};vertical-align:top;">{cell_text or "&nbsp;"}</{tag}>'
                    )
                rows_html.append(f"<tr>{''.join(cells_html)}</tr>")
            body_parts.append(
                f'<table {tbl_dir} style="width:100%;border-collapse:collapse;margin:10px 0 14px 0;font-size:10.5pt;">'
                f"{''.join(rows_html)}</table>"
            )

    html_dir = "rtl" if doc_is_rtl else "ltr"
    return (
        f'<!doctype html><html dir="{html_dir}"><head><meta charset="utf-8">'
        "<style>"
        "body{font-family:'Tahoma','Segoe UI','Arial','Noto Sans Arabic','DejaVu Sans',sans-serif;"
        "font-size:11.5pt;color:#0f172a;margin:0;padding:0;}"
        "h1,h2,h3{color:#1e293b;}"
        "table{page-break-inside:auto;} tr{page-break-inside:avoid;}"
        "</style></head><body>"
        f"{''.join(body_parts) or '<p>&nbsp;</p>'}"
        "</body></html>"
    )


def _docx_to_pdf_reportlab(docx_path: Path, pdf_path: Path) -> None:
    reg_font, bold_font = register_reportlab_fonts()
    doc = DocxDocument(str(docx_path))
    story: list[Any] = []
    style_ltr = ParagraphStyle("DocLTR", fontName=reg_font, fontSize=11, leading=16, alignment=TA_LEFT)
    style_rtl = ParagraphStyle("DocRTL", fontName=reg_font, fontSize=11, leading=16, alignment=TA_RIGHT)
    style_h_ltr = ParagraphStyle("DocHLTR", fontName=bold_font, fontSize=15, leading=20, alignment=TA_LEFT)
    style_h_rtl = ParagraphStyle("DocHRTL", fontName=bold_font, fontSize=15, leading=20, alignment=TA_RIGHT)

    p_map = {p._element: p for p in doc.paragraphs}
    t_map = {t._element: t for t in doc.tables}
    for child in doc.element.body:
        if child in p_map:
            p = p_map[child]
            txt = p.text.strip()
            if not txt:
                story.append(Spacer(1, 6))
                continue
            rtl = contains_arabic(txt)
            is_heading = p.style and "heading" in (p.style.name or "").lower()
            st = (style_h_rtl if rtl else style_h_ltr) if is_heading else (style_rtl if rtl else style_ltr)
            story.append(Paragraph(xml_escape(shape_arabic(txt)), st))
            story.append(Spacer(1, 4))
        elif child in t_map:
            tbl = t_map[child]
            data = []
            for row in tbl.rows:
                row_vals = []
                for cell in row.cells:
                    ct = cell.text.strip()
                    st = style_rtl if contains_arabic(ct) else style_ltr
                    row_vals.append(Paragraph(xml_escape(shape_arabic(ct)), st))
                data.append(row_vals)
            if data:
                t = Table(data, repeatRows=1)
                t.setStyle(
                    TableStyle(
                        [
                            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("PADDING", (0, 0), (-1, -1), 5),
                        ]
                    )
                )
                story.append(t)
                story.append(Spacer(1, 8))

    if not story:
        story.append(Paragraph(" ", style_ltr))

    pdf_doc = SimpleDocTemplate(str(pdf_path), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=18 * mm)
    pdf_doc.build(story)


def run_word_to_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    preserve_rtl = bool(options.get("preserve_rtl", True))
    artifacts: list[OutputArtifact] = []
    total = len(input_paths)
    engine_used = "libreoffice"

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int((idx / max(total, 1)) * 80)
        report_progress(progress_cb, pct, f"Converting {src.name} to PDF...", f"جارٍ تحويل {src.name} إلى PDF...")

        out_pdf = unique_path(output_dir, f"{src.stem}.pdf")
        lo_out = convert_with_soffice(src, output_dir)
        if lo_out and lo_out.exists():
            if lo_out != out_pdf:
                lo_out.replace(out_pdf)
            engine_used = "libreoffice"
        elif src.suffix.lower() == ".docx":
            html = _docx_to_html(src, preserve_rtl=preserve_rtl)
            if render_html_to_pdf_browser(html, out_pdf, page_size_css="A4", landscape=False):
                engine_used = "edge-headless"
            else:
                _docx_to_pdf_reportlab(src, out_pdf)
                engine_used = "reportlab"
        else:
            raise RuntimeError(
                f"Legacy binary '{src.name}' (.doc) requires LibreOffice (soffice) to be installed, "
                "or please save the file as .docx."
            )

        artifacts.append(
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=_pdf_page_count(out_pdf),
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} Word document(s) to PDF.",
        message_ar=f"تم تحويل {len(artifacts)} ملف Word إلى PDF بنجاح.",
        stats={"files_converted": len(artifacts), "engine": engine_used, "pages_processed": sum(a.page_count or 0 for a in artifacts)},
    )


# ---------------------------------------------------------------------------
# 2. Excel to PDF (.xlsx / .xls)
# ---------------------------------------------------------------------------

def _excel_to_html(xlsx_path: Path) -> str:
    wb = load_workbook(str(xlsx_path), data_only=True)
    sheet_names = [s.title for s in wb.worksheets if s.sheet_state == "visible"] or wb.sheetnames
    sections: list[str] = []

    for s_idx, name in enumerate(sheet_names):
        ws = wb[name]
        # Compute compact non-empty bounds
        max_r = 0
        max_c = 0
        for r in range(1, (ws.max_row or 1) + 1):
            for c in range(1, (ws.max_column or 1) + 1):
                val = ws.cell(row=r, column=c).value
                if val is not None and str(val) != "":
                    if r > max_r:
                        max_r = r
                    if c > max_c:
                        max_c = c
        if max_r == 0 or max_c == 0:
            max_r, max_c = 1, 1

        max_r = min(max_r, 500)
        max_c = min(max_c, 40)

        merged_spans: dict[tuple[int, int], tuple[int, int]] = {}
        merged_skip: set[tuple[int, int]] = set()
        for rng in ws.merged_cells.ranges:
            if rng.min_row <= max_r and rng.min_col <= max_c:
                rspan = min(rng.max_row, max_r) - rng.min_row + 1
                cspan = min(rng.max_col, max_c) - rng.min_col + 1
                merged_spans[(rng.min_row, rng.min_col)] = (rspan, cspan)
                for rr in range(rng.min_row, min(rng.max_row, max_r) + 1):
                    for cc in range(rng.min_col, min(rng.max_col, max_c) + 1):
                        if (rr, cc) != (rng.min_row, rng.min_col):
                            merged_skip.add((rr, cc))

        is_rtl = False
        try:
            if ws.views.sheetView and ws.views.sheetView[0].rightToLeft:
                is_rtl = True
        except Exception:
            pass
        if not is_rtl:
            sample_text = " ".join(
                str(ws.cell(row=r, column=c).value or "")
                for r in range(1, min(max_r, 25) + 1)
                for c in range(1, min(max_c, 15) + 1)
            )
            is_rtl = contains_arabic(sample_text)

        rows_html: list[str] = []
        for r in range(1, max_r + 1):
            cells_html: list[str] = []
            for c in range(1, max_c + 1):
                if (r, c) in merged_skip:
                    continue
                cell = ws.cell(row=r, column=c)
                raw_val = cell.value
                txt = "" if raw_val is None else str(raw_val)
                span_attrs = ""
                if (r, c) in merged_spans:
                    rs, cs = merged_spans[(r, c)]
                    if rs > 1:
                        span_attrs += f' rowspan="{rs}"'
                    if cs > 1:
                        span_attrs += f' colspan="{cs}"'
                tag = "th" if r == 1 else "td"
                bg = "#ede9fe" if r == 1 else ("#f8fafc" if r % 2 == 1 else "#ffffff")
                bold_css = "font-weight:700;" if (r == 1 or (cell.font and cell.font.bold)) else ""
                align = "center" if r == 1 else ("right" if contains_arabic(txt) else ("right" if isinstance(raw_val, (int, float)) else "left"))
                cell_dir = 'dir="rtl"' if contains_arabic(txt) else ""
                cells_html.append(
                    f'<{tag}{span_attrs} {cell_dir} style="border:1px solid #cbd5e1;padding:5px 7px;'
                    f'background:{bg};text-align:{align};{bold_css}word-break:break-word;">'
                    f'{html_escape(txt) if txt else "&nbsp;"}</{tag}>'
                )
            rows_html.append(f"<tr>{''.join(cells_html)}</tr>")

        page_break = "page-break-after:always;" if s_idx < len(sheet_names) - 1 else ""
        sheet_dir = "rtl" if is_rtl else "ltr"
        sections.append(
            f'<section dir="{sheet_dir}" style="{page_break}">'
            f'<h2 style="font-size:13pt;margin:0 0 8px 0;color:#1e293b;">{html_escape(name)}</h2>'
            f'<table style="width:100%;border-collapse:collapse;font-size:9.5pt;">{"".join(rows_html)}</table>'
            "</section>"
        )

    wb.close()
    return (
        '<!doctype html><html><head><meta charset="utf-8">'
        "<style>body{font-family:'Tahoma','Segoe UI','Arial','Noto Sans Arabic','DejaVu Sans',sans-serif;color:#0f172a;margin:0;}"
        "tr{page-break-inside:avoid;}</style></head><body>"
        f"{''.join(sections)}</body></html>"
    )


def _excel_to_pdf_reportlab(xlsx_path: Path, pdf_path: Path, landscape_mode: bool = True) -> None:
    reg_font, bold_font = register_reportlab_fonts()
    wb = load_workbook(str(xlsx_path), data_only=True)
    story: list[Any] = []
    cell_style = ParagraphStyle("XlsCell", fontName=reg_font, fontSize=8.5, leading=11)
    head_style = ParagraphStyle("XlsHead", fontName=bold_font, fontSize=11, leading=15)

    for ws in wb.worksheets:
        story.append(Paragraph(xml_escape(shape_arabic(ws.title)), head_style))
        story.append(Spacer(1, 5))
        rows = []
        for row in ws.iter_rows(max_row=250, max_col=20, values_only=True):
            if all(v is None for v in row):
                continue
            rows.append([Paragraph(xml_escape(shape_arabic("" if v is None else str(v))), cell_style) for v in row])
        if rows:
            t = Table(rows, repeatRows=1)
            t.setStyle(
                TableStyle(
                    [
                        ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#ede9fe")),
                        ("PADDING", (0, 0), (-1, -1), 4),
                    ]
                )
            )
            story.append(t)
        story.append(Spacer(1, 10))
    wb.close()
    pagesize = rl_landscape(A4) if landscape_mode else A4
    SimpleDocTemplate(str(pdf_path), pagesize=pagesize, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm, bottomMargin=12 * mm).build(story)


def run_excel_to_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    orientation = str(options.get("orientation", "landscape")).strip().lower()
    is_landscape = orientation != "portrait"
    artifacts: list[OutputArtifact] = []
    engine_used = "libreoffice"
    total = len(input_paths)

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int((idx / max(total, 1)) * 80)
        report_progress(progress_cb, pct, f"Converting {src.name} to PDF...", f"جارٍ تحويل {src.name} إلى PDF...")

        out_pdf = unique_path(output_dir, f"{src.stem}.pdf")
        lo_out = convert_with_soffice(src, output_dir)
        if lo_out and lo_out.exists():
            if lo_out != out_pdf:
                lo_out.replace(out_pdf)
            engine_used = "libreoffice"
        elif src.suffix.lower() == ".xlsx":
            html = _excel_to_html(src)
            if render_html_to_pdf_browser(html, out_pdf, page_size_css="A4", landscape=is_landscape, margin_css="10mm"):
                engine_used = "edge-headless"
            else:
                _excel_to_pdf_reportlab(src, out_pdf, landscape_mode=is_landscape)
                engine_used = "reportlab"
        else:
            raise RuntimeError(
                f"Legacy binary '{src.name}' (.xls) requires LibreOffice (soffice) to be installed, "
                "or please save the workbook as .xlsx."
            )

        artifacts.append(
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=_pdf_page_count(out_pdf),
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} Excel workbook(s) to PDF.",
        message_ar=f"تم تحويل {len(artifacts)} ملف Excel إلى PDF بنجاح.",
        stats={"files_converted": len(artifacts), "engine": engine_used, "pages_processed": sum(a.page_count or 0 for a in artifacts)},
    )


# ---------------------------------------------------------------------------
# 3. PowerPoint to PDF (.pptx / .ppt)
# ---------------------------------------------------------------------------

def _safe_rgb_hex(color_obj: Any) -> Optional[str]:
    try:
        if color_obj is not None and color_obj.rgb is not None:
            return f"#{color_obj.rgb}"
    except Exception:
        pass
    return None


def _slide_bg_hex(slide) -> str:
    holders: list[Any] = [slide]
    layout = getattr(slide, "slide_layout", None)
    if layout is not None:
        holders.append(layout)
        master = getattr(layout, "slide_master", None)
        if master is not None:
            holders.append(master)

    for holder in holders:
        try:
            fill = holder.background.fill
            if fill.type == MSO_FILL.SOLID:
                hex_c = _safe_rgb_hex(fill.fore_color)
                if hex_c:
                    return hex_c
        except Exception:
            continue
    return "#ffffff"


def _pptx_shape_to_html(shape, offset_x: float = 0.0, offset_y: float = 0.0) -> str:
    left_pt = offset_x + (shape.left or 0) / 12700.0
    top_pt = offset_y + (shape.top or 0) / 12700.0
    width_pt = max(1.0, (shape.width or 12700) / 12700.0)
    height_pt = max(1.0, (shape.height or 12700) / 12700.0)

    if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
        children_html = "".join(
            _pptx_shape_to_html(sub, offset_x=left_pt, offset_y=top_pt)
            for sub in shape.shapes
        )
        return children_html

    base_pos = f"position:absolute;left:{left_pt:.2f}pt;top:{top_pt:.2f}pt;width:{width_pt:.2f}pt;height:{height_pt:.2f}pt;box-sizing:border-box;"

    if hasattr(shape, "image"):
        try:
            img_obj = shape.image
            mime = img_obj.content_type or "image/png"
            b64 = base64.b64encode(img_obj.blob).decode("ascii")
            return f'<div style="{base_pos}overflow:hidden;"><img src="data:{mime};base64,{b64}" style="width:100%;height:100%;object-fit:fill;" /></div>'
        except Exception:
            pass

    if getattr(shape, "has_table", False):
        tbl = shape.table
        rows_html: list[str] = []
        for r_idx, row in enumerate(tbl.rows):
            cells_html: list[str] = []
            for cell in row.cells:
                txt = cell.text or ""
                bg = "#e2e8f0" if r_idx == 0 else "#ffffff"
                try:
                    if cell.fill.type == MSO_FILL.SOLID:
                        bg = _safe_rgb_hex(cell.fill.fore_color) or bg
                except Exception:
                    pass
                dir_attr = 'dir="rtl"' if contains_arabic(txt) else ""
                cells_html.append(
                    f'<td {dir_attr} style="border:1px solid #cbd5e1;padding:4px 6px;background:{bg};font-size:11pt;">{html_escape(txt)}</td>'
                )
            rows_html.append(f"<tr>{''.join(cells_html)}</tr>")
        return f'<div style="{base_pos}overflow:hidden;"><table style="width:100%;height:100%;border-collapse:collapse;">{"".join(rows_html)}</table></div>'

    bg_css = ""
    try:
        if shape.fill.type == MSO_FILL.SOLID:
            hex_c = _safe_rgb_hex(shape.fill.fore_color)
            if hex_c:
                bg_css = f"background:{hex_c};"
    except Exception:
        pass

    border_css = ""
    try:
        if shape.line and shape.line.fill and shape.line.fill.type == MSO_FILL.SOLID:
            lc = _safe_rgb_hex(shape.line.color)
            if lc:
                lw = max(0.75, (shape.line.width or 12700) / 12700.0)
                border_css = f"border:{lw:.1f}pt solid {lc};"
    except Exception:
        pass

    if getattr(shape, "has_text_frame", False):
        paras_html: list[str] = []
        for p in shape.text_frame.paragraphs:
            txt = p.text or ""
            is_rtl = contains_arabic(txt)
            align = "right" if is_rtl else "left"
            if p.alignment == PP_ALIGN.CENTER:
                align = "center"
            elif p.alignment == PP_ALIGN.RIGHT:
                align = "right"
            elif p.alignment == PP_ALIGN.LEFT:
                align = "left"
            elif p.alignment == PP_ALIGN.JUSTIFY:
                align = "justify"

            runs_html: list[str] = []
            for run in p.runs:
                r_txt = run.text or ""
                if not r_txt:
                    continue
                r_styles: list[str] = []
                try:
                    if run.font.size:
                        r_styles.append(f"font-size:{run.font.size.pt:.1f}pt")
                except Exception:
                    pass
                try:
                    if run.font.bold:
                        r_styles.append("font-weight:700")
                except Exception:
                    pass
                try:
                    if run.font.italic:
                        r_styles.append("font-style:italic")
                except Exception:
                    pass
                try:
                    rc = _safe_rgb_hex(run.font.color)
                    if rc:
                        r_styles.append(f"color:{rc}")
                except Exception:
                    pass
                safe = html_escape(r_txt).replace("\n", "<br/>")
                runs_html.append(f'<span style="{";".join(r_styles)}">{safe}</span>' if r_styles else safe)
            p_inner = "".join(runs_html) or html_escape(txt) or "&nbsp;"
            dir_attr = 'dir="rtl"' if is_rtl else ""
            paras_html.append(f'<p {dir_attr} style="margin:0 0 4pt 0;text-align:{align};line-height:1.3;">{p_inner}</p>')

        return (
            f'<div style="{base_pos}{bg_css}{border_css}padding:6pt;overflow:hidden;'
            f'display:flex;flex-direction:column;justify-content:flex-start;">{"".join(paras_html)}</div>'
        )

    if bg_css or border_css:
        return f'<div style="{base_pos}{bg_css}{border_css}"></div>'
    return ""


def _pptx_to_html(pptx_path: Path) -> tuple[str, float, float]:
    prs = Presentation(str(pptx_path))
    w_pt = max(100.0, (prs.slide_width or 9144000) / 12700.0)
    h_pt = max(100.0, (prs.slide_height or 6858000) / 12700.0)

    slides_html: list[str] = []
    total_slides = len(prs.slides)
    for idx, slide in enumerate(prs.slides):
        bg_hex = _slide_bg_hex(slide)
        shapes_html = "".join(_pptx_shape_to_html(s) for s in slide.shapes)
        pb = "page-break-after:always;" if idx < total_slides - 1 else ""
        # Subtract a tiny subpixel tolerance so Chromium print-to-pdf never spills an empty overflow page
        safe_h = max(99.0, h_pt - 0.5)
        slides_html.append(
            f'<section style="position:relative;width:{w_pt:.2f}pt;height:{safe_h:.2f}pt;'
            f'background:{bg_hex};overflow:hidden;page-break-inside:avoid;{pb}">{shapes_html}</section>'
        )

    html = (
        '<!doctype html><html><head><meta charset="utf-8">'
        "<style>"
        "html,body{margin:0;padding:0;font-family:'Tahoma','Segoe UI','Arial','Noto Sans Arabic','DejaVu Sans',sans-serif;color:#0f172a;font-size:16pt;}"
        "</style></head><body>"
        f"{''.join(slides_html) or '<section></section>'}"
        "</body></html>"
    )
    return html, w_pt, h_pt


def _pptx_to_pdf_pymupdf(pptx_path: Path, pdf_path: Path) -> None:
    prs = Presentation(str(pptx_path))
    w_pt = max(100.0, (prs.slide_width or 9144000) / 12700.0)
    h_pt = max(100.0, (prs.slide_height or 6858000) / 12700.0)
    font_path = find_arabic_font_path(bold=False)

    doc = fitz.open()
    for slide in prs.slides:
        page = doc.new_page(width=w_pt, height=h_pt)
        fontname = "helv"
        if font_path:
            page.insert_font(fontname="arfont", fontfile=str(font_path))
            fontname = "arfont"
        for shape in slide.shapes:
            x = (shape.left or 0) / 12700.0
            y = (shape.top or 0) / 12700.0
            w = max(10.0, (shape.width or 12700) / 12700.0)
            h = max(10.0, (shape.height or 12700) / 12700.0)
            rect = fitz.Rect(x, y, x + w, y + h)
            if hasattr(shape, "image"):
                try:
                    page.insert_image(rect, stream=shape.image.blob, keep_proportion=False)
                    continue
                except Exception:
                    pass
            if getattr(shape, "has_text_frame", False):
                txt = shape_arabic(shape.text_frame.text.strip())
                if txt:
                    page.insert_textbox(rect, txt, fontname=fontname, fontsize=16, color=(0.08, 0.1, 0.16))
    if doc.page_count == 0:
        doc.new_page(width=w_pt, height=h_pt)
    doc.save(str(pdf_path), deflate=True)
    doc.close()


def run_powerpoint_to_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    artifacts: list[OutputArtifact] = []
    engine_used = "libreoffice"
    total = len(input_paths)

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int((idx / max(total, 1)) * 80)
        report_progress(progress_cb, pct, f"Converting {src.name} to PDF...", f"جارٍ تحويل {src.name} إلى PDF...")

        out_pdf = unique_path(output_dir, f"{src.stem}.pdf")
        lo_out = convert_with_soffice(src, output_dir)
        if lo_out and lo_out.exists():
            if lo_out != out_pdf:
                lo_out.replace(out_pdf)
            engine_used = "libreoffice"
        elif src.suffix.lower() == ".pptx":
            html, w_pt, h_pt = _pptx_to_html(src)
            if render_html_to_pdf_browser(
                html,
                out_pdf,
                page_size_css=f"{w_pt:.2f}pt {h_pt:.2f}pt",
                landscape=False,
                margin_css="0",
            ):
                engine_used = "edge-headless"
            else:
                _pptx_to_pdf_pymupdf(src, out_pdf)
                engine_used = "pymupdf-native"
        else:
            raise RuntimeError(
                f"Legacy binary '{src.name}' (.ppt) requires LibreOffice (soffice) to be installed, "
                "or please save the presentation as .pptx."
            )

        artifacts.append(
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=_pdf_page_count(out_pdf),
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} PowerPoint presentation(s) to PDF.",
        message_ar=f"تم تحويل {len(artifacts)} عرض PowerPoint إلى PDF بنجاح.",
        stats={"files_converted": len(artifacts), "engine": engine_used, "pages_processed": sum(a.page_count or 0 for a in artifacts)},
    )


# ---------------------------------------------------------------------------
# 4. HTML to PDF
# ---------------------------------------------------------------------------

def _sanitize_html(raw_html: str) -> str:
    soup = BeautifulSoup(raw_html, "lxml")

    for tag_name in ("script", "iframe", "object", "embed", "applet", "base"):
        for tag in soup.find_all(tag_name):
            tag.decompose()

    for meta in soup.find_all("meta"):
        http_equiv = str(meta.get("http-equiv", "")).strip().lower()
        if http_equiv == "refresh":
            meta.decompose()

    for tag in soup.find_all(True):
        attrs = dict(tag.attrs)
        for attr_name, attr_val in attrs.items():
            lower_attr = attr_name.lower()
            if lower_attr.startswith("on"):
                del tag.attrs[attr_name]
                continue
            if lower_attr in {"href", "src", "action", "formaction"}:
                val_str = " ".join(attr_val) if isinstance(attr_val, list) else str(attr_val or "")
                cleaned = re.sub(r"[\s\x00-\x1f]+", "", val_str).lower()
                if cleaned.startswith(("javascript:", "vbscript:")):
                    del tag.attrs[attr_name]

    html_tag = soup.find("html")
    if html_tag is None:
        wrapper = BeautifulSoup(
            f"<!doctype html><html><head><meta charset='utf-8'></head><body>{soup}</body></html>",
            "lxml",
        )
        soup = wrapper
        html_tag = soup.find("html")

    head_tag = soup.find("head")
    if head_tag is None and html_tag is not None:
        head_tag = soup.new_tag("head")
        html_tag.insert(0, head_tag)

    if head_tag is not None:
        has_charset = any(
            m.get("charset") or "charset" in str(m.get("content", "")).lower()
            for m in head_tag.find_all("meta")
        )
        if not has_charset:
            meta_charset = soup.new_tag("meta", charset="utf-8")
            head_tag.insert(0, meta_charset)

        default_style = soup.new_tag("style")
        default_style.string = (
            "body { font-family: 'Tahoma','Segoe UI','Arial','Noto Sans Arabic','DejaVu Sans',sans-serif; }"
        )
        head_tag.append(default_style)

    if html_tag is not None and not html_tag.get("dir") and contains_arabic(soup.get_text()):
        html_tag["dir"] = "rtl"

    return str(soup)


def _decode_text_bytes(data: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "utf-16", "cp1256", "cp1252"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def run_html_to_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    page_size = str(options.get("page_size", "A4")).strip().upper()
    page_size_css = "Letter" if page_size == "LETTER" else "A4"
    landscape = str(options.get("orientation", "portrait")).strip().lower() == "landscape"

    artifacts: list[OutputArtifact] = []
    engine_used = "edge-headless"
    total = len(input_paths)

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int((idx / max(total, 1)) * 80)
        report_progress(progress_cb, pct, f"Rendering {src.name} to PDF...", f"جارٍ تحويل {src.name} إلى PDF...")

        raw_html = _decode_text_bytes(src.read_bytes())
        clean_html = _sanitize_html(raw_html)
        out_pdf = unique_path(output_dir, f"{src.stem}.pdf")

        if render_html_to_pdf_browser(
            clean_html,
            out_pdf,
            page_size_css=page_size_css,
            landscape=landscape,
            asset_dir=src.parent,
        ):
            engine_used = "edge-headless"
        else:
            engine_used = "xhtml2pdf"
            with open(out_pdf, "wb") as f_out:
                status_obj = pisa.CreatePDF(io.StringIO(clean_html), dest=f_out, encoding="utf-8")
            if status_obj.err or not out_pdf.exists() or out_pdf.stat().st_size == 0:
                story_doc = fitz.open()
                story_page = story_doc.new_page()
                font_path = find_arabic_font_path(bold=False)
                fontname = "helv"
                if font_path:
                    story_page.insert_font(fontname="arfont", fontfile=str(font_path))
                    fontname = "arfont"
                text_only = BeautifulSoup(clean_html, "lxml").get_text("\n")
                story_page.insert_textbox(
                    fitz.Rect(36, 36, 559, 805),
                    shape_arabic(text_only),
                    fontname=fontname,
                    fontsize=11,
                )
                story_doc.save(str(out_pdf))
                story_doc.close()

        artifacts.append(
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=_pdf_page_count(out_pdf),
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Rendered {len(artifacts)} HTML file(s) to PDF.",
        message_ar=f"تم تحويل {len(artifacts)} ملف HTML إلى PDF بنجاح.",
        stats={"files_converted": len(artifacts), "engine": engine_used, "pages_processed": sum(a.page_count or 0 for a in artifacts)},
    )


# ---------------------------------------------------------------------------
# 5. TXT to PDF (with Arabic Reshaping + BiDi + Unicode TTF Font)
# ---------------------------------------------------------------------------

def _wrap_logical_line_for_rtl(
    line: str,
    font_name: str,
    font_size: float,
    max_width: float,
) -> list[str]:
    """Wrap a logical line to max_width BEFORE applying BiDi visual ordering."""
    words = line.split(" ")
    wrapped: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip() if current else word
        measured = shape_arabic(candidate)
        if not current or pdfmetrics.stringWidth(measured, font_name, font_size) <= max_width:
            current = candidate
        else:
            wrapped.append(current)
            current = word
    if current:
        wrapped.append(current)
    return wrapped or [line]


def run_txt_to_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    font_size = max(7.0, min(36.0, float(options.get("font_size", 12))))
    page_size_opt = str(options.get("page_size", "A4")).strip().lower()
    direction = str(options.get("direction", "auto")).strip().lower()
    pagesize = LETTER if page_size_opt == "letter" else A4

    reg_font, _ = register_reportlab_fonts()
    leading = max(font_size * 1.45, font_size + 5)
    avail_width = float(pagesize[0]) - float(36 * mm) - 6.0

    style_ltr = ParagraphStyle(
        "TxtLTR",
        fontName=reg_font,
        fontSize=font_size,
        leading=leading,
        alignment=TA_LEFT,
        textColor=colors.HexColor("#0f172a"),
    )
    style_rtl = ParagraphStyle(
        "TxtRTL",
        fontName=reg_font,
        fontSize=font_size,
        leading=leading,
        alignment=TA_RIGHT,
        textColor=colors.HexColor("#0f172a"),
    )

    artifacts: list[OutputArtifact] = []
    total = len(input_paths)

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int((idx / max(total, 1)) * 80)
        report_progress(progress_cb, pct, f"Formatting {src.name} as PDF...", f"جارٍ تنسيق {src.name} كملف PDF...")

        text = _decode_text_bytes(src.read_bytes())
        out_pdf = unique_path(output_dir, f"{src.stem}.pdf")

        story: list[Any] = []
        lines = text.splitlines() or [""]
        for line in lines:
            if not line.strip():
                story.append(Spacer(1, leading * 0.55))
                continue
            is_rtl = (direction == "rtl") or (direction == "auto" and contains_arabic(line))
            if is_rtl:
                # Wrap logical Arabic text line-by-line before BiDi reordering so multi-line paragraphs read top-to-bottom
                visual_lines = _wrap_logical_line_for_rtl(line, reg_font, font_size, avail_width)
                rendered_html = "<br/>".join(xml_escape(shape_arabic(vl)) for vl in visual_lines)
                story.append(Paragraph(rendered_html, style_rtl))
            else:
                shaped = shape_arabic(line)
                story.append(Paragraph(xml_escape(shaped), style_ltr))

        if not story:
            story.append(Paragraph(" ", style_ltr))

        doc = SimpleDocTemplate(
            str(out_pdf),
            pagesize=pagesize,
            leftMargin=18 * mm,
            rightMargin=18 * mm,
            topMargin=18 * mm,
            bottomMargin=18 * mm,
        )
        doc.build(story)

        artifacts.append(
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=_pdf_page_count(out_pdf),
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} text file(s) to Unicode PDF.",
        message_ar=f"تم تحويل {len(artifacts)} ملف نصي إلى PDF بنجاح.",
        stats={"files_converted": len(artifacts), "font": reg_font, "pages_processed": sum(a.page_count or 0 for a in artifacts)},
    )


# ---------------------------------------------------------------------------
# 6-8. Images to PDF (jpg-to-pdf, png-to-pdf, images-to-pdf)
# ---------------------------------------------------------------------------

def _margin_points(margin_opt: str) -> float:
    m = (margin_opt or "none").strip().lower()
    if m == "small":
        return 20.0
    if m == "large":
        return 48.0
    return 0.0


def run_images_to_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    ordered_paths = list(input_paths)
    order_opt = options.get("order")
    if isinstance(order_opt, list) and len(order_opt) == len(input_paths):
        try:
            reordered = [input_paths[int(i) - 1] for i in order_opt if 1 <= int(i) <= len(input_paths)]
            if len(reordered) == len(input_paths):
                ordered_paths = reordered
        except Exception:
            pass

    page_size = str(options.get("page_size", "a4")).strip().lower()
    orientation = str(options.get("orientation", "auto")).strip().lower()
    margin_pts = _margin_points(str(options.get("margin", "none")))

    out_name = f"{ordered_paths[0].stem}.pdf" if len(ordered_paths) == 1 else "images_combined.pdf"
    out_pdf = unique_path(output_dir, out_name)

    pdf_doc = fitz.open()
    total = len(ordered_paths)

    try:
        for idx, img_path in enumerate(ordered_paths):
            check_cancel(cancel_check)
            pct = 10 + int((idx / max(total, 1)) * 80)
            report_progress(progress_cb, pct, f"Adding image {idx + 1}/{total}...", f"جارٍ إضافة الصورة {idx + 1} من {total}...")

            with Image.open(img_path) as raw_img:
                frames = list(ImageSequence.Iterator(raw_img)) if getattr(raw_img, "n_frames", 1) > 1 else [raw_img]
                for frame in frames:
                    check_cancel(cancel_check)
                    clean_img = ImageOps.exif_transpose(frame).copy()
                    w_px, h_px = clean_img.size

                    if page_size == "fit":
                        dpi_info = clean_img.info.get("dpi")
                        dpi_x = float(dpi_info[0]) if isinstance(dpi_info, tuple) and dpi_info[0] and 50 <= dpi_info[0] <= 600 else 96.0
                        dpi_y = float(dpi_info[1]) if isinstance(dpi_info, tuple) and dpi_info[1] and 50 <= dpi_info[1] <= 600 else 96.0
                        content_w = max(72.0, w_px * 72.0 / dpi_x)
                        content_h = max(72.0, h_px * 72.0 / dpi_y)
                        page_w = content_w + 2 * margin_pts
                        page_h = content_h + 2 * margin_pts
                        if orientation == "landscape" and page_h > page_w:
                            page_w, page_h = page_h, page_w
                        elif orientation == "portrait" and page_w > page_h:
                            page_w, page_h = page_h, page_w
                    else:
                        eff_orient = orientation
                        if eff_orient == "auto":
                            eff_orient = "landscape" if w_px > h_px else "portrait"
                        page_w, page_h = get_page_dimensions(page_size, eff_orient)

                    eff_margin = min(margin_pts, page_w * 0.25, page_h * 0.25)
                    target_rect = fitz.Rect(
                        eff_margin,
                        eff_margin,
                        page_w - eff_margin,
                        page_h - eff_margin,
                    )

                    buf = io.BytesIO()
                    has_alpha = "A" in clean_img.getbands() or (
                        clean_img.mode == "P" and "transparency" in clean_img.info
                    )
                    if has_alpha:
                        clean_img.convert("RGBA").save(buf, format="PNG")
                    elif img_path.suffix.lower() in {".jpg", ".jpeg"} and getattr(raw_img, "n_frames", 1) == 1:
                        if clean_img.mode != "RGB":
                            clean_img = clean_img.convert("RGB")
                        clean_img.save(buf, format="JPEG", quality=92, optimize=True)
                    else:
                        if clean_img.mode not in ("RGB", "L"):
                            clean_img = clean_img.convert("RGB")
                        clean_img.save(buf, format="PNG")

                    page = pdf_doc.new_page(width=page_w, height=page_h)
                    page.insert_image(target_rect, stream=buf.getvalue(), keep_proportion=True)

        if pdf_doc.page_count == 0:
            raise RuntimeError("No valid image frames found to convert.")

        pdf_doc.save(str(out_pdf), deflate=True)
        page_count = pdf_doc.page_count
    finally:
        pdf_doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=page_count,
            )
        ],
        message=f"Created PDF with {page_count} page(s) from {len(ordered_paths)} image(s).",
        message_ar=f"تم إنشاء ملف PDF من {len(ordered_paths)} صورة ({page_count} صفحة).",
        stats={"pages_processed": page_count, "images_count": len(ordered_paths)},
    )
