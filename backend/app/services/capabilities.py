"""System and optional library capability detection for PDF Master."""

from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
from typing import Optional

from app.models.schemas import CapabilitiesResponse, CapabilityItem
from app.services.utils import (
    find_headless_browser,
    find_soffice,
    find_tesseract,
    list_arabic_fonts,
)


def _probe_version(binary_path: Optional[str], args: list[str]) -> Optional[str]:
    """Quickly probe a CLI tool version without blocking."""
    if not binary_path:
        return None
    try:
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        res = subprocess.run(
            [binary_path, *args],
            capture_output=True,
            text=True,
            timeout=2.5,
            creationflags=creationflags,
        )
        output = (res.stdout or res.stderr or "").strip()
        if output:
            return output.splitlines()[0][:120]
    except Exception:
        pass
    return None


def _find_rembg_cached_models() -> list[str]:
    """Check whether rembg ONNX model weights are already cached locally."""
    found: list[str] = []
    seen: set[str] = set()
    roots = [
        Path(os.environ.get("U2NET_HOME") or (Path.home() / ".u2net")),
        Path(os.environ.get("REMBG_HOME") or (Path.home() / ".rembg")),
    ]
    for root in roots:
        if not root.exists():
            continue
        for p in root.rglob("*.onnx"):
            if p.is_file() and p.stat().st_size > 1000 and p.name not in seen:
                seen.add(p.name)
                found.append(p.name)
    return sorted(found)


def detect_capabilities() -> CapabilitiesResponse:
    """Detect LibreOffice, Tesseract, RapidOCR, Edge/Chrome headless, rembg, and Arabic fonts."""
    soffice_path = find_soffice()
    tesseract_path = find_tesseract()
    edge_path = find_headless_browser()

    has_rapidocr = importlib.util.find_spec("rapidocr_onnxruntime") is not None
    has_rembg = importlib.util.find_spec("rembg") is not None
    rembg_models = _find_rembg_cached_models() if has_rembg else []

    arabic_fonts = list_arabic_fonts()

    if has_rembg:
        if rembg_models:
            rembg_note = f"rembg installed with local model cache: {', '.join(rembg_models)}"
        else:
            rembg_note = (
                "rembg package is installed; u2net ONNX model weights download automatically on first online run."
            )
    else:
        rembg_note = "rembg package is not installed in Python environment."

    ocr_status = "unavailable"
    if tesseract_path and has_rapidocr:
        ocr_status = "tesseract+rapidocr"
    elif tesseract_path:
        ocr_status = "tesseract"
    elif has_rapidocr:
        ocr_status = "rapidocr"

    office_status = "python-fallback"
    if soffice_path:
        office_status = "libreoffice"
    elif edge_path:
        office_status = "edge-headless"

    return CapabilitiesResponse(
        platform=platform.platform(),
        python_version=sys.version.split()[0],
        libreoffice=CapabilityItem(
            available=bool(soffice_path),
            path=soffice_path,
            version=_probe_version(soffice_path, ["--version"]) if soffice_path else None,
            note=(
                "Full Office fidelity active."
                if soffice_path
                else "Optional LibreOffice not installed; using Edge Headless & native Python renderers."
            ),
        ),
        tesseract=CapabilityItem(
            available=bool(tesseract_path),
            path=tesseract_path,
            version=_probe_version(tesseract_path, ["--version"]) if tesseract_path else None,
            note=(
                "Tesseract OCR ready (supports ara+eng)."
                if tesseract_path
                else "Optional Tesseract binary not installed; RapidOCR handles scanned pages."
            ),
        ),
        rapidocr=CapabilityItem(
            available=has_rapidocr,
            note="Bundled ONNX OCR models ready locally." if has_rapidocr else "rapidocr-onnxruntime not installed.",
        ),
        edge_headless=CapabilityItem(
            available=bool(edge_path),
            path=edge_path,
            note=(
                "Chromium/Edge headless --print-to-pdf active for HTML, Word, Excel, and PowerPoint."
                if edge_path
                else "No headless browser found; using ReportLab/PyMuPDF fallback."
            ),
        ),
        rembg=CapabilityItem(
            available=has_rembg,
            note=rembg_note,
        ),
        arabic_fonts=arabic_fonts,
        tools_status={
            "office_conversion": office_status,
            "ocr": ocr_status,
            "bg_removal": (
                "rembg-cached" if (has_rembg and rembg_models) else ("rembg" if has_rembg else "unavailable")
            ),
            "arabic_typography": f"ready ({Path(arabic_fonts[0]).name})" if arabic_fonts else "fallback",
        },
    )
