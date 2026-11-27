"""Security validation: extension allowlists, magic bytes, filename sanitization, and limits."""

from __future__ import annotations

import io
from pathlib import Path
import re
import zipfile

import pymupdf as fitz
from fastapi import HTTPException, UploadFile, status

from app.core.config import Settings

DANGEROUS_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".exe",
        ".dll",
        ".bat",
        ".cmd",
        ".ps1",
        ".psm1",
        ".sh",
        ".bash",
        ".msi",
        ".msp",
        ".vbs",
        ".vbe",
        ".js",
        ".jse",
        ".jar",
        ".com",
        ".scr",
        ".pif",
        ".cpl",
        ".hta",
        ".reg",
        ".elf",
        ".so",
        ".dylib",
        ".app",
        ".deb",
        ".rpm",
        ".apk",
        ".sys",
        ".drv",
        ".wsf",
        ".wsh",
    }
)

EXECUTABLE_SIGNATURES: tuple[bytes, ...] = (
    b"MZ",
    b"\x7fELF",
    b"\xfe\xed\xfa\xce",
    b"\xfe\xed\xfa\xcf",
    b"\xce\xfa\xed\xfe",
    b"\xcf\xfa\xed\xfe",
    b"\xca\xfe\xba\xbe",
)

BINARY_SIGNATURES: tuple[bytes, ...] = (
    b"%PDF-",
    b"PK\x03\x04",
    b"PK\x05\x06",
    b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",
    b"\x89PNG\r\n\x1a\n",
    b"\xff\xd8\xff",
    b"GIF87a",
    b"GIF89a",
    b"BM",
    b"II*\x00",
    b"MM\x00*",
)

OOXML_REQUIRED_PREFIXES: dict[str, str] = {
    ".docx": "word/",
    ".xlsx": "xl/",
    ".pptx": "ppt/",
}

_UNSAFE_FILENAME_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')
_MULTISPACE_RE = re.compile(r"\s+")


def sanitize_filename(filename: str | None, fallback_ext: str = "") -> str:
    """Sanitize an uploaded filename to prevent path traversal and invalid OS chars."""
    raw = (filename or "").replace("\\", "/").split("/")[-1].strip()
    raw = _UNSAFE_FILENAME_RE.sub("_", raw)
    raw = raw.replace("..", "_")
    raw = _MULTISPACE_RE.sub(" ", raw).strip(" .")

    if not raw:
        return f"upload{fallback_ext}"

    path_obj = Path(raw)
    ext = path_obj.suffix.lower()
    stem = path_obj.stem.strip(" .") or "file"
    if len(stem) > 120:
        stem = stem[:120].rstrip(" .")
    if not ext and fallback_ext:
        ext = fallback_ext
    return f"{stem}{ext}"


def has_executable_signature(data: bytes) -> bool:
    """Detect common native executable headers."""
    return any(data.startswith(sig) for sig in EXECUTABLE_SIGNATURES)


def _is_valid_text_payload(data: bytes) -> bool:
    """Verify text/HTML payload is genuinely text and not disguised binary/executable."""
    if not data:
        return True
    if has_executable_signature(data):
        return False
    if any(data.startswith(sig) for sig in BINARY_SIGNATURES):
        return False
    if data[:4] == b"RIFF" and len(data) >= 12 and data[8:12] == b"WEBP":
        return False

    has_utf16_bom = data.startswith(b"\xff\xfe") or data.startswith(b"\xfe\xff")
    if not has_utf16_bom and b"\x00" in data[:16384]:
        return False

    sample = data[:65536]
    for encoding in ("utf-8-sig", "utf-8", "utf-16", "cp1256", "cp1252"):
        try:
            decoded = sample.decode(encoding)
        except UnicodeDecodeError:
            continue
        control_chars = sum(
            1
            for ch in decoded
            if ord(ch) < 32 and ch not in ("\n", "\r", "\t", "\f", "\v")
        )
        if decoded and (control_chars / len(decoded)) > 0.05:
            return False
        return True

    return False


def validate_magic_bytes(data: bytes, ext: str) -> tuple[bool, str]:
    """Validate file content against expected magic bytes for the declared extension."""
    ext = ext.lower()
    if not data:
        return False, "Uploaded file is empty."

    if has_executable_signature(data):
        return False, "Executable files are strictly prohibited."

    if ext == ".pdf":
        if b"%PDF-" not in data[:1024]:
            return False, "File content does not match PDF signature (%PDF-)."
        return True, ""

    if ext in OOXML_REQUIRED_PREFIXES:
        if not (data.startswith(b"PK\x03\x04") or data.startswith(b"PK\x05\x06")):
            return False, f"File content is not a valid {ext.upper()} ZIP container."
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = zf.namelist()
        except zipfile.BadZipFile:
            return False, f"Corrupted or invalid {ext.upper()} archive."
        required_prefix = OOXML_REQUIRED_PREFIXES[ext]
        if not any(name.startswith(required_prefix) for name in names):
            return False, f"Archive does not contain expected {ext.upper()} structure."
        return True, ""

    if ext in {".doc", ".xls", ".ppt"}:
        if not data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
            return False, f"File content does not match legacy Office ({ext.upper()}) signature."
        return True, ""

    if ext in {".jpg", ".jpeg"}:
        if not data.startswith(b"\xff\xd8\xff"):
            return False, "File content does not match JPEG signature."
        return True, ""

    if ext == ".png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            return False, "File content does not match PNG signature."
        return True, ""

    if ext == ".webp":
        if not (len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
            return False, "File content does not match WEBP signature."
        return True, ""

    if ext == ".bmp":
        if not data.startswith(b"BM"):
            return False, "File content does not match BMP signature."
        return True, ""

    if ext in {".tiff", ".tif"}:
        if not (data.startswith(b"II*\x00") or data.startswith(b"MM\x00*")):
            return False, "File content does not match TIFF signature."
        return True, ""

    if ext in {".html", ".htm", ".txt"}:
        if not _is_valid_text_payload(data):
            return False, f"File content is not valid {ext.upper()} text."
        return True, ""

    return False, f"Unsupported file extension: {ext}"


async def read_and_validate_upload(
    upload: UploadFile,
    *,
    allowed_extensions: list[str] | set[str],
    settings: Settings,
) -> tuple[str, bytes, str]:
    """Read an uploaded file within size limits and validate extension & magic bytes."""
    raw_name = upload.filename or "file"
    ext = Path(raw_name.replace("\\", "/")).suffix.lower()

    if ext in DANGEROUS_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Dangerous file type rejected: {ext}",
        )

    normalized_allowed = {e.lower() for e in allowed_extensions}
    if not ext or ext not in normalized_allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Unsupported file extension '{ext or '(none)'}'. "
                f"Allowed: {', '.join(sorted(normalized_allowed))}"
            ),
        )

    max_bytes = settings.max_file_size_bytes
    chunks: list[bytes] = []
    total_size = 0
    chunk_size = 1024 * 1024

    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File '{raw_name}' exceeds maximum size of {settings.max_file_size_mb} MB.",
            )
        chunks.append(chunk)

    data = b"".join(chunks)
    valid, reason = validate_magic_bytes(data, ext)
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file '{raw_name}': {reason}",
        )

    safe_name = sanitize_filename(raw_name, fallback_ext=ext)
    return safe_name, data, ext


def validate_pdf_constraints(pdf_path: Path, *, max_pages: int) -> int:
    """Ensure PDF is parseable and within max page count limit. Returns page count."""
    try:
        with fitz.open(str(pdf_path)) as doc:
            page_count = doc.page_count
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Corrupted or unreadable PDF '{pdf_path.name}': {exc}",
        ) from exc

    if page_count > max_pages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"PDF '{pdf_path.name}' has {page_count} pages, exceeding limit of {max_pages}.",
        )
    return page_count
