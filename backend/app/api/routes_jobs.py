"""Job submission, polling, cancellation, and file/ZIP download endpoints."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse

from app.api import get_job_manager, get_runtime
from app.core.rate_limit import enforce_rate_limit
from app.core.security import read_and_validate_upload, validate_pdf_constraints
from app.models.schemas import JobStatusResponse
from app.models.tools import get_tool_definition

router = APIRouter()

WATERMARK_IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".webp"]


def _unique_target_path(directory: Path, filename: str) -> Path:
    candidate = directory / filename
    if not candidate.exists():
        return candidate
    stem = Path(filename).stem
    ext = Path(filename).suffix
    idx = 2
    while (directory / f"{stem}_{idx}{ext}").exists():
        idx += 1
    return directory / f"{stem}_{idx}{ext}"


@router.post(
    "/jobs/{tool_id}",
    response_model=JobStatusResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def create_job(
    tool_id: str,
    files: list[UploadFile] = File(...),
    options: str = Form(default="{}"),
) -> JobStatusResponse:
    """Validate uploaded files & options and enqueue a background processing job."""
    tool_def = get_tool_definition(tool_id)
    if tool_def is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Unknown tool ID: {tool_id}",
        )

    try:
        parsed_options: Any = json.loads(options) if options.strip() else {}
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid JSON in 'options' field: {exc}",
        ) from exc

    if not isinstance(parsed_options, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The 'options' field must be a JSON object.",
        )

    settings, storage, _, job_manager = get_runtime()

    max_allowed_files = min(tool_def.max_files, settings.max_files_per_job)
    if tool_id == "add-watermark":
        # Allow primary PDF + optional uploaded watermark image file
        max_allowed_files = 2

    if len(files) < tool_def.min_files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tool '{tool_id}' requires at least {tool_def.min_files} file(s).",
        )
    if len(files) > max_allowed_files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tool '{tool_id}' accepts at most {max_allowed_files} file(s).",
        )

    job_id, _, input_dir, output_dir = job_manager.create_job_workspace()
    saved_paths: list[Path] = []
    total_input_bytes = 0

    try:
        allowed_exts = list(tool_def.accepted_extensions)
        if tool_id == "add-watermark" and len(files) > 1:
            allowed_exts = list(set(allowed_exts + WATERMARK_IMAGE_EXTS))

        pdf_count = 0
        for upload in files:
            safe_name, data, ext = await read_and_validate_upload(
                upload,
                allowed_extensions=allowed_exts,
                settings=settings,
            )
            dest_path = _unique_target_path(input_dir, safe_name)
            dest_path.write_bytes(data)
            total_input_bytes += len(data)
            saved_paths.append(dest_path)

            if ext == ".pdf":
                pdf_count += 1
                validate_pdf_constraints(dest_path, max_pages=settings.max_pdf_pages)

        if tool_id == "add-watermark" and pdf_count != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="add-watermark requires exactly one PDF file (plus optional image watermark).",
            )

        merged_options = {**tool_def.default_options, **parsed_options}
        return job_manager.submit_job(
            job_id=job_id,
            tool_id=tool_id,
            input_paths=saved_paths,
            output_dir=output_dir,
            options=merged_options,
            input_bytes=total_input_bytes,
        )
    except Exception:
        storage.delete_job_dir(job_id)
        raise


@router.get("/jobs/{job_id}", response_model=JobStatusResponse)
async def get_job_status(job_id: str) -> JobStatusResponse:
    """Return current progress, status, outputs, and stats for a job."""
    job_manager = get_job_manager()
    job = job_manager.get_job(job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found or has expired.",
        )
    return job


@router.post("/jobs/{job_id}/cancel", response_model=JobStatusResponse)
async def cancel_job(job_id: str) -> JobStatusResponse:
    """Request cooperative cancellation of an active or queued job."""
    job_manager = get_job_manager()
    job = job_manager.cancel_job(job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found or has expired.",
        )
    return job


@router.get("/jobs/{job_id}/download")
async def download_job_output(
    job_id: str,
    file: Optional[str] = Query(default=None),
    zip: bool = Query(default=False),
) -> FileResponse:
    """Stream an individual output artifact or a ZIP archive for a completed job."""
    job_manager = get_job_manager()
    target_path, filename, media_type = job_manager.resolve_download_target(
        job_id,
        requested_file=file,
        as_zip=zip,
    )
    return FileResponse(
        path=str(target_path),
        filename=filename,
        media_type=media_type,
        headers={"Cache-Control": "no-store"},
    )
