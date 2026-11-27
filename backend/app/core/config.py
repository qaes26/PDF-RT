"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Typed configuration settings for PDF Master backend."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR.parent / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "PDF Master API"
    app_version: str = "1.0.0"
    app_env: str = "production"
    debug: bool = False

    max_file_size_mb: int = Field(default=100, ge=1, le=2048)
    file_ttl_minutes: int = Field(default=15, ge=1, le=1440)
    cleanup_interval_seconds: int = Field(default=60, ge=10, le=3600)
    max_files_per_job: int = Field(default=50, ge=1, le=200)
    max_pdf_pages: int = Field(default=500, ge=1, le=5000)
    max_workers: int = Field(default=4, ge=1, le=16)
    rate_limit_per_minute: int = Field(default=120, ge=5, le=5000)

    cors_origins: Any = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    )

    tmp_jobs_dir: Path = Field(default=BACKEND_DIR / "tmp_jobs")
    telemetry_db_path: Path = Field(default=BACKEND_DIR / "data" / "telemetry.db")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return ["http://localhost:3000", "http://127.0.0.1:3000"]
            if stripped.startswith("["):
                import json

                parsed = json.loads(stripped)
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if str(item).strip()]
            return [item.strip() for item in stripped.split(",") if item.strip()]
        if isinstance(value, (list, tuple)):
            return [str(item).strip() for item in value if str(item).strip()]
        return ["http://localhost:3000", "http://127.0.0.1:3000"]

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    @property
    def file_ttl_seconds(self) -> int:
        return self.file_ttl_minutes * 60


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    settings = Settings()
    settings.tmp_jobs_dir.mkdir(parents=True, exist_ok=True)
    settings.telemetry_db_path.parent.mkdir(parents=True, exist_ok=True)
    return settings
