"""API router aggregation and shared runtime container."""

from __future__ import annotations

import threading
import time

from fastapi import APIRouter

from app.core.config import Settings, get_settings
from app.core.jobs import JobManager
from app.core.storage import StorageManager
from app.core.telemetry import TelemetryStore

_START_TIME = time.monotonic()
_RUNTIME_LOCK = threading.Lock()
_STORAGE: StorageManager | None = None
_TELEMETRY: TelemetryStore | None = None
_JOB_MANAGER: JobManager | None = None


def get_uptime_seconds() -> float:
    return round(time.monotonic() - _START_TIME, 2)


def get_runtime() -> tuple[Settings, StorageManager, TelemetryStore, JobManager]:
    """Lazily initialize and return shared backend runtime components."""
    global _STORAGE, _TELEMETRY, _JOB_MANAGER
    settings = get_settings()
    with _RUNTIME_LOCK:
        if _STORAGE is None:
            _STORAGE = StorageManager(settings)
        if _TELEMETRY is None:
            _TELEMETRY = TelemetryStore(settings.telemetry_db_path)
        if _JOB_MANAGER is None:
            _JOB_MANAGER = JobManager(settings, _STORAGE, _TELEMETRY)
        return settings, _STORAGE, _TELEMETRY, _JOB_MANAGER


def get_storage_manager() -> StorageManager:
    return get_runtime()[1]


def get_telemetry_store() -> TelemetryStore:
    return get_runtime()[2]


def get_job_manager() -> JobManager:
    return get_runtime()[3]


def build_api_router() -> APIRouter:
    from app.api import (
        routes_admin,
        routes_contact,
        routes_jobs,
        routes_pdf,
        routes_tools,
    )

    router = APIRouter()
    router.include_router(routes_tools.router, tags=["tools"])
    router.include_router(routes_pdf.router, tags=["inspect"])
    router.include_router(routes_jobs.router, tags=["jobs"])
    router.include_router(routes_admin.router, tags=["admin"])
    router.include_router(routes_contact.router, tags=["contact"])
    return router
