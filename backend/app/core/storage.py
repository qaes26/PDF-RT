"""Isolated per-job temporary storage and automatic TTL cleanup loop."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
import shutil
import time
from typing import Callable

from app.core.config import Settings

logger = logging.getLogger("pdf_master.storage")


class StorageManager:
    """Manages isolated per-job temp directories and TTL-based automatic deletion."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._root = settings.tmp_jobs_dir
        self._root.mkdir(parents=True, exist_ok=True)
        self._cleanup_task: asyncio.Task[None] | None = None
        self._on_purge_callback: Callable[[set[str]], None] | None = None

    @property
    def root_dir(self) -> Path:
        return self._root

    def set_purge_callback(self, callback: Callable[[set[str]], None]) -> None:
        self._on_purge_callback = callback

    def create_job_dirs(self, job_id: str) -> tuple[Path, Path, Path]:
        """Create isolated job_dir, input_dir, and output_dir for a job."""
        job_dir = self._root / job_id
        input_dir = job_dir / "input"
        output_dir = job_dir / "output"
        input_dir.mkdir(parents=True, exist_ok=True)
        output_dir.mkdir(parents=True, exist_ok=True)
        return job_dir, input_dir, output_dir

    def delete_job_dir(self, job_id: str) -> int:
        """Delete a single job directory immediately and return freed bytes."""
        job_dir = self._root / job_id
        if not job_dir.exists():
            return 0
        freed = self._dir_size(job_dir)
        shutil.rmtree(job_dir, ignore_errors=True)
        return freed

    def cleanup_expired(self, active_job_ids: set[str] | None = None) -> tuple[int, int]:
        """Delete job directories older than configured TTL. Returns (deleted_count, freed_bytes)."""
        active = active_job_ids or set()
        now_ts = time.time()
        ttl_seconds = self._settings.file_ttl_seconds
        deleted_count = 0
        freed_bytes = 0
        purged_ids: set[str] = set()

        if not self._root.exists():
            return 0, 0

        for entry in list(self._root.iterdir()):
            if not entry.is_dir():
                continue
            job_id = entry.name
            if job_id in active:
                continue
            try:
                mtime = entry.stat().st_mtime
            except OSError:
                continue
            if (now_ts - mtime) >= ttl_seconds:
                size = self._dir_size(entry)
                shutil.rmtree(entry, ignore_errors=True)
                if not entry.exists():
                    deleted_count += 1
                    freed_bytes += size
                    purged_ids.add(job_id)

        if purged_ids and self._on_purge_callback is not None:
            self._on_purge_callback(purged_ids)

        if deleted_count > 0:
            logger.info("Cleaned up %d expired temp job directories (%d bytes)", deleted_count, freed_bytes)
        return deleted_count, freed_bytes

    def cleanup_all(
        self,
        active_job_ids: set[str] | None = None,
        *,
        force: bool = False,
    ) -> tuple[int, int]:
        """Delete all idle/finished temp job directories immediately."""
        active = set() if force else (active_job_ids or set())
        deleted_count = 0
        freed_bytes = 0
        purged_ids: set[str] = set()

        if not self._root.exists():
            return 0, 0

        for entry in list(self._root.iterdir()):
            if not entry.is_dir():
                continue
            job_id = entry.name
            if job_id in active:
                continue
            size = self._dir_size(entry)
            shutil.rmtree(entry, ignore_errors=True)
            if not entry.exists():
                deleted_count += 1
                freed_bytes += size
                purged_ids.add(job_id)

        if purged_ids and self._on_purge_callback is not None:
            self._on_purge_callback(purged_ids)

        return deleted_count, freed_bytes

    def get_storage_stats(self) -> tuple[int, int]:
        """Return (temp_dirs_count, total_temp_bytes)."""
        if not self._root.exists():
            return 0, 0
        dirs_count = 0
        total_bytes = 0
        for entry in self._root.iterdir():
            if entry.is_dir():
                dirs_count += 1
                total_bytes += self._dir_size(entry)
        return dirs_count, total_bytes

    def compute_expiry(self, created_at: datetime | None = None) -> datetime:
        base = created_at or datetime.now(timezone.utc)
        return base + timedelta(minutes=self._settings.file_ttl_minutes)

    def start_cleanup_loop(self, active_ids_provider: Callable[[], set[str]]) -> None:
        """Start periodic background TTL cleanup loop."""
        if self._cleanup_task is not None and not self._cleanup_task.done():
            return

        async def _loop() -> None:
            interval = self._settings.cleanup_interval_seconds
            while True:
                try:
                    await asyncio.sleep(interval)
                    self.cleanup_expired(active_ids_provider())
                except asyncio.CancelledError:
                    break
                except Exception:
                    logger.exception("Error during scheduled temp storage cleanup")

        self._cleanup_task = asyncio.create_task(_loop(), name="tmp_jobs_ttl_cleanup")

    async def stop_cleanup_loop(self) -> None:
        """Stop periodic background TTL cleanup loop gracefully."""
        if self._cleanup_task is None:
            return
        self._cleanup_task.cancel()
        try:
            await self._cleanup_task
        except asyncio.CancelledError:
            pass
        self._cleanup_task = None

    @staticmethod
    def _dir_size(path: Path) -> int:
        total = 0
        for item in path.rglob("*"):
            if item.is_file():
                try:
                    total += item.stat().st_size
                except OSError:
                    pass
        return total
