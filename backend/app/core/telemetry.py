"""SQLite-backed telemetry and contact message persistence."""

from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import threading
from typing import Optional

from app.models.schemas import RecentErrorItem, ToolUsageStat


class TelemetryStore:
    """Thread-safe SQLite telemetry store for job metrics and contact messages."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(self._db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.executescript(
                """
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS job_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL,
                    tool_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    duration_ms INTEGER NOT NULL DEFAULT 0,
                    input_bytes INTEGER NOT NULL DEFAULT 0,
                    output_bytes INTEGER NOT NULL DEFAULT 0,
                    file_count INTEGER NOT NULL DEFAULT 0,
                    error_message TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_job_events_tool ON job_events(tool_id);
                CREATE INDEX IF NOT EXISTS idx_job_events_created ON job_events(created_at);

                CREATE TABLE IF NOT EXISTS contact_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL,
                    subject TEXT NOT NULL,
                    message TEXT NOT NULL,
                    ip_address TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )
            self._conn.commit()

    def record_job_event(
        self,
        *,
        job_id: str,
        tool_id: str,
        status: str,
        duration_ms: int,
        input_bytes: int,
        output_bytes: int,
        file_count: int,
        error_message: Optional[str] = None,
    ) -> None:
        """Persist a finished job telemetry event."""
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO job_events (
                    job_id, tool_id, status, duration_ms,
                    input_bytes, output_bytes, file_count, error_message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    job_id,
                    tool_id,
                    status,
                    max(0, int(duration_ms)),
                    max(0, int(input_bytes)),
                    max(0, int(output_bytes)),
                    max(0, int(file_count)),
                    error_message,
                    now_iso,
                ),
            )
            self._conn.commit()

    def record_contact_message(
        self,
        *,
        name: str,
        email: str,
        subject: str,
        message: str,
        ip_address: Optional[str] = None,
    ) -> int:
        """Store a contact form submission and return its row ID."""
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._lock:
            cursor = self._conn.execute(
                """
                INSERT INTO contact_messages (name, email, subject, message, ip_address, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (name, email, subject, message, ip_address or "", now_iso),
            )
            self._conn.commit()
            return int(cursor.lastrowid)

    def get_stats(self) -> dict:
        """Compute aggregate dashboard metrics, per-tool usage, and recent errors."""
        with self._lock:
            summary_row = self._conn.execute(
                """
                SELECT
                    COUNT(*) AS total_jobs,
                    COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_jobs,
                    COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_jobs,
                    COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_jobs,
                    COALESCE(AVG(CASE WHEN status IN ('completed', 'failed') THEN duration_ms END), 0) AS avg_duration_ms
                FROM job_events
                """
            ).fetchone()

            tool_rows = self._conn.execute(
                """
                SELECT
                    tool_id,
                    COUNT(*) AS total_runs,
                    COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed,
                    COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
                    COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
                    COALESCE(AVG(duration_ms), 0) AS avg_duration_ms
                FROM job_events
                GROUP BY tool_id
                ORDER BY total_runs DESC, tool_id ASC
                """
            ).fetchall()

            error_rows = self._conn.execute(
                """
                SELECT job_id, tool_id, error_message, created_at
                FROM job_events
                WHERE status = 'failed' AND error_message IS NOT NULL
                ORDER BY id DESC
                LIMIT 20
                """
            ).fetchall()

            contact_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM contact_messages"
            ).fetchone()

        total_jobs = int(summary_row["total_jobs"] or 0)
        completed_jobs = int(summary_row["completed_jobs"] or 0)
        failed_jobs = int(summary_row["failed_jobs"] or 0)
        cancelled_jobs = int(summary_row["cancelled_jobs"] or 0)
        avg_duration_ms = round(float(summary_row["avg_duration_ms"] or 0.0), 2)
        success_rate = (
            round((completed_jobs / total_jobs) * 100.0, 2) if total_jobs > 0 else 100.0
        )

        tool_usage = [
            ToolUsageStat(
                tool_id=row["tool_id"],
                total_runs=int(row["total_runs"]),
                completed=int(row["completed"]),
                failed=int(row["failed"]),
                cancelled=int(row["cancelled"]),
                avg_duration_ms=round(float(row["avg_duration_ms"] or 0.0), 2),
            )
            for row in tool_rows
        ]

        recent_errors = [
            RecentErrorItem(
                job_id=row["job_id"],
                tool_id=row["tool_id"],
                error_message=row["error_message"],
                created_at=row["created_at"],
            )
            for row in error_rows
        ]

        return {
            "total_jobs": total_jobs,
            "completed_jobs": completed_jobs,
            "failed_jobs": failed_jobs,
            "cancelled_jobs": cancelled_jobs,
            "success_rate": success_rate,
            "avg_duration_ms": avg_duration_ms,
            "contact_messages_count": int(contact_row["cnt"] or 0),
            "tool_usage": tool_usage,
            "recent_errors": recent_errors,
        }

    def close(self) -> None:
        with self._lock:
            self._conn.close()
