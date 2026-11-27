"""PDF Master processing engines package."""

from .capabilities import detect_capabilities
from .dispatcher import execute_tool

__all__ = ["detect_capabilities", "execute_tool"]
