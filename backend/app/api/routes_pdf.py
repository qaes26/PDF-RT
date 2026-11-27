"""Inspection endpoints returning PDF page thumbnails/metadata and image previews."""

from __future__ import annotations

import base64
import io
import os
from pathlib import Path
import tempfile

import pymupdf as fitz
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from PIL import Image, ImageOps

from app.core.config import get_settings
from app.core.rate_limit import enforce_rate_limit
from app.core.security import read_and_validate_upload, validate_pdf_constraints
from app.models.schemas import ImageInspectResponse, PdfInspectResponse, PdfPageInfo

router = APIRouter()

INSPECT_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff", ".tif"]


@router.post(
    "/pdf/inspect",
    response_model=PdfInspectResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def inspect_pdf(
    file: UploadFile = File(...),
    password: str = Form(default=""),
    max_previews: int = Form(default=30, ge=0, le=100),
) -> PdfInspectResponse:
    """Inspect a PDF file and return page dimensions, metadata, encryption status, and thumbnails."""
    settings = get_settings()
    safe_name, data, _ = await read_and_validate_upload(
        file,
        allowed_extensions=[".pdf"],
        settings=settings,
    )

    tmp_fd, tmp_path_str = tempfile.mkstemp(prefix="inspect_", suffix=".pdf", dir=settings.tmp_jobs_dir)
    os.close(tmp_fd)
    tmp_path = Path(tmp_path_str)
    try:
        tmp_path.write_bytes(data)
        validate_pdf_constraints(tmp_path, max_pages=settings.max_pdf_pages)

        with fitz.open(str(tmp_path)) as doc:
            encrypted = bool(doc.is_encrypted)
            needs_password = bool(doc.needs_pass)
            if needs_password and password:
                if doc.authenticate(password):
                    needs_password = False

            if needs_password:
                return PdfInspectResponse(
                    filename=safe_name,
                    size_bytes=len(data),
                    page_count=doc.page_count,
                    encrypted=encrypted,
                    needs_password=True,
                    metadata={},
                    pages=[],
                    thumbnails_rendered=0,
                )

            raw_meta = doc.metadata or {}
            metadata = {k: v for k, v in raw_meta.items() if v}

            pages: list[PdfPageInfo] = []
            thumbnails_rendered = 0

            for idx in range(doc.page_count):
                page = doc[idx]
                rect = page.rect
                thumb_url: str | None = None
                if idx < max_previews:
                    scale = min(1.5, 260.0 / max(rect.width, 1.0))
                    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                    png_bytes = pix.tobytes("png")
                    b64 = base64.b64encode(png_bytes).decode("ascii")
                    thumb_url = f"data:image/png;base64,{b64}"
                    thumbnails_rendered += 1

                pages.append(
                    PdfPageInfo(
                        page_number=idx + 1,
                        width=round(float(rect.width), 2),
                        height=round(float(rect.height), 2),
                        rotation=int(page.rotation or 0),
                        thumbnail_data_url=thumb_url,
                    )
                )

            return PdfInspectResponse(
                filename=safe_name,
                size_bytes=len(data),
                page_count=doc.page_count,
                encrypted=encrypted,
                needs_password=False,
                metadata=metadata,
                pages=pages,
                thumbnails_rendered=thumbnails_rendered,
            )
    finally:
        tmp_path.unlink(missing_ok=True)


@router.post(
    "/image/inspect",
    response_model=ImageInspectResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def inspect_image(
    file: UploadFile = File(...),
) -> ImageInspectResponse:
    """Inspect an image file and return dimensions, format, alpha status, and preview."""
    settings = get_settings()
    safe_name, data, _ = await read_and_validate_upload(
        file,
        allowed_extensions=INSPECT_IMAGE_EXTENSIONS,
        settings=settings,
    )

    try:
        with Image.open(io.BytesIO(data)) as img:
            original_format = (img.format or Path(safe_name).suffix.lstrip(".")).upper()
            transposed = ImageOps.exif_transpose(img)
            width, height = transposed.size
            mode = transposed.mode
            has_alpha = mode in {"RGBA", "LA", "PA"} or (
                mode == "P" and "transparency" in transposed.info
            )

            preview_img = transposed.copy()
            preview_img.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
            out_buf = io.BytesIO()
            if has_alpha:
                if preview_img.mode != "RGBA":
                    preview_img = preview_img.convert("RGBA")
                preview_img.save(out_buf, format="PNG", optimize=True)
                preview_mime = "image/png"
            else:
                if preview_img.mode != "RGB":
                    preview_img = preview_img.convert("RGB")
                preview_img.save(out_buf, format="JPEG", quality=85, optimize=True)
                preview_mime = "image/jpeg"

            b64 = base64.b64encode(out_buf.getvalue()).decode("ascii")
            return ImageInspectResponse(
                filename=safe_name,
                size_bytes=len(data),
                width=width,
                height=height,
                format=original_format,
                mode=mode,
                has_alpha=has_alpha,
                preview_data_url=f"data:{preview_mime};base64,{b64}",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unable to parse image '{safe_name}': {exc}",
        ) from exc
