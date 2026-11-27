"""Central service dispatcher routing all 37 backend tools to their processing engines."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Callable, Optional

from app.models.schemas import CancelCheck, ProgressCallback, ToolResult
from app.services.from_pdf import (
    run_extract_pdf_images,
    run_pdf_to_excel,
    run_pdf_to_images,
    run_pdf_to_powerpoint,
    run_pdf_to_text,
    run_pdf_to_word,
)
from app.services.image_tools import (
    run_compress_image,
    run_convert_image,
    run_crop_image,
    run_enhance_image,
    run_remove_background,
    run_resize_image,
    run_rotate_image,
)
from app.services.pdf_edit import (
    run_add_page_numbers,
    run_add_watermark,
    run_compare_pdf,
    run_compress_pdf,
    run_crop_pdf,
    run_delete_pdf_pages,
    run_edit_pdf,
    run_extract_pdf_pages,
    run_merge_pdf,
    run_protect_pdf,
    run_reorder_pdf_pages,
    run_rotate_pdf,
    run_sign_pdf,
    run_split_pdf,
    run_unlock_pdf,
)
from app.services.to_pdf import (
    run_excel_to_pdf,
    run_html_to_pdf,
    run_images_to_pdf,
    run_powerpoint_to_pdf,
    run_txt_to_pdf,
    run_word_to_pdf,
)

EngineHandler = Callable[
    [list[Path], Path, dict[str, Any], Optional[ProgressCallback], Optional[CancelCheck]],
    ToolResult,
]


def _pdf_to_jpg(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    return run_pdf_to_images(
        input_paths,
        output_dir,
        options,
        fmt="jpg",
        progress_cb=progress_cb,
        cancel_check=cancel_check,
    )


def _pdf_to_png(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    return run_pdf_to_images(
        input_paths,
        output_dir,
        options,
        fmt="png",
        progress_cb=progress_cb,
        cancel_check=cancel_check,
    )


TOOL_HANDLERS: dict[str, EngineHandler] = {
    # To PDF (8)
    "word-to-pdf": run_word_to_pdf,
    "jpg-to-pdf": run_images_to_pdf,
    "png-to-pdf": run_images_to_pdf,
    "images-to-pdf": run_images_to_pdf,
    "powerpoint-to-pdf": run_powerpoint_to_pdf,
    "excel-to-pdf": run_excel_to_pdf,
    "html-to-pdf": run_html_to_pdf,
    "txt-to-pdf": run_txt_to_pdf,
    # From PDF (7)
    "pdf-to-word": run_pdf_to_word,
    "pdf-to-jpg": _pdf_to_jpg,
    "pdf-to-png": _pdf_to_png,
    "pdf-to-powerpoint": run_pdf_to_powerpoint,
    "pdf-to-excel": run_pdf_to_excel,
    "pdf-to-text": run_pdf_to_text,
    "extract-pdf-images": run_extract_pdf_images,
    # PDF Edit (15)
    "merge-pdf": run_merge_pdf,
    "split-pdf": run_split_pdf,
    "compress-pdf": run_compress_pdf,
    "rotate-pdf": run_rotate_pdf,
    "delete-pdf-pages": run_delete_pdf_pages,
    "reorder-pdf-pages": run_reorder_pdf_pages,
    "extract-pdf-pages": run_extract_pdf_pages,
    "add-page-numbers": run_add_page_numbers,
    "add-watermark": run_add_watermark,
    "protect-pdf": run_protect_pdf,
    "unlock-pdf": run_unlock_pdf,
    "sign-pdf": run_sign_pdf,
    "edit-pdf": run_edit_pdf,
    "crop-pdf": run_crop_pdf,
    "compare-pdf": run_compare_pdf,
    # Image Tools (7)
    "convert-image": run_convert_image,
    "compress-image": run_compress_image,
    "resize-image": run_resize_image,
    "crop-image": run_crop_image,
    "rotate-image": run_rotate_image,
    "enhance-image": run_enhance_image,
    "remove-background": run_remove_background,
}


def execute_tool(
    tool_id: str,
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    """Dispatch execution for any of the 37 supported tools."""
    handler = TOOL_HANDLERS.get(tool_id)
    if handler is None:
        raise ValueError(f"Unsupported tool ID: '{tool_id}'")

    output_dir.mkdir(parents=True, exist_ok=True)
    return handler(
        list(input_paths),
        output_dir,
        dict(options or {}),
        progress_cb,
        cancel_check,
    )
