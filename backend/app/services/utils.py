"""Shared utility helpers for PDF, Office, HTML, OCR, and image processing engines."""

from __future__ import annotations

import base64
from functools import lru_cache
import io
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from typing import Any, Optional
import uuid

import arabic_reshaper
from bidi.algorithm import get_display
import fitz
from PIL import Image, ImageOps
from reportlab.lib.pagesizes import A4, LETTER
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

from app.models.schemas import CancelCheck, JobCancelledError, ProgressCallback

_ARABIC_CHAR_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]")
_DATA_URL_RE = re.compile(r"^data:([^;]+);base64,(.+)$", re.DOTALL)

_EASTERN_ARABIC_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

_ARABIC_REGULAR_FONT_CANDIDATES: tuple[str, ...] = (
    # Windows system fonts
    r"C:\Windows\Fonts\tahoma.ttf",
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\trado.ttf",
    r"C:\Windows\Fonts\simpo.ttf",
    r"C:\Windows\Fonts\times.ttf",
    r"C:\Windows\Fonts\calibri.ttf",
    # Linux fonts (Docker / Debian / Ubuntu)
    "/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/amiri/Amiri-Regular.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
)

_ARABIC_BOLD_FONT_CANDIDATES: tuple[str, ...] = (
    r"C:\Windows\Fonts\tahomabd.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\simpbdo.ttf",
    r"C:\Windows\Fonts\timesbd.ttf",
    r"C:\Windows\Fonts\calibrib.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/amiri/Amiri-Bold.ttf",
)


def check_cancel(cancel_check: Optional[CancelCheck]) -> None:
    """Raise JobCancelledError if cooperative cancellation was requested."""
    if cancel_check is not None and cancel_check():
        raise JobCancelledError("Job cancelled by user.")


def report_progress(
    progress_cb: Optional[ProgressCallback],
    progress: int,
    message: str,
    message_ar: Optional[str] = None,
) -> None:
    """Safely report job progress to callback if provided."""
    if progress_cb is not None:
        progress_cb(progress, message, message_ar or message)


def contains_arabic(text: str) -> bool:
    """Return True if string contains any Arabic/Persian script characters."""
    return bool(text and _ARABIC_CHAR_RE.search(text))


def shape_arabic(text: str) -> str:
    """Reshape Arabic letters and apply Unicode BiDi ordering line by line."""
    if not text or not contains_arabic(text):
        return text
    lines = text.splitlines()
    shaped_lines: list[str] = []
    for line in lines:
        if not line.strip():
            shaped_lines.append(line)
            continue
        if contains_arabic(line):
            reshaped = arabic_reshaper.reshape(line)
            shaped_lines.append(get_display(reshaped))
        else:
            shaped_lines.append(line)
    result = "\n".join(shaped_lines)
    if text.endswith("\n") and not result.endswith("\n"):
        result += "\n"
    return result


def to_arabic_numerals(text: str) -> str:
    """Convert ASCII digits 0-9 into Eastern Arabic digits ٠-٩."""
    return text.translate(_EASTERN_ARABIC_DIGITS)


@lru_cache(maxsize=1)
def list_arabic_fonts() -> list[str]:
    """Return discovered Arabic-capable TTF font paths on the current OS."""
    found: list[str] = []
    seen: set[str] = set()
    for raw_path in (*_ARABIC_REGULAR_FONT_CANDIDATES, *_ARABIC_BOLD_FONT_CANDIDATES):
        p = Path(raw_path)
        if p.exists() and p.is_file():
            norm = str(p.resolve())
            if norm.lower() not in seen:
                seen.add(norm.lower())
                found.append(norm)

    # Also check common Linux font subdirectories dynamically
    linux_font_root = Path("/usr/share/fonts")
    if linux_font_root.exists():
        for pattern in ("*Arabic*.ttf", "*DejaVuSans*.ttf", "*Amiri*.ttf", "*NotoNaskh*.ttf"):
            for match in linux_font_root.rglob(pattern):
                if match.is_file():
                    norm = str(match.resolve())
                    if norm.lower() not in seen:
                        seen.add(norm.lower())
                        found.append(norm)
    return found


@lru_cache(maxsize=2)
def find_arabic_font_path(bold: bool = False) -> Optional[Path]:
    """Return the highest-priority Arabic-capable TTF font file on disk."""
    candidates = _ARABIC_BOLD_FONT_CANDIDATES if bold else _ARABIC_REGULAR_FONT_CANDIDATES
    for raw_path in candidates:
        p = Path(raw_path)
        if p.exists() and p.is_file():
            return p
    if bold:
        return find_arabic_font_path(bold=False)
    for discovered in list_arabic_fonts():
        return Path(discovered)
    return None


def register_reportlab_fonts() -> tuple[str, str]:
    """Register Unicode Arabic-capable regular & bold TTF fonts in ReportLab."""
    reg_name = "PDFMasterUnicode"
    bold_name = "PDFMasterUnicode-Bold"
    registered = set(pdfmetrics.getRegisteredFontNames())

    reg_path = find_arabic_font_path(bold=False)
    if reg_path is None:
        return "Helvetica", "Helvetica-Bold"

    if reg_name not in registered:
        try:
            pdfmetrics.registerFont(TTFont(reg_name, str(reg_path)))
        except Exception:
            return "Helvetica", "Helvetica-Bold"

    bold_path = find_arabic_font_path(bold=True) or reg_path
    if bold_name not in registered:
        try:
            pdfmetrics.registerFont(TTFont(bold_name, str(bold_path)))
        except Exception:
            bold_name = reg_name

    return reg_name, bold_name


def parse_hex_color(
    color_str: Optional[str],
    default: tuple[float, float, float] = (0.2, 0.25, 0.33),
) -> tuple[float, float, float]:
    """Parse '#RRGGBB' or '#RGB' into normalized (0..1) RGB floats."""
    if not color_str:
        return default
    raw = color_str.strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(ch * 2 for ch in raw)
    if len(raw) != 6:
        return default
    try:
        r = int(raw[0:2], 16) / 255.0
        g = int(raw[2:4], 16) / 255.0
        b = int(raw[4:6], 16) / 255.0
        return (r, g, b)
    except ValueError:
        return default


def parse_hex_color_255(
    color_str: Optional[str],
    default: tuple[int, int, int] = (51, 65, 85),
) -> tuple[int, int, int]:
    """Parse '#RRGGBB' or '#RGB' into (0..255) integer RGB tuple."""
    r, g, b = parse_hex_color(
        color_str,
        default=(default[0] / 255.0, default[1] / 255.0, default[2] / 255.0),
    )
    return (int(round(r * 255)), int(round(g * 255)), int(round(b * 255)))


def find_soffice() -> Optional[str]:
    """Locate LibreOffice soffice binary if installed."""
    for name in ("soffice", "libreoffice"):
        found = shutil.which(name)
        if found:
            return found
    for candidate in (
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        "/usr/bin/soffice",
        "/usr/bin/libreoffice",
        "/usr/local/bin/soffice",
    ):
        if os.path.exists(candidate):
            return candidate
    return None


def find_tesseract() -> Optional[str]:
    """Locate Tesseract OCR binary if installed."""
    found = shutil.which("tesseract")
    if found:
        return found
    for candidate in (
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        "/usr/bin/tesseract",
        "/usr/local/bin/tesseract",
    ):
        if os.path.exists(candidate):
            return candidate
    return None


def find_headless_browser() -> Optional[str]:
    """Locate Microsoft Edge or Google Chrome / Chromium executable for headless printing."""
    for name in ("msedge", "microsoft-edge", "google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    for candidate in (
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        "/usr/bin/microsoft-edge",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ):
        if os.path.exists(candidate):
            return candidate
    return None


def convert_with_soffice(
    input_path: Path,
    output_dir: Path,
    timeout: int = 90,
) -> Optional[Path]:
    """Convert an Office file to PDF using LibreOffice headless mode."""
    soffice = find_soffice()
    if not soffice:
        return None

    profile_dir = Path(tempfile.mkdtemp(prefix="lo_profile_"))
    try:
        user_uri = profile_dir.resolve().as_uri()
        cmd = [
            soffice,
            "--headless",
            "--norestore",
            "--nofirststartwizard",
            f"-env:UserInstallation={user_uri}",
            "--convert-to",
            "pdf",
            "--outdir",
            str(output_dir),
            str(input_path),
        ]
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        res = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            creationflags=creationflags,
        )
        expected = output_dir / f"{input_path.stem}.pdf"
        if res.returncode == 0 and expected.exists() and expected.stat().st_size > 0:
            return expected
        return None
    except Exception:
        return None
    finally:
        shutil.rmtree(profile_dir, ignore_errors=True)


def render_html_to_pdf_browser(
    html_content: str,
    pdf_path: Path,
    *,
    page_size_css: str = "A4",
    landscape: bool = False,
    margin_css: str = "12mm",
    timeout: int = 60,
    asset_dir: Optional[Path] = None,
) -> bool:
    """Render an HTML document to PDF using Edge/Chrome --headless=new --print-to-pdf."""
    browser = find_headless_browser()
    if not browser:
        return False

    orient = "landscape" if landscape else "portrait"
    page_rule = f"<style>@page {{ size: {page_size_css} {orient}; margin: {margin_css}; }}</style>"
    if "<head>" in html_content.lower():
        html_to_write = re.sub(
            r"(?i)<head>",
            lambda m: f"{m.group(0)}\n{page_rule}",
            html_content,
            count=1,
        )
    else:
        html_to_write = f"<!doctype html><html><head><meta charset='utf-8'>{page_rule}</head><body>{html_content}</body></html>"

    work_dir = Path(tempfile.mkdtemp(prefix="edge_pdf_"))
    profile_dir = work_dir / "profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    html_target_dir = asset_dir if (asset_dir and asset_dir.exists()) else work_dir
    html_file = html_target_dir / f"_render_{uuid.uuid4().hex[:8]}.html"

    try:
        html_file.write_text(html_to_write, encoding="utf-8")
        file_uri = html_file.resolve().as_uri()
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-extensions",
            "--disable-crash-reporter",
            "--disable-background-networking",
            "--no-first-run",
            "--no-default-browser-check",
            f"--user-data-dir={profile_dir}",
            "--no-pdf-header-footer",
            f"--print-to-pdf={pdf_path}",
            file_uri,
        ]
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        res = subprocess.run(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=timeout,
            creationflags=creationflags,
        )
        if not pdf_path.exists() or pdf_path.stat().st_size == 0:
            return False
        # Verify the generated PDF is structurally valid
        with fitz.open(str(pdf_path)) as doc:
            return doc.page_count >= 1
    except Exception:
        return False
    finally:
        html_file.unlink(missing_ok=True)
        shutil.rmtree(work_dir, ignore_errors=True)


def unique_path(directory: Path, filename: str) -> Path:
    """Return a non-colliding file path inside directory."""
    directory.mkdir(parents=True, exist_ok=True)
    candidate = directory / filename
    if not candidate.exists():
        return candidate
    stem = Path(filename).stem
    ext = Path(filename).suffix
    idx = 2
    while (directory / f"{stem}_{idx}{ext}").exists():
        idx += 1
    return directory / f"{stem}_{idx}{ext}"


def get_page_dimensions(page_size: str, orientation: str = "portrait") -> tuple[float, float]:
    """Return (width, height) in PDF points for A4 or Letter."""
    normalized = (page_size or "a4").strip().lower()
    if normalized == "letter":
        w, h = float(LETTER[0]), float(LETTER[1])
    else:
        w, h = float(A4[0]), float(A4[1])

    if (orientation or "portrait").strip().lower() == "landscape":
        return max(w, h), min(w, h)
    return min(w, h), max(w, h)


def parse_page_spec(
    spec: Any,
    total_pages: int,
    *,
    default_all: bool = False,
) -> list[int]:
    """Parse 'all', list of 1-based page ints, or range string like '1-3, 5' into 1-based page ints."""
    if total_pages <= 0:
        return []
    if spec is None or spec == "" or (isinstance(spec, str) and spec.strip().lower() == "all"):
        return list(range(1, total_pages + 1)) if default_all else []
    if isinstance(spec, list):
        if len(spec) == 0:
            return list(range(1, total_pages + 1)) if default_all else []
        result: list[int] = []
        seen: set[int] = set()
        for item in spec:
            num = int(item)
            if num < 1 or num > total_pages:
                raise ValueError(f"Page number {num} is out of range (1..{total_pages}).")
            if num not in seen:
                seen.add(num)
                result.append(num)
        return result

    if isinstance(spec, str):
        parts = [p.strip() for p in spec.split(",") if p.strip()]
        if not parts:
            return list(range(1, total_pages + 1)) if default_all else []
        result = []
        seen = set()
        for part in parts:
            if "-" in part:
                bounds = part.split("-", 1)
                start = int(bounds[0].strip())
                end = int(bounds[1].strip())
                if start < 1 or end > total_pages or start > end:
                    raise ValueError(
                        f"Invalid page range '{part}' for {total_pages}-page document."
                    )
                for p in range(start, end + 1):
                    if p not in seen:
                        seen.add(p)
                        result.append(p)
            else:
                num = int(part)
                if num < 1 or num > total_pages:
                    raise ValueError(f"Page number {num} is out of range (1..{total_pages}).")
                if num not in seen:
                    seen.add(num)
                    result.append(num)
        return result

    raise ValueError(f"Unsupported page selection format: {spec!r}")


def decode_data_url(data_url: str) -> bytes:
    """Decode a base64 data URL (e.g. 'data:image/png;base64,...') into raw bytes."""
    if not data_url:
        raise ValueError("Empty image data URL.")
    match = _DATA_URL_RE.match(data_url.strip())
    b64_payload = match.group(2) if match else data_url.strip()
    try:
        return base64.b64decode(b64_payload, validate=False)
    except Exception as exc:
        raise ValueError(f"Invalid base64 image data URL: {exc}") from exc


def load_image_exif_corrected(path: Path) -> Image.Image:
    """Open an image file with EXIF orientation automatically applied."""
    with Image.open(path) as img:
        transposed = ImageOps.exif_transpose(img)
        return transposed.copy()


def image_to_png_bytes(img: Image.Image) -> bytes:
    """Serialize a PIL image to PNG bytes."""
    buf = io.BytesIO()
    if img.mode not in ("RGB", "RGBA", "L", "LA"):
        img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
    img.save(buf, format="PNG")
    return buf.getvalue()
