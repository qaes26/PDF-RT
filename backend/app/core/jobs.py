"""Background job manager with progress tracking, cancellation, and ZIP bundling."""

from __future__ import annotations

from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
import logging
import mimetypes
from pathlib import Path
import threading
import time
from typing import Any, Optional
from urllib.parse import quote
import uuid
import zipfile

from fastapi import HTTPException, status

from app.core.config import Settings
from app.core.storage import StorageManager
from app.core.telemetry import TelemetryStore
from app.models.schemas import (
    JobCancelledError,
    JobOutputItem,
    JobStatus,
    JobStatusResponse,
    OutputArtifact,
    ToolResult,
)

logger = logging.getLogger("pdf_master.jobs")


@dataclass
class JobRecord:
    job_id: str
    tool_id: str
    input_paths: list[Path]
    output_dir: Path
    options: dict[str, Any]
    input_bytes: int
    created_at: datetime
    expires_at: datetime
    status: JobStatus = JobStatus.QUEUED
    progress: int = 0
    message: str = "Queued for processing..."
    message_ar: str = "في قائمة الانتظار للمعالجة..."
    outputs: list[OutputArtifact] = field(default_factory=list)
    zip_path: Optional[Path] = None
    stats: dict[str, Any] = field(default_factory=dict)
    text_preview: Optional[str] = None
    diff_summary: Optional[dict[str, Any]] = None
    warnings: list[str] = field(default_factory=list)
    error: Optional[str] = None
    error_ar: Optional[str] = None
    completed_at: Optional[datetime] = None
    cancel_event: threading.Event = field(default_factory=threading.Event)
    future: Optional[Future[Any]] = None


class JobManager:
    """Manages async ThreadPoolExecutor jobs, progress, cancellation, and ZIP downloads."""

    def __init__(
        self,
        settings: Settings,
        storage: StorageManager,
        telemetry: TelemetryStore,
    ) -> None:
        self._settings = settings
        self._storage = storage
        self._telemetry = telemetry
        self._executor = ThreadPoolExecutor(
            max_workers=settings.max_workers,
            thread_name_prefix="pdf-master-worker",
        )
        self._jobs: dict[str, JobRecord] = {}
        self._lock = threading.Lock()
        self._storage.set_purge_callback(self.purge_jobs)

    def active_job_ids(self) -> set[str]:
        """Return IDs of jobs currently queued or processing."""
        with self._lock:
            return {
                job_id
                for job_id, rec in self._jobs.items()
                if rec.status in {JobStatus.QUEUED, JobStatus.PROCESSING}
            }

    def in_memory_count(self) -> int:
        with self._lock:
            return len(self._jobs)

    def purge_jobs(self, job_ids: set[str]) -> None:
        """Remove purged job metadata from memory after temp cleanup."""
        with self._lock:
            for job_id in job_ids:
                self._jobs.pop(job_id, None)

    def create_job_workspace(self) -> tuple[str, Path, Path, Path]:
        """Allocate a unique job ID and isolated input/output directories."""
        job_id = uuid.uuid4().hex
        job_dir, input_dir, output_dir = self._storage.create_job_dirs(job_id)
        return job_id, job_dir, input_dir, output_dir

    def submit_job(
        self,
        *,
        job_id: str,
        tool_id: str,
        input_paths: list[Path],
        output_dir: Path,
        options: dict[str, Any],
        input_bytes: int,
    ) -> JobStatusResponse:
        """Register and enqueue a background processing job."""
        now = datetime.now(timezone.utc)
        expires_at = self._storage.compute_expiry(now)
        record = JobRecord(
            job_id=job_id,
            tool_id=tool_id,
            input_paths=input_paths,
            output_dir=output_dir,
            options=options,
            input_bytes=input_bytes,
            created_at=now,
            expires_at=expires_at,
        )
        with self._lock:
            self._jobs[job_id] = record

        future = self._executor.submit(self._run_job, job_id)
        with self._lock:
            record.future = future
            snapshot = self._to_response_locked(record)
        return snapshot

    def get_job(self, job_id: str) -> Optional[JobStatusResponse]:
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                return None
            return self._to_response_locked(record)

    def cancel_job(self, job_id: str) -> Optional[JobStatusResponse]:
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                return None

            if record.status in {JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED}:
                return self._to_response_locked(record)

            record.cancel_event.set()
            if record.status == JobStatus.QUEUED and record.future and record.future.cancel():
                record.status = JobStatus.CANCELLED
                record.progress = 0
                record.message = "Job cancelled before execution."
                record.message_ar = "تم إلغاء المهمة قبل البدء."
                record.completed_at = datetime.now(timezone.utc)
                self._telemetry.record_job_event(
                    job_id=record.job_id,
                    tool_id=record.tool_id,
                    status=JobStatus.CANCELLED.value,
                    duration_ms=0,
                    input_bytes=record.input_bytes,
                    output_bytes=0,
                    file_count=len(record.input_paths),
                )
            else:
                record.message = "Cancellation requested..."
                record.message_ar = "جارٍ إلغاء العملية..."

            return self._to_response_locked(record)

    def resolve_download_target(
        self,
        job_id: str,
        *,
        requested_file: str | None = None,
        as_zip: bool = False,
    ) -> tuple[Path, str, str]:
        """Resolve a downloadable file path, filename, and MIME type for a completed job."""
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Job not found or has expired.",
                )
            if record.status != JobStatus.COMPLETED:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Job is not ready for download (current status: {record.status.value}).",
                )
            artifacts = list(record.outputs)
            zip_path = record.zip_path
            output_dir = record.output_dir
            tool_id = record.tool_id

        if not artifacts:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No output artifacts exist for this job.",
            )

        if as_zip or (requested_file and zip_path and Path(requested_file).name == zip_path.name):
            target_zip = self._ensure_zip_archive(job_id, tool_id, output_dir, artifacts, zip_path)
            return target_zip, target_zip.name, "application/zip"

        if requested_file:
            safe_target_name = Path(requested_file).name
            for artifact in artifacts:
                if artifact.filename == safe_target_name:
                    target_path = Path(artifact.path)
                    if target_path.exists() and target_path.is_file():
                        return target_path, artifact.filename, artifact.mime_type
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Output file '{safe_target_name}' not found.",
            )

        if len(artifacts) == 1:
            only = artifacts[0]
            target_path = Path(only.path)
            if not target_path.exists():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Output file is no longer available.",
                )
            return target_path, only.filename, only.mime_type

        target_zip = self._ensure_zip_archive(job_id, tool_id, output_dir, artifacts, zip_path)
        return target_zip, target_zip.name, "application/zip"

    def shutdown(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)

    def _run_job(self, job_id: str) -> None:
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                return
            if record.cancel_event.is_set():
                record.status = JobStatus.CANCELLED
                record.message = "Job cancelled."
                record.message_ar = "تم إلغاء المهمة."
                record.completed_at = datetime.now(timezone.utc)
                return
            record.status = JobStatus.PROCESSING
            record.progress = 5
            record.message = "Starting processing..."
            record.message_ar = "بدء معالجة الملفات..."
            tool_id = record.tool_id
            input_paths = list(record.input_paths)
            output_dir = record.output_dir
            options = dict(record.options)
            input_bytes = record.input_bytes
            cancel_event = record.cancel_event

        start_ts = time.perf_counter()

        def progress_cb(
            progress: int,
            message: str = "",
            message_ar: Optional[str] = None,
        ) -> None:
            clamped = max(0, min(99, int(progress)))
            with self._lock:
                rec = self._jobs.get(job_id)
                if rec and rec.status == JobStatus.PROCESSING:
                    rec.progress = clamped
                    if message:
                        rec.message = message
                    if message_ar:
                        rec.message_ar = message_ar
                    elif message:
                        rec.message_ar = message

        def cancel_check() -> bool:
            return cancel_event.is_set()

        try:
            try:
                from app.services.dispatcher import execute_tool
            except ImportError as exc:
                raise RuntimeError(
                    "Processing engine dispatcher (app.services.dispatcher) is not available."
                ) from exc

            result: ToolResult = execute_tool(
                tool_id=tool_id,
                input_paths=input_paths,
                output_dir=output_dir,
                options=options,
                progress_cb=progress_cb,
                cancel_check=cancel_check,
            )

            if cancel_event.is_set():
                raise JobCancelledError("Job cancelled during execution.")

            normalized_artifacts = self._normalize_artifacts(result.artifacts, output_dir)
            if not normalized_artifacts:
                raise RuntimeError("Processing finished without producing any output files.")

            always_zip = bool(options.get("always_zip", False))
            zip_path: Optional[Path] = None
            if len(normalized_artifacts) > 1 or always_zip:
                zip_path = self._build_zip(job_id, tool_id, output_dir, normalized_artifacts)

            output_bytes = sum(item.size_bytes for item in normalized_artifacts)
            duration_ms = int((time.perf_counter() - start_ts) * 1000)

            stats = dict(result.stats or {})
            stats.setdefault("input_bytes", input_bytes)
            stats.setdefault("output_bytes", output_bytes)
            stats.setdefault("duration_ms", duration_ms)

            with self._lock:
                rec = self._jobs.get(job_id)
                if rec:
                    rec.status = JobStatus.COMPLETED
                    rec.progress = 100
                    rec.message = result.message or "Processing completed successfully."
                    rec.message_ar = result.message_ar or "تمت المعالجة بنجاح."
                    rec.outputs = normalized_artifacts
                    rec.zip_path = zip_path
                    rec.stats = stats
                    rec.text_preview = result.text_preview
                    rec.diff_summary = result.diff_summary
                    rec.warnings = list(result.warnings or [])
                    rec.completed_at = datetime.now(timezone.utc)

            self._telemetry.record_job_event(
                job_id=job_id,
                tool_id=tool_id,
                status=JobStatus.COMPLETED.value,
                duration_ms=duration_ms,
                input_bytes=input_bytes,
                output_bytes=output_bytes,
                file_count=len(input_paths),
            )

        except JobCancelledError:
            duration_ms = int((time.perf_counter() - start_ts) * 1000)
            with self._lock:
                rec = self._jobs.get(job_id)
                if rec:
                    rec.status = JobStatus.CANCELLED
                    rec.message = "Job cancelled by user."
                    rec.message_ar = "تم إلغاء العملية بواسطة المستخدم."
                    rec.completed_at = datetime.now(timezone.utc)

            self._telemetry.record_job_event(
                job_id=job_id,
                tool_id=tool_id,
                status=JobStatus.CANCELLED.value,
                duration_ms=duration_ms,
                input_bytes=input_bytes,
                output_bytes=0,
                file_count=len(input_paths),
            )

        except Exception as exc:
            duration_ms = int((time.perf_counter() - start_ts) * 1000)
            error_text = str(exc) or exc.__class__.__name__
            logger.exception("Job %s (%s) failed: %s", job_id, tool_id, error_text)
            with self._lock:
                rec = self._jobs.get(job_id)
                if rec:
                    rec.status = JobStatus.FAILED
                    rec.error = error_text
                    rec.error_ar = f"فشلت المعالجة: {error_text}"
                    rec.message = f"Failed: {error_text}"
                    rec.message_ar = f"فشلت المعالجة: {error_text}"
                    rec.completed_at = datetime.now(timezone.utc)

            self._telemetry.record_job_event(
                job_id=job_id,
                tool_id=tool_id,
                status=JobStatus.FAILED.value,
                duration_ms=duration_ms,
                input_bytes=input_bytes,
                output_bytes=0,
                file_count=len(input_paths),
                error_message=error_text[:500],
            )

    @staticmethod
    def _normalize_artifacts(
        artifacts: list[OutputArtifact],
        output_dir: Path,
    ) -> list[OutputArtifact]:
        normalized: list[OutputArtifact] = []
        for art in artifacts:
            path_obj = Path(art.path)
            if not path_obj.is_absolute():
                path_obj = (output_dir / path_obj).resolve()
            if not path_obj.exists() or not path_obj.is_file():
                continue
            size = path_obj.stat().st_size
            mime = art.mime_type
            if not mime or mime == "application/octet-stream":
                guessed, _ = mimetypes.guess_type(path_obj.name)
                if guessed:
                    mime = guessed
            normalized.append(
                OutputArtifact(
                    filename=art.filename or path_obj.name,
                    path=str(path_obj),
                    mime_type=mime or "application/octet-stream",
                    size_bytes=size,
                    page_count=art.page_count,
                )
            )
        return normalized

    @staticmethod
    def _build_zip(
        job_id: str,
        tool_id: str,
        output_dir: Path,
        artifacts: list[OutputArtifact],
    ) -> Path:
        zip_name = f"{tool_id}_{job_id[:8]}.zip"
        zip_path = output_dir / zip_name
        used_names: set[str] = set()
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for artifact in artifacts:
                arcname = Path(artifact.filename).name
                if arcname in used_names:
                    stem = Path(arcname).stem
                    ext = Path(arcname).suffix
                    idx = 2
                    while f"{stem}_{idx}{ext}" in used_names:
                        idx += 1
                    arcname = f"{stem}_{idx}{ext}"
                used_names.add(arcname)
                zf.write(artifact.path, arcname=arcname)
        return zip_path

    def _ensure_zip_archive(
        self,
        job_id: str,
        tool_id: str,
        output_dir: Path,
        artifacts: list[OutputArtifact],
        existing_zip: Optional[Path],
    ) -> Path:
        if existing_zip and existing_zip.exists() and existing_zip.is_file():
            return existing_zip
        built = self._build_zip(job_id, tool_id, output_dir, artifacts)
        with self._lock:
            rec = self._jobs.get(job_id)
            if rec:
                rec.zip_path = built
        return built

    @staticmethod
    def _to_response_locked(record: JobRecord) -> JobStatusResponse:
        outputs = [
            JobOutputItem(
                filename=art.filename,
                size_bytes=art.size_bytes,
                mime_type=art.mime_type,
                download_url=f"/api/jobs/{record.job_id}/download?file={quote(art.filename)}",
                page_count=art.page_count,
            )
            for art in record.outputs
        ]
        zip_url: Optional[str] = None
        zip_filename: Optional[str] = None
        if record.status == JobStatus.COMPLETED and record.outputs:
            if record.zip_path and record.zip_path.exists():
                zip_filename = record.zip_path.name
                zip_url = f"/api/jobs/{record.job_id}/download?zip=true"
            elif len(record.outputs) > 1:
                zip_filename = f"{record.tool_id}_{record.job_id[:8]}.zip"
                zip_url = f"/api/jobs/{record.job_id}/download?zip=true"

        return JobStatusResponse(
            job_id=record.job_id,
            tool_id=record.tool_id,
            status=record.status,
            progress=record.progress,
            message=record.message,
            message_ar=record.message_ar,
            outputs=outputs,
            zip_url=zip_url,
            zip_filename=zip_filename,
            stats=record.stats,
            text_preview=record.text_preview,
            diff_summary=record.diff_summary,
            warnings=record.warnings,
            error=record.error,
            error_ar=record.error_ar,
            created_at=record.created_at,
            completed_at=record.completed_at,
            expires_at=record.expires_at,
        )
