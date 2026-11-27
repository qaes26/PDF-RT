"""Admin dashboard telemetry and immediate temp storage cleanup endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.api import get_runtime
from app.core.rate_limit import enforce_rate_limit
from app.models.schemas import AdminCleanupResponse, AdminStatsResponse

router = APIRouter()


@router.get("/admin/stats", response_model=AdminStatsResponse)
async def get_admin_stats() -> AdminStatsResponse:
    """Return usage analytics, failure logs, and temporary storage metrics."""
    _, storage, telemetry, job_manager = get_runtime()
    stats = telemetry.get_stats()
    temp_dirs_count, temp_storage_bytes = storage.get_storage_stats()

    return AdminStatsResponse(
        total_jobs=stats["total_jobs"],
        completed_jobs=stats["completed_jobs"],
        failed_jobs=stats["failed_jobs"],
        cancelled_jobs=stats["cancelled_jobs"],
        success_rate=stats["success_rate"],
        avg_duration_ms=stats["avg_duration_ms"],
        active_jobs_in_memory=job_manager.in_memory_count(),
        temp_dirs_count=temp_dirs_count,
        temp_storage_bytes=temp_storage_bytes,
        contact_messages_count=stats["contact_messages_count"],
        tool_usage=stats["tool_usage"],
        recent_errors=stats["recent_errors"],
    )


@router.post(
    "/admin/cleanup",
    response_model=AdminCleanupResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def trigger_admin_cleanup(
    expired_only: bool = Query(default=False),
    force: bool = Query(default=False),
) -> AdminCleanupResponse:
    """Immediately delete idle/finished or expired temporary job directories."""
    _, storage, _, job_manager = get_runtime()
    active_ids = job_manager.active_job_ids()

    if expired_only:
        deleted, freed = storage.cleanup_expired(active_ids)
    else:
        deleted, freed = storage.cleanup_all(active_ids, force=force)

    remaining_dirs, _ = storage.get_storage_stats()
    return AdminCleanupResponse(
        deleted_jobs=deleted,
        freed_bytes=freed,
        remaining_dirs=remaining_dirs,
        message=f"Deleted {deleted} temporary job directory(s), freed {freed} bytes.",
    )
