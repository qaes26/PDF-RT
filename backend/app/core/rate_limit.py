"""Sliding-window per-IP rate limiter."""

from __future__ import annotations

from collections import defaultdict, deque
import math
import threading
import time

from fastapi import HTTPException, Request, status

from app.core.config import Settings, get_settings


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window per-IP rate limiter."""

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self._window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check_and_record(self, client_key: str) -> tuple[bool, int]:
        """Record a request hit and return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self._window_seconds

        with self._lock:
            bucket = self._hits[client_key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                oldest = bucket[0]
                retry_after = max(1, int(math.ceil(self._window_seconds - (now - oldest))))
                return False, retry_after

            bucket.append(now)

            if len(self._hits) > 2048:
                stale_keys = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
                for key in stale_keys:
                    del self._hits[key]

            return True, 0


def get_client_ip(request: Request) -> str:
    """Extract client IP address respecting standard proxy headers."""
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        first_ip = forwarded_for.split(",")[0].strip()
        if first_ip:
            return first_ip
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


_limiter_instance: SlidingWindowRateLimiter | None = None
_limiter_lock = threading.Lock()


def get_rate_limiter(settings: Settings | None = None) -> SlidingWindowRateLimiter:
    global _limiter_instance
    cfg = settings or get_settings()
    with _limiter_lock:
        if _limiter_instance is None or _limiter_instance.max_requests != cfg.rate_limit_per_minute:
            _limiter_instance = SlidingWindowRateLimiter(
                max_requests=cfg.rate_limit_per_minute,
                window_seconds=60,
            )
        return _limiter_instance


def enforce_rate_limit(request: Request) -> None:
    """FastAPI dependency enforcing per-IP sliding-window rate limits."""
    limiter = get_rate_limiter()
    client_ip = get_client_ip(request)
    allowed, retry_after = limiter.check_and_record(client_ip)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded. Please retry in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
