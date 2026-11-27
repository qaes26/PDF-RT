"""From-PDF conversion engines (7 tools): Word, JPG, PNG, PowerPoint, Excel, Text+OCR, Extract Images."""

from __future__ import annotations

import hashlib
import importlib.util
import io
from pathlib import Path
import subprocess
import tempfile
from typing import Any, Optional

from docx import Document as DocxDocument
from docx.shared import Inches, Pt
import fitz
import numpy as np
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from pdf2docx import Converter as Pdf2DocxConverter
import pdfplumber
from PIL import Image
from pptx import Presentation
from pptx.util import Inches as PptxInches

from app.models.schemas import CancelCheck, OutputArtifact, ProgressCallback, ToolResult
from app.services.utils import (
    check_cancel,
    contains_arabic,
    find_tesseract,
    report_progress,
    unique_path,
)


_RAPIDOCR_INSTANCE = None


def _get_rapidocr():
    global _RAPIDOCR_INSTANCE
    if _RAPIDOCR_INSTANCE is None:
        from rapidocr_onnxruntime import RapidOCR

        _RAPIDOCR_INSTANCE = RapidOCR()
    return _RAPIDOCR_INSTANCE


# ---------------------------------------------------------------------------
# 1. PDF to Word (.docx)
# ---------------------------------------------------------------------------

def _pdf_to_word_fallback(pdf_path: Path, out_docx: Path, cancel_check: Optional[CancelCheck]) -> int:
    doc_out = DocxDocument()
    with fitz.open(str(pdf_path)) as pdf:
        total_pages = pdf.page_count
        for idx in range(total_pages):
            check_cancel(cancel_check)
            page = pdf[idx]
            text = page.get_text("text").strip()
            if text:
                for line in text.splitlines():
                    cleaned = line.strip()
                    if cleaned:
                        p = doc_out.add_paragraph(cleaned)
                        p.paragraph_format.space_after = Pt(4)
            # Extract page images as inline figures
            for img_info in page.get_images(full=True):
                xref = img_info[0]
                try:
                    extracted = pdf.extract_image(xref)
                    img_bytes = extracted.get("image")
                    if img_bytes:
                        doc_out.add_picture(io.BytesIO(img_bytes), width=Inches(5.5))
                except Exception:
                    pass
            if idx < total_pages - 1:
                doc_out.add_page_break()
    doc_out.save(str(out_docx))
    return total_pages


def run_pdf_to_word(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    artifacts: list[OutputArtifact] = []
    engine_used = "pdf2docx"
    total_pages = 0

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int((idx / max(len(input_paths), 1)) * 80)
        report_progress(progress_cb, pct, f"Converting {src.name} to Word...", f"جارٍ تحويل {src.name} إلى Word...")

        out_docx = unique_path(output_dir, f"{src.stem}.docx")
        with fitz.open(str(src)) as d:
            if d.needs_pass:
                raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
            pages = d.page_count
            total_pages += pages

        converted = False
        try:
            cv = Pdf2DocxConverter(str(src))
            try:
                cv.convert(str(out_docx), multi_processing=False)
            finally:
                cv.close()
            if out_docx.exists() and out_docx.stat().st_size > 0:
                DocxDocument(str(out_docx))
                converted = True
        except Exception:
            converted = False

        if not converted:
            engine_used = "pymupdf-fallback"
            _pdf_to_word_fallback(src, out_docx, cancel_check)

        artifacts.append(
            OutputArtifact(
                filename=out_docx.name,
                path=str(out_docx),
                mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                size_bytes=out_docx.stat().st_size,
                page_count=pages,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} PDF file(s) to Word (.docx).",
        message_ar=f"تم تحويل {len(artifacts)} ملف PDF إلى مستند Word بنجاح.",
        stats={"pages_processed": total_pages, "engine": engine_used},
    )


# ---------------------------------------------------------------------------
# 2-3. PDF to JPG / PDF to PNG
# ---------------------------------------------------------------------------

def run_pdf_to_images(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    *,
    fmt: str,
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    dpi = max(72, min(600, int(options.get("dpi", 200))))
    quality = max(20, min(100, int(options.get("quality", 90))))
    scale = dpi / 72.0
    matrix = fitz.Matrix(scale, scale)

    src = input_paths[0]
    artifacts: list[OutputArtifact] = []
    ext = "jpg" if fmt == "jpg" else "png"
    mime = "image/jpeg" if fmt == "jpg" else "image/png"

    with fitz.open(str(src)) as doc:
        if doc.needs_pass:
            raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
        total_pages = doc.page_count
        for idx in range(total_pages):
            check_cancel(cancel_check)
            pct = 10 + int(((idx + 1) / max(total_pages, 1)) * 85)
            report_progress(
                progress_cb,
                pct,
                f"Rendering page {idx + 1}/{total_pages} as {ext.upper()}...",
                f"جارٍ تصيير الصفحة {idx + 1} من {total_pages} بصيغة {ext.upper()}...",
            )
            page = doc[idx]
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            out_img = unique_path(output_dir, f"{src.stem}_page_{idx + 1:03d}.{ext}")
            if fmt == "jpg":
                pil_img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                pil_img.save(out_img, format="JPEG", quality=quality, optimize=True)
            else:
                pix.save(str(out_img))

            artifacts.append(
                OutputArtifact(
                    filename=out_img.name,
                    path=str(out_img),
                    mime_type=mime,
                    size_bytes=out_img.stat().st_size,
                    page_count=1,
                )
            )

    return ToolResult(
        artifacts=artifacts,
        message=f"Rendered {len(artifacts)} {ext.upper()} image(s) at {dpi} DPI.",
        message_ar=f"تم تحويل {len(artifacts)} صفحة إلى صور {ext.upper()} بدقة {dpi} DPI.",
        stats={"pages_processed": len(artifacts), "dpi": dpi},
    )


# ---------------------------------------------------------------------------
# 4. PDF to PowerPoint (.pptx)
# ---------------------------------------------------------------------------

def run_pdf_to_powerpoint(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    dpi = max(72, min(300, int(options.get("dpi", 150))))
    scale = dpi / 72.0
    matrix = fitz.Matrix(scale, scale)

    artifacts: list[OutputArtifact] = []
    total_pages = 0

    for src in input_paths:
        check_cancel(cancel_check)
        out_pptx = unique_path(output_dir, f"{src.stem}.pptx")
        prs = Presentation()
        blank_layout = prs.slide_layouts[6]

        with fitz.open(str(src)) as doc:
            if doc.needs_pass:
                raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
            pages = doc.page_count
            total_pages += pages
            if pages > 0:
                r0 = doc[0].rect
                w_in = max(2.0, min(50.0, r0.width / 72.0))
                h_in = max(2.0, min(50.0, r0.height / 72.0))
                prs.slide_width = PptxInches(w_in)
                prs.slide_height = PptxInches(h_in)

            for idx in range(pages):
                check_cancel(cancel_check)
                pct = 10 + int(((idx + 1) / max(pages, 1)) * 85)
                report_progress(
                    progress_cb,
                    pct,
                    f"Creating slide {idx + 1}/{pages}...",
                    f"جارٍ إنشاء الشريحة {idx + 1} من {pages}...",
                )
                page = doc[idx]
                pix = page.get_pixmap(matrix=matrix, alpha=False)
                img_bytes = pix.tobytes("png")

                slide = prs.slides.add_slide(blank_layout)
                slide.shapes.add_picture(
                    io.BytesIO(img_bytes),
                    0,
                    0,
                    width=prs.slide_width,
                    height=prs.slide_height,
                )

                page_text = page.get_text("text").strip()
                if page_text:
                    notes_slide = slide.notes_slide
                    notes_tf = notes_slide.notes_text_frame
                    if notes_tf is not None:
                        notes_tf.text = page_text

        prs.save(str(out_pptx))
        artifacts.append(
            OutputArtifact(
                filename=out_pptx.name,
                path=str(out_pptx),
                mime_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                size_bytes=out_pptx.stat().st_size,
                page_count=pages,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} PDF(s) to PowerPoint ({total_pages} slide(s)).",
        message_ar=f"تم تحويل {len(artifacts)} ملف PDF إلى عرض PowerPoint ({total_pages} شريحة).",
        stats={"pages_processed": total_pages, "dpi": dpi},
    )


# ---------------------------------------------------------------------------
# 5. PDF to Excel (.xlsx)
# ---------------------------------------------------------------------------

def _style_sheet(ws, rows: list[list[str]], has_header: bool = True) -> None:
    header_fill = PatternFill(start_color="EDE9FE", end_color="EDE9FE", fill_type="solid")
    header_font = Font(bold=True, color="1E293B")
    sample_text = " ".join(" ".join(r) for r in rows[:20])
    if contains_arabic(sample_text):
        ws.views.sheetView[0].rightToLeft = True

    col_widths: dict[int, int] = {}
    for r_idx, row in enumerate(rows, start=1):
        for c_idx, val in enumerate(row, start=1):
            cell = ws.cell(row=r_idx, column=c_idx, value=val)
            cell.alignment = Alignment(wrap_text=True, vertical="top", horizontal="right" if contains_arabic(val) else "left")
            if r_idx == 1 and has_header:
                cell.fill = header_fill
                cell.font = header_font
            col_widths[c_idx] = min(60, max(col_widths.get(c_idx, 10), len(val) + 4))

    for c_idx, width in col_widths.items():
        ws.column_dimensions[get_column_letter(c_idx)].width = max(12, width)


def run_pdf_to_excel(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    artifacts: list[OutputArtifact] = []
    total_tables = 0
    total_pages = 0

    for src in input_paths:
        check_cancel(cancel_check)
        with fitz.open(str(src)) as probe_doc:
            if probe_doc.needs_pass:
                raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
        out_xlsx = unique_path(output_dir, f"{src.stem}.xlsx")
        wb = Workbook()
        # Remove default empty sheet after adding real sheets
        default_ws = wb.active
        sheets_added = 0

        with pdfplumber.open(str(src)) as pdf:
            pages = len(pdf.pages)
            total_pages += pages
            for p_idx, page in enumerate(pdf.pages, start=1):
                check_cancel(cancel_check)
                pct = 10 + int((p_idx / max(pages, 1)) * 82)
                report_progress(
                    progress_cb,
                    pct,
                    f"Extracting tables from page {p_idx}/{pages}...",
                    f"جارٍ استخراج الجداول من الصفحة {p_idx} من {pages}...",
                )

                tables = page.extract_tables() or []
                if not tables:
                    tables = page.extract_tables(
                        table_settings={"vertical_strategy": "text", "horizontal_strategy": "text"}
                    ) or []
                    # Only keep multi-column non-trivial text tables
                    tables = [t for t in tables if len(t) >= 2 and any(len([c for c in r if c and c.strip()]) >= 2 for r in t)]

                if tables:
                    for t_idx, tbl in enumerate(tables, start=1):
                        cleaned_rows = [
                            [("" if cell is None else str(cell).strip()) for cell in row]
                            for row in tbl
                            if any(cell is not None and str(cell).strip() for cell in row)
                        ]
                        if not cleaned_rows:
                            continue
                        title = f"P{p_idx}_Table{t_idx}"[:31]
                        ws = wb.create_sheet(title=title)
                        _style_sheet(ws, cleaned_rows, has_header=True)
                        sheets_added += 1
                        total_tables += 1
                else:
                    raw_text = (page.extract_text() or "").strip()
                    if raw_text:
                        lines = [[ln.strip()] for ln in raw_text.splitlines() if ln.strip()]
                        if lines:
                            ws = wb.create_sheet(title=f"Page_{p_idx}_Text"[:31])
                            _style_sheet(ws, [["Extracted Line"], *lines], has_header=True)
                            sheets_added += 1

        if sheets_added > 0 and default_ws in wb.worksheets:
            wb.remove(default_ws)
        elif default_ws is not None:
            default_ws.title = "Extracted_Data"
            default_ws["A1"] = "No selectable tables or text found in PDF."

        wb.save(str(out_xlsx))
        wb.close()

        artifacts.append(
            OutputArtifact(
                filename=out_xlsx.name,
                path=str(out_xlsx),
                mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                size_bytes=out_xlsx.stat().st_size,
                page_count=pages,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Extracted {total_tables} table(s) across {total_pages} page(s) into Excel.",
        message_ar=f"تم استخراج {total_tables} جدول من {total_pages} صفحة إلى ملف Excel.",
        stats={"pages_processed": total_pages, "tables_extracted": total_tables},
    )


# ---------------------------------------------------------------------------
# 6. PDF to Text (+ automatic OCR fallback)
# ---------------------------------------------------------------------------

def _ocr_with_tesseract(image_bytes: bytes, tesseract_bin: str, lang: str) -> str:
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp_img:
        tmp_img.write(image_bytes)
        tmp_path = Path(tmp_img.name)
    try:
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        res = subprocess.run(
            [tesseract_bin, str(tmp_path), "stdout", "-l", lang, "--psm", "3"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
            creationflags=creationflags,
        )
        if res.returncode == 0:
            return res.stdout.strip()
        # Retry with eng if requested language pack wasn't installed
        if lang != "eng":
            res2 = subprocess.run(
                [tesseract_bin, str(tmp_path), "stdout", "-l", "eng", "--psm", "3"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=60,
                creationflags=creationflags,
            )
            if res2.returncode == 0:
                return res2.stdout.strip()
        return ""
    finally:
        tmp_path.unlink(missing_ok=True)


def _ocr_with_rapidocr(image_bytes: bytes) -> str:
    ocr = _get_rapidocr()
    with Image.open(io.BytesIO(image_bytes)) as pil_img:
        arr = np.asarray(pil_img.convert("RGB"))
    result, _ = ocr(arr)
    if not result:
        return ""
    lines = [str(item[1]).strip() for item in result if len(item) >= 2 and str(item[1]).strip()]
    return "\n".join(lines)


def run_pdf_to_text(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    enable_ocr = bool(options.get("enable_ocr", True))
    ocr_lang = str(options.get("ocr_lang", "ara+eng")).strip() or "ara+eng"

    tesseract_bin = find_tesseract() if enable_ocr else None
    has_rapidocr = enable_ocr and importlib.util.find_spec("rapidocr_onnxruntime") is not None

    src = input_paths[0]
    out_txt = unique_path(output_dir, f"{src.stem}_extracted.txt")
    sections: list[str] = []
    warnings: list[str] = []
    ocr_pages = 0
    ocr_engine_used = "none"

    with fitz.open(str(src)) as doc:
        if doc.needs_pass:
            raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
        total_pages = doc.page_count
        for idx in range(total_pages):
            check_cancel(cancel_check)
            pct = 10 + int(((idx + 1) / max(total_pages, 1)) * 85)
            report_progress(
                progress_cb,
                pct,
                f"Extracting text from page {idx + 1}/{total_pages}...",
                f"جارٍ استخراج النص من الصفحة {idx + 1} من {total_pages}...",
            )
            page = doc[idx]
            text = page.get_text("text").strip()

            if len(text) < 10 and enable_ocr:
                pix = page.get_pixmap(matrix=fitz.Matrix(200.0 / 72.0, 200.0 / 72.0), alpha=False)
                png_bytes = pix.tobytes("png")
                ocr_text = ""
                if tesseract_bin:
                    ocr_text = _ocr_with_tesseract(png_bytes, tesseract_bin, ocr_lang)
                    if ocr_text:
                        ocr_engine_used = "tesseract"
                if not ocr_text and has_rapidocr:
                    ocr_text = _ocr_with_rapidocr(png_bytes)
                    if ocr_text:
                        ocr_engine_used = "rapidocr"
                if ocr_text:
                    text = ocr_text
                    ocr_pages += 1

            sections.append(f"=== Page {idx + 1} ===\n{text}")

    if ocr_pages > 0 and ocr_engine_used == "rapidocr" and "ara" in ocr_lang:
        warnings.append(
            "Scanned pages were OCR-decoded using RapidOCR (Tesseract Arabic language pack is not installed on this host)."
        )

    full_text = "\n\n".join(sections).strip() + "\n"
    out_txt.write_text(full_text, encoding="utf-8")

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_txt.name,
                path=str(out_txt),
                mime_type="text/plain; charset=utf-8",
                size_bytes=out_txt.stat().st_size,
                page_count=total_pages,
            )
        ],
        message=f"Extracted text from {total_pages} page(s) ({ocr_pages} via OCR).",
        message_ar=f"تم استخراج النص من {total_pages} صفحة ({ocr_pages} عبر OCR).",
        text_preview=full_text[:8000],
        warnings=warnings,
        stats={
            "pages_processed": total_pages,
            "ocr_pages": ocr_pages,
            "ocr_engine": ocr_engine_used,
            "characters": len(full_text),
        },
    )


# ---------------------------------------------------------------------------
# 7. Extract Embedded Images from PDF
# ---------------------------------------------------------------------------

def run_extract_pdf_images(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    src = input_paths[0]
    artifacts: list[OutputArtifact] = []
    seen_xrefs: set[int] = set()
    seen_hashes: set[str] = set()
    img_counter = 0

    with fitz.open(str(src)) as doc:
        if doc.needs_pass:
            raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
        total_pages = doc.page_count
        for p_idx in range(total_pages):
            check_cancel(cancel_check)
            pct = 10 + int(((p_idx + 1) / max(total_pages, 1)) * 85)
            report_progress(
                progress_cb,
                pct,
                f"Scanning page {p_idx + 1}/{total_pages} for embedded images...",
                f"جارٍ فحص الصفحة {p_idx + 1} من {total_pages} لاستخراج الصور...",
            )

            page = doc[p_idx]
            for img_tuple in page.get_images(full=True):
                xref = int(img_tuple[0])
                smask = int(img_tuple[1]) if len(img_tuple) > 1 else 0
                if xref in seen_xrefs:
                    continue
                seen_xrefs.add(xref)

                out_bytes: Optional[bytes] = None
                ext = "png"

                if smask > 0:
                    try:
                        base_pix = fitz.Pixmap(doc, xref)
                        mask_pix = fitz.Pixmap(doc, smask)
                        if base_pix.alpha:
                            base_pix = fitz.Pixmap(base_pix, 0)
                        if base_pix.colorspace is None or base_pix.colorspace.n != 3:
                            base_pix = fitz.Pixmap(fitz.csRGB, base_pix)
                        alpha_pix = fitz.Pixmap(base_pix, mask_pix)
                        out_bytes = alpha_pix.tobytes("png")
                        ext = "png"
                    except Exception:
                        out_bytes = None

                if out_bytes is None:
                    info = doc.extract_image(xref)
                    if not info or not info.get("image"):
                        continue
                    raw_bytes = info["image"]
                    raw_ext = str(info.get("ext", "png")).lower()
                    if raw_ext in {"jpg", "jpeg"}:
                        ext = "jpg"
                        out_bytes = raw_bytes
                    elif raw_ext == "png":
                        ext = "png"
                        out_bytes = raw_bytes
                    else:
                        with Image.open(io.BytesIO(raw_bytes)) as pil_img:
                            buf = io.BytesIO()
                            mode_target = "RGBA" if "A" in pil_img.getbands() else "RGB"
                            pil_img.convert(mode_target).save(buf, format="PNG")
                            out_bytes = buf.getvalue()
                            ext = "png"

                digest = hashlib.sha256(out_bytes).hexdigest()
                if digest in seen_hashes:
                    continue
                seen_hashes.add(digest)

                img_counter += 1
                out_path = unique_path(output_dir, f"{src.stem}_img_{img_counter:03d}.{ext}")
                out_path.write_bytes(out_bytes)
                mime = "image/jpeg" if ext == "jpg" else "image/png"
                artifacts.append(
                    OutputArtifact(
                        filename=out_path.name,
                        path=str(out_path),
                        mime_type=mime,
                        size_bytes=out_path.stat().st_size,
                    )
                )

    if not artifacts:
        raise RuntimeError("No embedded raster images were found in this PDF document.")

    return ToolResult(
        artifacts=artifacts,
        message=f"Extracted {len(artifacts)} unique embedded image(s).",
        message_ar=f"تم استخراج {len(artifacts)} صورة فريدة من ملف PDF.",
        stats={"images_extracted": len(artifacts), "pages_processed": total_pages},
    )
