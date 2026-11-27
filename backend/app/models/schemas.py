"""Pydantic models, engine service contracts, and API response schemas."""

from datetime import datetime
from enum import Enum
from typing import Any, Callable, Optional, Protocol

from pydantic import BaseModel, EmailStr, Field, field_validator


class JobCancelledError(Exception):
    """Raised by processing engines when a job cancellation flag is triggered."""


class ProgressCallback(Protocol):
    """Callback invoked by processing engines to report progress (0-100)."""

    def __call__(
        self,
        progress: int,
        message: str = "",
        message_ar: Optional[str] = None,
    ) -> None: ...


CancelCheck = Callable[[], bool]


class OutputArtifact(BaseModel):
    """Single output file produced by a processing engine."""

    filename: str
    path: str
    mime_type: str = "application/octet-stream"
    size_bytes: int = 0
    page_count: Optional[int] = None


class ToolResult(BaseModel):
    """Result contract returned by `app.services.dispatcher.execute_tool`."""

    artifacts: list[OutputArtifact] = Field(default_factory=list)
    message: str = "Processing completed successfully."
    message_ar: str = "تمت المعالجة بنجاح."
    stats: dict[str, Any] = Field(default_factory=dict)
    text_preview: Optional[str] = None
    diff_summary: Optional[dict[str, Any]] = None
    warnings: list[str] = Field(default_factory=list)


class ToolCategory(str, Enum):
    TO_PDF = "to-pdf"
    FROM_PDF = "from-pdf"
    PDF_EDIT = "pdf-edit"
    IMAGE_TOOLS = "image-tools"


class ToolDefinition(BaseModel):
    """Metadata describing a backend tool and its upload/UI constraints."""

    id: str
    category: ToolCategory
    also_in_categories: list[ToolCategory] = Field(default_factory=list)
    name_en: str
    name_ar: str
    description_en: str
    description_ar: str
    accepted_extensions: list[str]
    min_files: int = 1
    max_files: int = 20
    allow_multiple: bool = True
    popular: bool = False
    default_options: dict[str, Any] = Field(default_factory=dict)
    requires_optional_capability: Optional[str] = None


class ToolListResponse(BaseModel):
    total: int
    tools: list[ToolDefinition]


class JobStatus(str, Enum):
    QUEUED = "queued"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class JobOutputItem(BaseModel):
    filename: str
    size_bytes: int
    mime_type: str
    download_url: str
    page_count: Optional[int] = None


class JobStatusResponse(BaseModel):
    job_id: str
    tool_id: str
    status: JobStatus
    progress: int = Field(ge=0, le=100)
    message: str
    message_ar: str
    outputs: list[JobOutputItem] = Field(default_factory=list)
    zip_url: Optional[str] = None
    zip_filename: Optional[str] = None
    stats: dict[str, Any] = Field(default_factory=dict)
    text_preview: Optional[str] = None
    diff_summary: Optional[dict[str, Any]] = None
    warnings: list[str] = Field(default_factory=list)
    error: Optional[str] = None
    error_ar: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None
    expires_at: datetime


class PdfPageInfo(BaseModel):
    page_number: int
    width: float
    height: float
    rotation: int = 0
    thumbnail_data_url: Optional[str] = None


class PdfInspectResponse(BaseModel):
    filename: str
    size_bytes: int
    page_count: int
    encrypted: bool
    needs_password: bool = False
    metadata: dict[str, Any] = Field(default_factory=dict)
    pages: list[PdfPageInfo] = Field(default_factory=list)
    thumbnails_rendered: int = 0


class ImageInspectResponse(BaseModel):
    filename: str
    size_bytes: int
    width: int
    height: int
    format: str
    mode: str
    has_alpha: bool
    preview_data_url: str


class CapabilityItem(BaseModel):
    available: bool
    path: Optional[str] = None
    version: Optional[str] = None
    note: Optional[str] = None


class CapabilitiesResponse(BaseModel):
    platform: str
    python_version: str
    libreoffice: CapabilityItem
    tesseract: CapabilityItem
    rapidocr: CapabilityItem
    edge_headless: CapabilityItem
    rembg: CapabilityItem
    arabic_fonts: list[str] = Field(default_factory=list)
    tools_status: dict[str, str] = Field(default_factory=dict)


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "PDF Master API"
    version: str = "1.0.0"
    uptime_seconds: float


class ToolUsageStat(BaseModel):
    tool_id: str
    total_runs: int
    completed: int
    failed: int
    cancelled: int
    avg_duration_ms: float


class RecentErrorItem(BaseModel):
    job_id: str
    tool_id: str
    error_message: str
    created_at: str


class AdminStatsResponse(BaseModel):
    total_jobs: int
    completed_jobs: int
    failed_jobs: int
    cancelled_jobs: int
    success_rate: float
    avg_duration_ms: float
    active_jobs_in_memory: int
    temp_dirs_count: int
    temp_storage_bytes: int
    contact_messages_count: int
    tool_usage: list[ToolUsageStat] = Field(default_factory=list)
    recent_errors: list[RecentErrorItem] = Field(default_factory=list)


class AdminCleanupResponse(BaseModel):
    deleted_jobs: int
    freed_bytes: int
    remaining_dirs: int
    message: str


class ContactRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    subject: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=5, max_length=4000)

    @field_validator("email")
    @classmethod
    def validate_email_basic(cls, value: str) -> str:
        cleaned = value.strip()
        if "@" not in cleaned or "." not in cleaned.split("@", 1)[-1]:
            raise ValueError("Invalid email address format.")
        return cleaned

    @field_validator("name", "subject", "message")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned


class ContactResponse(BaseModel):
    status: str = "received"
    id: int
    message: str
    message_ar: str
