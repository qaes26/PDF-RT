"""Health, system capabilities, and tool catalog endpoints."""

from __future__ import annotations

import importlib.util
import os
import platform
import shutil
import sys
from typing import Optional

from fastapi import APIRouter, Query

from app.api import get_uptime_seconds
from app.core.config import get_settings
from app.models.schemas import (
    CapabilitiesResponse,
    CapabilityItem,
    HealthResponse,
    ToolCategory,
    ToolListResponse,
)
from app.models.tools import TOOLS

router = APIRouter()


def _fallback_capabilities() -> CapabilitiesResponse:
    """Fallback detector used only if app.services.capabilities is not yet loaded."""
    soffice_path = shutil.which("soffice") or shutil.which("libreoffice")
    tesseract_path = shutil.which("tesseract")
    edge_path = (
        shutil.which("msedge")
        or shutil.which("google-chrome")
        or shutil.which("chromium")
        or next(
            (
                p
                for p in (
                    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                )
                if os.path.exists(p)
            ),
            None,
        )
    )
    has_rapidocr = importlib.util.find_spec("rapidocr_onnxruntime") is not None
    has_rembg = importlib.util.find_spec("rembg") is not None

    return CapabilitiesResponse(
        platform=platform.platform(),
        python_version=sys.version.split()[0],
        libreoffice=CapabilityItem(available=bool(soffice_path), path=soffice_path),
        tesseract=CapabilityItem(available=bool(tesseract_path), path=tesseract_path),
        rapidocr=CapabilityItem(available=has_rapidocr),
        edge_headless=CapabilityItem(available=bool(edge_path), path=edge_path),
        rembg=CapabilityItem(available=has_rembg),
        arabic_fonts=[],
        tools_status={
            "office_conversion": "libreoffice" if soffice_path else ("edge-fallback" if edge_path else "python-fallback"),
            "ocr": "tesseract" if tesseract_path else ("rapidocr" if has_rapidocr else "unavailable"),
            "bg_removal": "rembg" if has_rembg else "unavailable",
        },
    )


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Health check endpoint reporting service readiness and uptime."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        uptime_seconds=get_uptime_seconds(),
    )


@router.get("/capabilities", response_model=CapabilitiesResponse)
async def get_capabilities() -> CapabilitiesResponse:
    """Detect available external binaries, OCR engines, fonts, and optional libraries."""
    try:
        from app.services.capabilities import detect_capabilities

        result = detect_capabilities()
        if isinstance(result, CapabilitiesResponse):
            return result
        return CapabilitiesResponse.model_validate(result)
    except ImportError:
        return _fallback_capabilities()


@router.get("/tools", response_model=ToolListResponse)
async def list_tools(
    category: Optional[ToolCategory] = Query(default=None),
    popular: Optional[bool] = Query(default=None),
) -> ToolListResponse:
    """Return the complete catalog of 37 backend tools with optional category/popular filters."""
    filtered = TOOLS
    if category is not None:
        filtered = [
            tool
            for tool in filtered
            if tool.category == category or category in tool.also_in_categories
        ]
    if popular is not None:
        filtered = [tool for tool in filtered if tool.popular is popular]
    return ToolListResponse(total=len(filtered), tools=filtered)
