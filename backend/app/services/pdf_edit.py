"""PDF Edit & Manipulation engines (15 tools)."""

from __future__ import annotations

import difflib
import io
from pathlib import Path
import shutil
from typing import Any, Optional

import fitz
import numpy as np
import pikepdf
from PIL import Image, ImageChops, ImageDraw
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Image as RLImage, Paragraph, SimpleDocTemplate, Spacer
from xml.sax.saxutils import escape as xml_escape

from app.models.schemas import CancelCheck, OutputArtifact, ProgressCallback, ToolResult
from app.services.utils import (
    check_cancel,
    contains_arabic,
    decode_data_url,
    parse_hex_color,
    parse_page_spec,
    register_reportlab_fonts,
    report_progress,
    shape_arabic,
    to_arabic_numerals,
    unique_path,
)


def _page_count(pdf_path: Path) -> int:
    with fitz.open(str(pdf_path)) as doc:
        return doc.page_count


# ---------------------------------------------------------------------------
# 1. Merge PDF
# ---------------------------------------------------------------------------

def run_merge_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    if len(input_paths) < 2:
        raise ValueError("Merge PDF requires at least 2 PDF files.")

    ordered = list(input_paths)
    order_opt = options.get("order")
    if isinstance(order_opt, list) and len(order_opt) == len(input_paths):
        try:
            reordered = [input_paths[int(i) - 1] for i in order_opt if 1 <= int(i) <= len(input_paths)]
            if len(reordered) == len(input_paths):
                ordered = reordered
        except Exception:
            pass

    out_pdf = unique_path(output_dir, f"{ordered[0].stem}_merged.pdf")
    merged = fitz.open()
    try:
        total = len(ordered)
        for idx, src in enumerate(ordered):
            check_cancel(cancel_check)
            pct = 10 + int(((idx + 1) / total) * 80)
            report_progress(
                progress_cb,
                pct,
                f"Merging file {idx + 1}/{total}: {src.name}...",
                f"جارٍ دمج الملف {idx + 1} من {total}: {src.name}...",
            )
            with fitz.open(str(src)) as part:
                if part.needs_pass:
                    raise ValueError(f"PDF '{src.name}' is password-protected; please unlock it first.")
                merged.insert_pdf(part)

        merged.save(str(out_pdf), garbage=3, deflate=True)
        pages = merged.page_count
    finally:
        merged.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=pages,
            )
        ],
        message=f"Merged {len(ordered)} PDFs into {pages} pages.",
        message_ar=f"تم دمج {len(ordered)} ملفات PDF بنجاح ({pages} صفحة).",
        stats={"files_merged": len(ordered), "pages_processed": pages},
    )


# ---------------------------------------------------------------------------
# 2. Split PDF
# ---------------------------------------------------------------------------

def _parse_split_ranges(ranges_str: str, total_pages: int) -> list[tuple[int, int]]:
    parts = [p.strip() for p in (ranges_str or "").split(",") if p.strip()]
    if not parts:
        raise ValueError("Please specify at least one page range (e.g. '1-3, 4-6').")
    groups: list[tuple[int, int]] = []
    for part in parts:
        if "-" in part:
            s_raw, e_raw = part.split("-", 1)
            start = int(s_raw.strip())
            end = int(e_raw.strip())
        else:
            start = end = int(part)
        if start < 1 or end > total_pages or start > end:
            raise ValueError(f"Invalid page range '{part}' for a {total_pages}-page PDF.")
        groups.append((start, end))
    return groups


def run_split_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    src = input_paths[0]
    mode = str(options.get("mode", "all")).strip().lower()
    every_n = max(1, int(options.get("every_n", 2) or 2))
    ranges_str = str(options.get("ranges", "") or "")

    artifacts: list[OutputArtifact] = []
    with fitz.open(str(src)) as doc:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; please unlock it before splitting.")
        total = doc.page_count
        if mode == "ranges":
            groups = _parse_split_ranges(ranges_str, total)
        elif mode == "every_n":
            groups = [(start, min(start + every_n - 1, total)) for start in range(1, total + 1, every_n)]
        else:
            groups = [(p, p) for p in range(1, total + 1)]

        for idx, (start_p, end_p) in enumerate(groups, start=1):
            check_cancel(cancel_check)
            pct = 10 + int((idx / max(len(groups), 1)) * 85)
            report_progress(
                progress_cb,
                pct,
                f"Writing split part {idx}/{len(groups)} (pages {start_p}-{end_p})...",
                f"جارٍ إنشاء الجزء {idx} من {len(groups)} (صفحات {start_p}-{end_p})...",
            )
            label = f"page_{start_p:03d}" if start_p == end_p else f"part_{idx:02d}_p{start_p}-{end_p}"
            out_pdf = unique_path(output_dir, f"{src.stem}_{label}.pdf")
            sub = fitz.open()
            try:
                sub.insert_pdf(doc, from_page=start_p - 1, to_page=end_p - 1)
                sub.save(str(out_pdf), garbage=3, deflate=True)
                pcount = sub.page_count
            finally:
                sub.close()
            artifacts.append(
                OutputArtifact(
                    filename=out_pdf.name,
                    path=str(out_pdf),
                    mime_type="application/pdf",
                    size_bytes=out_pdf.stat().st_size,
                    page_count=pcount,
                )
            )

    return ToolResult(
        artifacts=artifacts,
        message=f"Split PDF into {len(artifacts)} file(s).",
        message_ar=f"تم تقسيم ملف PDF إلى {len(artifacts)} ملفات بنجاح.",
        stats={"parts_created": len(artifacts), "pages_processed": total},
    )


# ---------------------------------------------------------------------------
# 3. Compress PDF
# ---------------------------------------------------------------------------

def _compress_single_pdf(
    src: Path,
    out_pdf: Path,
    level: str,
    cancel_check: Optional[CancelCheck],
) -> tuple[int, int, int]:
    profiles = {
        "low": {"max_dim": 2200, "jpeg_quality": 85, "min_bytes": 16384},
        "medium": {"max_dim": 1400, "jpeg_quality": 68, "min_bytes": 6144},
        "high": {"max_dim": 960, "jpeg_quality": 45, "min_bytes": 2048},
    }
    cfg = profiles.get(level, profiles["medium"])
    original_bytes = src.stat().st_size

    doc = fitz.open(str(src))
    if doc.needs_pass:
        doc.close()
        raise ValueError(f"PDF '{src.name}' is encrypted; unlock it before compressing.")

    try:
        total_pages = doc.page_count
        replaced_xrefs: set[int] = set()

        for p_idx in range(total_pages):
            check_cancel(cancel_check)
            page = doc[p_idx]
            for img_info in page.get_images(full=True):
                xref = int(img_info[0])
                smask = int(img_info[1]) if len(img_info) > 1 else 0
                if xref in replaced_xrefs or smask > 0:
                    continue
                replaced_xrefs.add(xref)
                try:
                    extracted = doc.extract_image(xref)
                    raw_img_bytes = extracted.get("image")
                    if not raw_img_bytes or len(raw_img_bytes) < cfg["min_bytes"]:
                        continue

                    with Image.open(io.BytesIO(raw_img_bytes)) as pil_img:
                        w, h = pil_img.size
                        max_dim = cfg["max_dim"]
                        if max(w, h) > max_dim:
                            scale = max_dim / float(max(w, h))
                            new_size = (max(1, int(w * scale)), max(1, int(h * scale)))
                            pil_img = pil_img.resize(new_size, Image.Resampling.LANCZOS)

                        buf = io.BytesIO()
                        if "A" in pil_img.getbands():
                            pil_img.save(buf, format="PNG", optimize=True, compress_level=9)
                        else:
                            if pil_img.mode not in ("RGB", "L"):
                                pil_img = pil_img.convert("RGB")
                            pil_img.save(buf, format="JPEG", quality=cfg["jpeg_quality"], optimize=True)

                        candidate_bytes = buf.getvalue()
                        if len(candidate_bytes) < len(raw_img_bytes) * 0.96:
                            page.replace_image(xref, stream=candidate_bytes)
                except Exception:
                    continue

        fitz_tmp = out_pdf.with_suffix(".fitz.tmp.pdf")
        doc.save(
            str(fitz_tmp),
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            clean=True,
        )
    finally:
        doc.close()

    # Also test pikepdf stream optimization and keep the smaller valid output
    pike_tmp = out_pdf.with_suffix(".pike.tmp.pdf")
    try:
        with pikepdf.open(str(fitz_tmp)) as pk:
            pk.save(
                str(pike_tmp),
                compress_streams=True,
                object_stream_mode=pikepdf.ObjectStreamMode.generate,
                recompress_flate=True,
            )
        if pike_tmp.exists() and pike_tmp.stat().st_size < fitz_tmp.stat().st_size:
            fitz_tmp.unlink(missing_ok=True)
            pike_tmp.replace(out_pdf)
        else:
            pike_tmp.unlink(missing_ok=True)
            fitz_tmp.replace(out_pdf)
    except Exception:
        pike_tmp.unlink(missing_ok=True)
        fitz_tmp.replace(out_pdf)

    if out_pdf.stat().st_size > original_bytes > 0:
        shutil.copy2(src, out_pdf)

    compressed_bytes = out_pdf.stat().st_size
    return original_bytes, compressed_bytes, total_pages


def run_compress_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    level = str(options.get("level", "medium")).strip().lower()
    if level not in {"low", "medium", "high"}:
        level = "medium"

    artifacts: list[OutputArtifact] = []
    total_before = 0
    total_after = 0
    total_pages = 0

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 15 + int((idx / max(len(input_paths), 1)) * 75)
        report_progress(
            progress_cb,
            pct,
            f"Compressing {src.name} ({level})...",
            f"جارٍ ضغط {src.name} (مستوى {level})...",
        )
        out_pdf = unique_path(output_dir, f"{src.stem}_compressed.pdf")
        before, after, pages = _compress_single_pdf(src, out_pdf, level, cancel_check)
        total_before += before
        total_after += after
        total_pages += pages
        artifacts.append(
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=after,
                page_count=pages,
            )
        )

    saved_pct = (
        max(0, round(((total_before - total_after) / total_before) * 100))
        if total_before > 0
        else 0
    )

    return ToolResult(
        artifacts=artifacts,
        message=f"Compressed PDF ({saved_pct}% smaller).",
        message_ar=f"تم ضغط ملف PDF وتوفير {saved_pct}% من الحجم.",
        stats={
            "original_bytes": total_before,
            "compressed_bytes": total_after,
            "saved_percent": saved_pct,
            "pages_processed": total_pages,
            "level": level,
        },
    )


# ---------------------------------------------------------------------------
# 4. Rotate PDF
# ---------------------------------------------------------------------------

def run_rotate_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    angle = int(options.get("angle", 90))
    if angle % 90 != 0:
        raise ValueError("PDF rotation angle must be a multiple of 90 (90, 180, 270).")

    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_rotated.pdf")
    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before rotating.")
        total = doc.page_count
        target_pages = set(parse_page_spec(options.get("pages", "all"), total, default_all=True))
        report_progress(progress_cb, 45, "Applying page rotations...", "جارٍ تدوير الصفحات المحددة...")
        for p_num in sorted(target_pages):
            check_cancel(cancel_check)
            page = doc[p_num - 1]
            page.set_rotation((page.rotation + angle) % 360)
        doc.save(str(out_pdf), deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=total,
            )
        ],
        message=f"Rotated {len(target_pages)} page(s) by {angle}°.",
        message_ar=f"تم تدوير {len(target_pages)} صفحة بزاوية {angle}°.",
        stats={"pages_processed": len(target_pages), "angle": angle},
    )


# ---------------------------------------------------------------------------
# 5. Delete PDF Pages
# ---------------------------------------------------------------------------

def run_delete_pdf_pages(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_edited.pdf")
    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before deleting pages.")
        total = doc.page_count
        to_delete = set(parse_page_spec(options.get("pages"), total, default_all=False))
        if not to_delete:
            raise ValueError("Please select at least one page to delete.")
        if len(to_delete) >= total:
            raise ValueError("Cannot delete every page in the PDF; at least one page must remain.")

        check_cancel(cancel_check)
        report_progress(progress_cb, 50, "Deleting selected pages...", "جارٍ حذف الصفحات المحددة...")
        keep_indices = [i for i in range(total) if (i + 1) not in to_delete]
        doc.select(keep_indices)
        doc.save(str(out_pdf), garbage=3, deflate=True)
        remaining = doc.page_count
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=remaining,
            )
        ],
        message=f"Deleted {len(to_delete)} page(s); {remaining} page(s) remaining.",
        message_ar=f"تم حذف {len(to_delete)} صفحة؛ يتبقى {remaining} صفحة.",
        stats={"deleted_pages": len(to_delete), "pages_processed": remaining},
    )


# ---------------------------------------------------------------------------
# 6. Reorder PDF Pages
# ---------------------------------------------------------------------------

def run_reorder_pdf_pages(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_reordered.pdf")
    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before reordering.")
        total = doc.page_count
        raw_order = options.get("order") or []
        if not raw_order:
            order = list(range(1, total + 1))
        else:
            order = [int(p) for p in raw_order]
            for p in order:
                if p < 1 or p > total:
                    raise ValueError(f"Page number {p} is out of range (1..{total}).")

        check_cancel(cancel_check)
        report_progress(progress_cb, 55, "Reordering PDF pages...", "جارٍ إعادة ترتيب الصفحات...")
        doc.select([p - 1 for p in order])
        doc.save(str(out_pdf), garbage=3, deflate=True)
        final_pages = doc.page_count
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=final_pages,
            )
        ],
        message=f"Reordered {final_pages} page(s).",
        message_ar=f"تم حفظ الترتيب الجديد ({final_pages} صفحة).",
        stats={"pages_processed": final_pages},
    )


# ---------------------------------------------------------------------------
# 7. Extract PDF Pages
# ---------------------------------------------------------------------------

def run_extract_pdf_pages(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    src = input_paths[0]
    separate = bool(options.get("separate_files", False))
    artifacts: list[OutputArtifact] = []

    with fitz.open(str(src)) as doc:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before extracting pages.")
        total = doc.page_count
        selected = parse_page_spec(options.get("pages"), total, default_all=False)
        if not selected:
            raise ValueError("Please select at least one page to extract.")

        if separate:
            for idx, p_num in enumerate(selected, start=1):
                check_cancel(cancel_check)
                pct = 15 + int((idx / len(selected)) * 80)
                report_progress(progress_cb, pct, f"Extracting page {p_num}...", f"جارٍ استخراج الصفحة {p_num}...")
                out_pdf = unique_path(output_dir, f"{src.stem}_page_{p_num:03d}.pdf")
                sub = fitz.open()
                try:
                    sub.insert_pdf(doc, from_page=p_num - 1, to_page=p_num - 1)
                    sub.save(str(out_pdf), garbage=3, deflate=True)
                finally:
                    sub.close()
                artifacts.append(
                    OutputArtifact(
                        filename=out_pdf.name,
                        path=str(out_pdf),
                        mime_type="application/pdf",
                        size_bytes=out_pdf.stat().st_size,
                        page_count=1,
                    )
                )
        else:
            check_cancel(cancel_check)
            report_progress(progress_cb, 55, "Building extracted PDF...", "جارٍ إنشاء ملف الصفحات المستخرجة...")
            out_pdf = unique_path(output_dir, f"{src.stem}_extracted.pdf")
            sub = fitz.open()
            try:
                for p_num in selected:
                    sub.insert_pdf(doc, from_page=p_num - 1, to_page=p_num - 1)
                sub.save(str(out_pdf), garbage=3, deflate=True)
            finally:
                sub.close()
            artifacts.append(
                OutputArtifact(
                    filename=out_pdf.name,
                    path=str(out_pdf),
                    mime_type="application/pdf",
                    size_bytes=out_pdf.stat().st_size,
                    page_count=len(selected),
                )
            )

    return ToolResult(
        artifacts=artifacts,
        message=f"Extracted {len(selected)} page(s).",
        message_ar=f"تم استخراج {len(selected)} صفحة بنجاح.",
        stats={"pages_processed": len(selected)},
    )


# ---------------------------------------------------------------------------
# 8. Add Page Numbers
# ---------------------------------------------------------------------------

def _build_text_stamp_pdf(
    width: float,
    height: float,
    draw_fn,
) -> fitz.Document:
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=(width, height))
    draw_fn(c)
    c.save()
    return fitz.open(stream=buf.getvalue(), filetype="pdf")


def run_add_page_numbers(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    position = str(options.get("position", "bottom-center")).strip().lower()
    start_num = int(options.get("start_number", 1) or 1)
    fmt = str(options.get("format", "{n}") or "{n}")
    numerals = str(options.get("numerals", "latin")).strip().lower()
    font_size = max(6.0, min(48.0, float(options.get("font_size", 11) or 11)))
    r, g, b = parse_hex_color(str(options.get("color", "#334155")))

    reg_font, _ = register_reportlab_fonts()
    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_numbered.pdf")

    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before numbering pages.")
        total = doc.page_count
        total_display = start_num + total - 1

        for idx in range(total):
            check_cancel(cancel_check)
            pct = 10 + int(((idx + 1) / max(total, 1)) * 85)
            report_progress(
                progress_cb,
                pct,
                f"Numbering page {idx + 1}/{total}...",
                f"جارٍ ترقيم الصفحة {idx + 1} من {total}...",
            )
            page = doc[idx]
            rect = page.rect
            cur_num = start_num + idx

            raw_label = fmt.replace("{n}", str(cur_num)).replace("{total}", str(total_display))
            if numerals == "arabic":
                raw_label = to_arabic_numerals(raw_label)
            shaped_label = shape_arabic(raw_label)

            margin_x = 28.0
            margin_y = 20.0
            is_top = position.startswith("top")
            y_pos = rect.height - margin_y - font_size * 0.4 if is_top else margin_y

            def _draw(c: rl_canvas.Canvas, w=rect.width, y=y_pos, text=shaped_label):
                c.setFont(reg_font, font_size)
                c.setFillColorRGB(r, g, b)
                if position.endswith("left"):
                    c.drawString(margin_x, y, text)
                elif position.endswith("right"):
                    c.drawRightString(w - margin_x, y, text)
                else:
                    c.drawCentredString(w / 2.0, y, text)

            stamp_doc = _build_text_stamp_pdf(rect.width, rect.height, _draw)
            try:
                page.show_pdf_page(rect, stamp_doc, 0, overlay=True)
            finally:
                stamp_doc.close()

        doc.save(str(out_pdf), deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=total,
            )
        ],
        message=f"Added page numbers to {total} page(s).",
        message_ar=f"تم ترقيم {total} صفحة بنجاح.",
        stats={"pages_processed": total, "numerals": numerals},
    )


# ---------------------------------------------------------------------------
# 9. Add Watermark (Text or Image)
# ---------------------------------------------------------------------------

def run_add_watermark(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    pdf_path: Optional[Path] = None
    wm_img_path: Optional[Path] = None
    for p in input_paths:
        if p.suffix.lower() == ".pdf" and pdf_path is None:
            pdf_path = p
        else:
            wm_img_path = p

    if pdf_path is None:
        raise ValueError("Add Watermark requires a PDF file.")

    opacity = max(0.05, min(0.95, float(options.get("opacity", 0.25) or 0.25)))
    angle = float(options.get("angle", 45) if options.get("angle") is not None else 45)
    font_size = max(10.0, min(140.0, float(options.get("font_size", 48) or 48)))
    tile = bool(options.get("tile", False))
    r, g, b = parse_hex_color(str(options.get("color", "#64748B")))
    text = str(options.get("text", "CONFIDENTIAL") or "").strip()

    if wm_img_path is None and not text:
        raise ValueError("Please enter watermark text or upload a watermark image.")

    reg_font, bold_font = register_reportlab_fonts()
    out_pdf = unique_path(output_dir, f"{pdf_path.stem}_watermarked.pdf")

    prepared_img_bytes: Optional[bytes] = None
    wm_ratio = 1.0
    if wm_img_path is not None:
        with Image.open(wm_img_path) as raw_wm:
            wm = raw_wm.convert("RGBA")
            alpha = wm.getchannel("A").point(lambda a: int(a * opacity))
            wm.putalpha(alpha)
            if angle:
                wm = wm.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
            wm_ratio = wm.height / max(1, wm.width)
            buf = io.BytesIO()
            wm.save(buf, format="PNG")
            prepared_img_bytes = buf.getvalue()

    doc = fitz.open(str(pdf_path))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before watermarking.")
        total = doc.page_count
        shaped_text = shape_arabic(text) if text else ""

        for idx in range(total):
            check_cancel(cancel_check)
            pct = 10 + int(((idx + 1) / max(total, 1)) * 85)
            report_progress(
                progress_cb,
                pct,
                f"Watermarking page {idx + 1}/{total}...",
                f"جارٍ إضافة العلامة المائية للصفحة {idx + 1} من {total}...",
            )
            page = doc[idx]
            rect = page.rect

            if prepared_img_bytes is not None:
                wm_w = rect.width * (0.28 if tile else 0.45)
                wm_h = wm_w * wm_ratio
                if tile:
                    step_x = rect.width / 2.2
                    step_y = rect.height / 2.5
                    y = 20.0
                    while y < rect.height - 10:
                        x = 20.0
                        while x < rect.width - 10:
                            box = fitz.Rect(x, y, x + wm_w, y + wm_h)
                            page.insert_image(box, stream=prepared_img_bytes, keep_proportion=True, overlay=True)
                            x += step_x
                        y += step_y
                else:
                    cx = rect.x0 + rect.width / 2.0
                    cy = rect.y0 + rect.height / 2.0
                    box = fitz.Rect(cx - wm_w / 2.0, cy - wm_h / 2.0, cx + wm_w / 2.0, cy + wm_h / 2.0)
                    page.insert_image(box, stream=prepared_img_bytes, keep_proportion=True, overlay=True)
            else:
                def _draw_wm(c: rl_canvas.Canvas, w=rect.width, h=rect.height):
                    c.saveState()
                    c.setFillColorRGB(r, g, b)
                    try:
                        c.setFillAlpha(opacity)
                    except Exception:
                        pass
                    eff_size = font_size * (0.55 if tile else 1.0)
                    c.setFont(bold_font, eff_size)
                    if tile:
                        step_x = max(140.0, w / 2.4)
                        step_y = max(120.0, h / 3.2)
                        yy = step_y * 0.45
                        while yy < h:
                            xx = step_x * 0.45
                            while xx < w:
                                c.saveState()
                                c.translate(xx, yy)
                                c.rotate(angle)
                                c.drawCentredString(0, -eff_size * 0.35, shaped_text)
                                c.restoreState()
                                xx += step_x
                            yy += step_y
                    else:
                        c.translate(w / 2.0, h / 2.0)
                        c.rotate(angle)
                        c.drawCentredString(0, -eff_size * 0.35, shaped_text)
                    c.restoreState()

                stamp_doc = _build_text_stamp_pdf(rect.width, rect.height, _draw_wm)
                try:
                    page.show_pdf_page(rect, stamp_doc, 0, overlay=True)
                finally:
                    stamp_doc.close()

        doc.save(str(out_pdf), deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=total,
            )
        ],
        message=f"Applied watermark across {total} page(s).",
        message_ar=f"تمت إضافة العلامة المائية على {total} صفحة.",
        stats={"pages_processed": total, "tile": tile},
    )


# ---------------------------------------------------------------------------
# 10. Protect PDF (AES-256)
# ---------------------------------------------------------------------------

def run_protect_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    user_pw = str(options.get("user_password", "") or "")
    owner_pw = str(options.get("owner_password", "") or "") or user_pw
    if not user_pw:
        raise ValueError("Please provide a password to encrypt this PDF.")

    allow_printing = bool(options.get("allow_printing", True))
    allow_copying = bool(options.get("allow_copying", False))

    perms = int(fitz.PDF_PERM_ACCESSIBILITY)
    if allow_printing:
        perms |= int(fitz.PDF_PERM_PRINT)
    if allow_copying:
        perms |= int(fitz.PDF_PERM_COPY)

    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_protected.pdf")
    check_cancel(cancel_check)
    report_progress(progress_cb, 45, "Encrypting PDF with AES-256...", "جارٍ تشفير الملف بتقنية AES-256...")

    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is already password-protected; unlock it first before re-encrypting.")
        pages = doc.page_count
        doc.save(
            str(out_pdf),
            encryption=fitz.PDF_ENCRYPT_AES_256,
            user_pw=user_pw,
            owner_pw=owner_pw,
            permissions=perms,
            deflate=True,
        )
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=pages,
            )
        ],
        message="Encrypted PDF with AES-256 password protection.",
        message_ar="تمت حماية ملف PDF بتشفير AES-256 بنجاح.",
        stats={"pages_processed": pages, "encryption": "AES-256", "allow_printing": allow_printing, "allow_copying": allow_copying},
    )


# ---------------------------------------------------------------------------
# 11. Unlock PDF
# ---------------------------------------------------------------------------

def run_unlock_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    password = str(options.get("password", "") or "")
    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_unlocked.pdf")
    warnings: list[str] = []

    check_cancel(cancel_check)
    report_progress(progress_cb, 45, "Verifying password and removing encryption...", "جارٍ التحقق من كلمة المرور وإزالة الحماية...")

    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            if not password:
                raise ValueError("This PDF requires a password to unlock.")
            if doc.authenticate(password) == 0:
                raise ValueError("Incorrect PDF password. Please verify and try again.")
        elif not doc.is_encrypted:
            warnings.append("This PDF had no password protection; saved an open copy.")

        pages = doc.page_count
        doc.save(str(out_pdf), encryption=fitz.PDF_ENCRYPT_NONE, deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=pages,
            )
        ],
        message="PDF password protection removed.",
        message_ar="تمت إزالة كلمة المرور وفك قفل الملف بنجاح.",
        warnings=warnings,
        stats={"pages_processed": pages},
    )


# ---------------------------------------------------------------------------
# 12. Sign PDF
# ---------------------------------------------------------------------------

def _render_text_signature_png(sig_text: str, color_hex: str = "#1E3A8A") -> bytes:
    img = Image.new("RGBA", (600, 200), (255, 255, 255, 0))
    draw = ImageDraw.Draw(img)
    r, g, b = parse_hex_color(color_hex)
    fill = (int(r * 255), int(g * 255), int(b * 255), 255)
    from app.services.utils import find_arabic_font_path
    from PIL import ImageFont

    font_path = find_arabic_font_path(bold=True)
    font = ImageFont.truetype(str(font_path), 56) if font_path else ImageFont.load_default()
    shaped = shape_arabic(sig_text)
    bbox = draw.textbbox((0, 0), shaped, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((600 - tw) / 2, (200 - th) / 2), shaped, font=font, fill=fill)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def run_sign_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    data_url = str(options.get("signature_data_url") or options.get("signatureDataUrl") or "").strip()
    sig_text = str(options.get("signature_text", "") or "").strip()

    if data_url:
        sig_bytes = decode_data_url(data_url)
    elif sig_text:
        sig_bytes = _render_text_signature_png(sig_text)
    else:
        raise ValueError("Please draw, type, or upload a signature before signing.")

    # Normalize signature via Pillow so any PNG/JPG/WEBP data URL embeds cleanly
    with Image.open(io.BytesIO(sig_bytes)) as pil_sig:
        buf = io.BytesIO()
        pil_sig.convert("RGBA").save(buf, format="PNG")
        clean_sig_png = buf.getvalue()

    target_page_num = int(options.get("page", 1) or 1)
    x = max(0.0, min(0.98, float(options.get("x", 0.6))))
    y = max(0.0, min(0.98, float(options.get("y", 0.78))))
    width = max(0.02, min(1.0 - x, float(options.get("width", 0.25))))
    height = max(0.02, min(1.0 - y, float(options.get("height", 0.1))))

    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_signed.pdf")
    check_cancel(cancel_check)
    report_progress(progress_cb, 50, "Embedding signature onto PDF...", "جارٍ تثبيت التوقيع على الصفحة...")

    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before signing.")
        total = doc.page_count
        if target_page_num < 1 or target_page_num > total:
            raise ValueError(f"Target page {target_page_num} is out of range (1..{total}).")
        page = doc[target_page_num - 1]
        r = page.rect
        target_rect = fitz.Rect(
            r.x0 + x * r.width,
            r.y0 + y * r.height,
            r.x0 + (x + width) * r.width,
            r.y0 + (y + height) * r.height,
        )
        page.insert_image(target_rect, stream=clean_sig_png, keep_proportion=True, overlay=True)
        doc.save(str(out_pdf), deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=total,
            )
        ],
        message=f"Signature embedded on page {target_page_num}.",
        message_ar=f"تم توقيع الصفحة رقم {target_page_num} بنجاح.",
        stats={"signed_page": target_page_num, "pages_processed": total},
    )


# ---------------------------------------------------------------------------
# 13. Edit PDF (Text + Image Annotations)
# ---------------------------------------------------------------------------

def run_edit_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    annotations = options.get("annotations") or []
    if not isinstance(annotations, list) or len(annotations) == 0:
        raise ValueError("Please add at least one text or image annotation before saving.")

    reg_font, bold_font = register_reportlab_fonts()
    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_edited.pdf")

    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before editing.")
        total = doc.page_count

        # Group annotations by 1-based page
        by_page: dict[int, list[dict[str, Any]]] = {}
        for ann in annotations:
            if not isinstance(ann, dict):
                continue
            p_num = int(ann.get("page", 1) or 1)
            if p_num < 1 or p_num > total:
                raise ValueError(f"Annotation page {p_num} is out of range (1..{total}).")
            by_page.setdefault(p_num, []).append(ann)

        for idx, (p_num, page_anns) in enumerate(by_page.items(), start=1):
            check_cancel(cancel_check)
            pct = 15 + int((idx / max(len(by_page), 1)) * 75)
            report_progress(
                progress_cb,
                pct,
                f"Applying annotations on page {p_num}...",
                f"جارٍ تطبيق التعديلات على الصفحة {p_num}...",
            )
            page = doc[p_num - 1]
            r = page.rect

            text_items: list[dict[str, Any]] = []
            for ann in page_anns:
                ann_type = str(ann.get("type", "text")).lower()
                ax = max(0.0, min(0.99, float(ann.get("x", 0.1))))
                ay = max(0.0, min(0.99, float(ann.get("y", 0.1))))
                aw = max(0.02, min(1.0 - ax, float(ann.get("width", 0.3))))
                ah = max(0.02, min(1.0 - ay, float(ann.get("height", 0.1))))

                if ann_type == "image":
                    img_url = str(ann.get("imageDataUrl") or ann.get("image_data_url") or "").strip()
                    if not img_url:
                        continue
                    raw_img = decode_data_url(img_url)
                    with Image.open(io.BytesIO(raw_img)) as pil_img:
                        buf = io.BytesIO()
                        pil_img.convert("RGBA").save(buf, format="PNG")
                        img_png = buf.getvalue()
                    target_rect = fitz.Rect(
                        r.x0 + ax * r.width,
                        r.y0 + ay * r.height,
                        r.x0 + (ax + aw) * r.width,
                        r.y0 + (ay + ah) * r.height,
                    )
                    page.insert_image(target_rect, stream=img_png, keep_proportion=True, overlay=True)
                else:
                    txt = str(ann.get("text", "") or "").strip()
                    if txt:
                        text_items.append(
                            {
                                "x": ax,
                                "y": ay,
                                "w": aw,
                                "h": ah,
                                "text": txt,
                                "font_size": max(6.0, min(96.0, float(ann.get("fontSize") or ann.get("font_size") or 16))),
                                "color": str(ann.get("color") or "#1E3A8A"),
                            }
                        )

            if text_items:
                def _draw_texts(c: rl_canvas.Canvas, items=text_items, pw=r.width, ph=r.height):
                    for item in items:
                        cr, cg, cb = parse_hex_color(item["color"])
                        c.setFillColorRGB(cr, cg, cb)
                        fs = item["font_size"]
                        c.setFont(bold_font, fs)
                        cx = (item["x"] + item["w"] / 2.0) * pw
                        lines = [ln for ln in item["text"].splitlines() if ln.strip()] or [item["text"]]
                        line_h = fs * 1.25
                        center_y = ph - (item["y"] + item["h"] / 2.0) * ph - fs * 0.35
                        start_y = center_y + ((len(lines) - 1) * line_h) / 2.0
                        for l_idx, ln in enumerate(lines):
                            c.drawCentredString(cx, start_y - l_idx * line_h, shape_arabic(ln))

                stamp_doc = _build_text_stamp_pdf(r.width, r.height, _draw_texts)
                try:
                    page.show_pdf_page(r, stamp_doc, 0, overlay=True)
                finally:
                    stamp_doc.close()

        doc.save(str(out_pdf), deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=total,
            )
        ],
        message=f"Applied {len(annotations)} annotation(s) to PDF.",
        message_ar=f"تم حفظ {len(annotations)} تعديل على ملف PDF بنجاح.",
        stats={"annotations_applied": len(annotations), "pages_processed": total},
    )


# ---------------------------------------------------------------------------
# 14. Crop PDF
# ---------------------------------------------------------------------------

def run_crop_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    left = max(0.0, min(0.95, float(options.get("left", 0.05))))
    top = max(0.0, min(0.95, float(options.get("top", 0.05))))
    right = max(0.05, min(1.0, float(options.get("right", 0.95))))
    bottom = max(0.05, min(1.0, float(options.get("bottom", 0.95))))

    if right <= left or bottom <= top:
        raise ValueError("Invalid crop bounds: right must exceed left and bottom must exceed top.")

    src = input_paths[0]
    out_pdf = unique_path(output_dir, f"{src.stem}_cropped.pdf")

    doc = fitz.open(str(src))
    try:
        if doc.needs_pass:
            raise ValueError("PDF is password-protected; unlock it before cropping.")
        total = doc.page_count
        target_pages = set(parse_page_spec(options.get("pages", "all"), total, default_all=True))

        report_progress(progress_cb, 50, "Cropping PDF pages...", "جارٍ قص هوامش الصفحات...")
        for p_num in sorted(target_pages):
            check_cancel(cancel_check)
            page = doc[p_num - 1]
            r = page.rect
            visual_rect = fitz.Rect(
                r.x0 + left * r.width,
                r.y0 + top * r.height,
                r.x0 + right * r.width,
                r.y0 + bottom * r.height,
            )
            unrotated_rect = visual_rect * page.derotation_matrix if page.rotation else visual_rect
            unrotated_rect = unrotated_rect & page.mediabox
            if not unrotated_rect.is_empty and unrotated_rect.width >= 10 and unrotated_rect.height >= 10:
                page.set_cropbox(unrotated_rect)

        doc.save(str(out_pdf), deflate=True)
    finally:
        doc.close()

    return ToolResult(
        artifacts=[
            OutputArtifact(
                filename=out_pdf.name,
                path=str(out_pdf),
                mime_type="application/pdf",
                size_bytes=out_pdf.stat().st_size,
                page_count=total,
            )
        ],
        message=f"Cropped {len(target_pages)} PDF page(s).",
        message_ar=f"تم قص {len(target_pages)} صفحة بنجاح.",
        stats={"pages_processed": len(target_pages)},
    )


# ---------------------------------------------------------------------------
# 15. Compare PDF (Text diff + side-by-side visual highlights + report PDF)
# ---------------------------------------------------------------------------

def _render_page_rgb(doc: fitz.Document, idx: int, target_width: int = 560) -> Image.Image:
    if idx >= doc.page_count:
        return Image.new("RGB", (target_width, int(target_width * 1.414)), (248, 250, 252))
    page = doc[idx]
    scale = target_width / max(1.0, page.rect.width)
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    return Image.frombytes("RGB", [pix.width, pix.height], pix.samples)


def run_compare_pdf(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    if len(input_paths) < 2:
        raise ValueError("Compare PDF requires exactly 2 PDF files.")

    pdf_a, pdf_b = input_paths[0], input_paths[1]
    reg_font, bold_font = register_reportlab_fonts()

    doc_a = fitz.open(str(pdf_a))
    doc_b = fitz.open(str(pdf_b))
    try:
        if doc_a.needs_pass or doc_b.needs_pass:
            raise ValueError("Encrypted PDFs must be unlocked before comparing.")

        pages_a = doc_a.page_count
        pages_b = doc_b.page_count
        max_pages = max(pages_a, pages_b)

        diff_png_paths: list[Path] = []
        changed_pages: list[int] = []
        all_added: list[str] = []
        all_removed: list[str] = []
        unified_snippets: list[str] = []
        total_similarity = 0.0

        for idx in range(max_pages):
            check_cancel(cancel_check)
            pct = 10 + int(((idx + 1) / max(max_pages, 1)) * 70)
            report_progress(
                progress_cb,
                pct,
                f"Comparing page {idx + 1}/{max_pages}...",
                f"جارٍ مقارنة الصفحة {idx + 1} من {max_pages}...",
            )

            txt_a = doc_a[idx].get_text("text").splitlines() if idx < pages_a else []
            txt_b = doc_b[idx].get_text("text").splitlines() if idx < pages_b else []
            ratio = difflib.SequenceMatcher(None, "\n".join(txt_a), "\n".join(txt_b)).ratio()
            total_similarity += ratio

            udiff = list(
                difflib.unified_diff(
                    txt_a,
                    txt_b,
                    fromfile=f"{pdf_a.name} (P{idx + 1})",
                    tofile=f"{pdf_b.name} (P{idx + 1})",
                    lineterm="",
                )
            )
            page_text_changed = bool(udiff)
            for line in udiff:
                if line.startswith("+") and not line.startswith("+++"):
                    all_added.append(f"P{idx + 1}: {line[1:]}")
                elif line.startswith("-") and not line.startswith("---"):
                    all_removed.append(f"P{idx + 1}: {line[1:]}")
            if udiff:
                unified_snippets.extend(udiff[:25])

            # Visual side-by-side + highlighted difference strip
            img_a = _render_page_rgb(doc_a, idx)
            img_b = _render_page_rgb(doc_b, idx)
            w = max(img_a.width, img_b.width)
            h = max(img_a.height, img_b.height)

            canvas_a = Image.new("RGB", (w, h), (255, 255, 255))
            canvas_a.paste(img_a, (0, 0))
            canvas_b = Image.new("RGB", (w, h), (255, 255, 255))
            canvas_b.paste(img_b, (0, 0))

            diff_arr = np.abs(np.asarray(canvas_a, dtype=np.int16) - np.asarray(canvas_b, dtype=np.int16)).max(axis=2)
            diff_mask = diff_arr > 24
            visual_changed = bool(np.any(diff_mask))
            if page_text_changed or visual_changed or idx >= pages_a or idx >= pages_b:
                changed_pages.append(idx + 1)

            # Build red-highlighted overlay on canvas_b
            base_gray = canvas_b.convert("L").convert("RGB")
            highlight_arr = np.asarray(base_gray, dtype=np.uint8).copy()
            highlight_arr[diff_mask] = [239, 68, 68]  # vivid red diff highlights
            diff_overlay = Image.fromarray(highlight_arr)

            # Side-by-side composite: [A | B | Visual Diff]
            gap = 12
            header_h = 30
            comp_w = w * 3 + gap * 4
            comp_h = h + header_h + gap * 2
            composite = Image.new("RGB", (comp_w, comp_h), (241, 245, 249))
            draw = ImageDraw.Draw(composite)
            draw.text((gap, 8), f"Original (A) - P{idx + 1}", fill=(30, 41, 59))
            draw.text((gap * 2 + w, 8), f"Modified (B) - P{idx + 1}", fill=(30, 41, 59))
            draw.text((gap * 3 + w * 2, 8), f"Visual Diff Highlights - P{idx + 1}", fill=(185, 28, 28))
            composite.paste(canvas_a, (gap, header_h + gap))
            composite.paste(canvas_b, (gap * 2 + w, header_h + gap))
            composite.paste(diff_overlay, (gap * 3 + w * 2, header_h + gap))

            diff_png = unique_path(output_dir, f"{pdf_a.stem}_vs_{pdf_b.stem}_diff_p{idx + 1:03d}.png")
            composite.save(diff_png, format="PNG", optimize=True)
            diff_png_paths.append(diff_png)

        similarity_pct = round((total_similarity / max(max_pages, 1)) * 100, 1)
        identical = len(changed_pages) == 0 and pages_a == pages_b

        diff_summary: dict[str, Any] = {
            "file_a": pdf_a.name,
            "file_b": pdf_b.name,
            "pages_a": pages_a,
            "pages_b": pages_b,
            "identical": identical,
            "similarity_percent": similarity_pct,
            "changed_pages": changed_pages,
            "added_lines_count": len(all_added),
            "removed_lines_count": len(all_removed),
            "added_samples": all_added[:15],
            "removed_samples": all_removed[:15],
        }

        text_preview_lines = [
            f"Comparison: {pdf_a.name} ({pages_a}p) vs {pdf_b.name} ({pages_b}p)",
            f"Similarity: {similarity_pct}% | Changed pages: {changed_pages or 'None'}",
            f"Added lines: {len(all_added)} | Removed lines: {len(all_removed)}",
            "",
            *unified_snippets[:80],
        ]
        text_preview = "\n".join(text_preview_lines).strip()

        # Build downloadable Comparison Report PDF
        report_progress(progress_cb, 88, "Generating comparison PDF report...", "جارٍ إنشاء تقرير المقارنة PDF...")
        report_pdf = unique_path(output_dir, f"{pdf_a.stem}_vs_{pdf_b.stem}_diff_report.pdf")
        h_style = ParagraphStyle("CmpH", fontName=bold_font, fontSize=16, leading=22, alignment=TA_LEFT, textColor=colors.HexColor("#1e293b"))
        b_style = ParagraphStyle("CmpB", fontName=reg_font, fontSize=10, leading=14, alignment=TA_LEFT, textColor=colors.HexColor("#334155"))

        story: list[Any] = [
            Paragraph("PDF Master — Document Comparison Report", h_style),
            Spacer(1, 8),
            Paragraph(xml_escape(shape_arabic(f"Original (A): {pdf_a.name} ({pages_a} pages)")), b_style),
            Paragraph(xml_escape(shape_arabic(f"Modified (B): {pdf_b.name} ({pages_b} pages)")), b_style),
            Paragraph(f"Text Similarity: {similarity_pct}% | Changed Pages: {changed_pages or 'None'}", b_style),
            Paragraph(f"Added Lines: {len(all_added)} | Removed Lines: {len(all_removed)}", b_style),
            Spacer(1, 10),
        ]
        for line in unified_snippets[:50]:
            story.append(Paragraph(xml_escape(shape_arabic(line[:180])), b_style))

        for diff_png in diff_png_paths:
            story.append(Spacer(1, 12))
            story.append(RLImage(str(diff_png), width=178 * mm, height=78 * mm, kind="proportional"))

        SimpleDocTemplate(
            str(report_pdf),
            pagesize=A4,
            leftMargin=14 * mm,
            rightMargin=14 * mm,
            topMargin=14 * mm,
            bottomMargin=14 * mm,
        ).build(story)

        artifacts: list[OutputArtifact] = [
            OutputArtifact(
                filename=report_pdf.name,
                path=str(report_pdf),
                mime_type="application/pdf",
                size_bytes=report_pdf.stat().st_size,
                page_count=_page_count(report_pdf),
            )
        ]
        for png_p in diff_png_paths:
            artifacts.append(
                OutputArtifact(
                    filename=png_p.name,
                    path=str(png_p),
                    mime_type="image/png",
                    size_bytes=png_p.stat().st_size,
                )
            )
    finally:
        doc_a.close()
        doc_b.close()

    return ToolResult(
        artifacts=artifacts,
        message=f"Comparison complete: {len(changed_pages)} changed page(s), {similarity_pct}% text similarity.",
        message_ar=f"اكتملت المقارنة: {len(changed_pages)} صفحة مختلفة، نسبة التشابه {similarity_pct}%.",
        text_preview=text_preview,
        diff_summary=diff_summary,
        stats={
            "pages_processed": max_pages,
            "similarity_percent": similarity_pct,
            "changed_pages_count": len(changed_pages),
        },
    )
