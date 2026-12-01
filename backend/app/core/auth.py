"""Studio API key authentication, webhook auth, security headers, and per-IP rate limiting."""

from __future__ import annotations

import hmac
import os
import threading
import time
from collections import deque

from fastapi import WebSocket
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import Settings, get_settings

_EXPENSIVE_SUFFIXES = (
    "/media/process",
    "/publishing/media/upload",
    "/social/generate-visual",
    "/llm/test-connection",
)

_PUBLIC_HEALTH_PATHS = frozenset({"/health", "/api/health", "/api/v1/health"})
_WEBHOOK_SUFFIXES = ("/manychat/webhook", "/ideas/radar-matutino")


def _apply_security_headers(response: Response, request: Request, settings: Settings) -> Response:
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

    forwarded_proto = (request.headers.get("x-forwarded-proto") or "").lower()
    if settings.app_env.lower() == "production" or request.url.scheme == "https" or forwarded_proto == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


def _client_ip(request: Request) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",", 1)[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


class _SlidingWindowLimiter:
    """Thread-safe 60-second sliding window rate limiter."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str], deque[float]] = {}

    def allow(self, ip: str, scope: str, limit: int) -> bool:
        if limit <= 0:
            return False
        now = time.monotonic()
        cutoff = now - 60.0
        key = (ip, scope)
        with self._lock:
            if len(self._buckets) > 2048:
                stale_keys = [k for k, q in self._buckets.items() if not q or q[-1] < cutoff]
                for k in stale_keys:
                    del self._buckets[k]
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                return False
            bucket.append(now)
            return True


_RATE_LIMITER = _SlidingWindowLimiter()


def _extract_studio_key(request: Request) -> str:
    header_key = (request.headers.get("x-studio-api-key") or "").strip()
    if header_key:
        return header_key
    auth = (request.headers.get("authorization") or "").strip()
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return ""


class StudioAuthAndSecurityMiddleware(BaseHTTPMiddleware):
    """Enforces API key auth, webhook secret auth, sliding-window rate limits, and security headers."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        settings = get_settings()
        path = request.url.path
        api_prefix = settings.api_v1_prefix.rstrip("/")

        if request.method == "OPTIONS":
            response = await call_next(request)
            return _apply_security_headers(response, request, settings)

        is_api_route = path.startswith(f"{api_prefix}/") or path == api_prefix
        is_health = path in _PUBLIC_HEALTH_PATHS or path == f"{api_prefix}/health"
        is_public_media = path.startswith(f"{api_prefix}/publishing/media/")
        is_webhook = any(path == f"{api_prefix}{suffix}" for suffix in _WEBHOOK_SUFFIXES)

        if is_webhook:
            if settings.webhook_secret:
                provided_wh = (request.headers.get("x-webhook-secret") or "").strip()
                if not provided_wh or not hmac.compare_digest(provided_wh, settings.webhook_secret):
                    return _apply_security_headers(
                        JSONResponse({"detail": "Unauthorized: invalid or missing webhook secret."}, status_code=401),
                        request,
                        settings,
                    )
        elif is_api_route and not is_health and not is_public_media:
            if settings.studio_api_key:
                provided = _extract_studio_key(request)
                if not provided or not hmac.compare_digest(provided, settings.studio_api_key):
                    return _apply_security_headers(
                        JSONResponse({"detail": "Unauthorized: invalid or missing Studio API key."}, status_code=401),
                        request,
                        settings,
                    )

        if settings.rate_limit_enabled and not os.environ.get("PYTEST_CURRENT_TEST") and not is_health:
            ip = _client_ip(request)
            if not _RATE_LIMITER.allow(ip, "global", settings.rate_limit_rpm):
                return _apply_security_headers(
                    JSONResponse(
                        {"detail": "Rate limit exceeded. Please retry later."},
                        status_code=429,
                        headers={"Retry-After": "60"},
                    ),
                    request,
                    settings,
                )
            if any(path.endswith(suffix) for suffix in _EXPENSIVE_SUFFIXES):
                expensive_limit = min(30, settings.rate_limit_rpm)
                if not _RATE_LIMITER.allow(ip, "expensive", expensive_limit):
                    return _apply_security_headers(
                        JSONResponse(
                            {"detail": "Rate limit exceeded for expensive operation. Please retry later."},
                            status_code=429,
                            headers={"Retry-After": "60"},
                        ),
                        request,
                        settings,
                    )

        response = await call_next(request)
        return _apply_security_headers(response, request, settings)


def verify_ws_auth(websocket: WebSocket) -> bool:
    """Verify Studio API key on WebSocket handshake when configured."""
    settings = get_settings()
    if not settings.studio_api_key:
        return True

    provided = (websocket.headers.get("x-studio-api-key") or "").strip()
    if not provided:
        auth = (websocket.headers.get("authorization") or "").strip()
        if auth.lower().startswith("bearer "):
            provided = auth[7:].strip()
    if not provided:
        provided = (websocket.query_params.get("api_key") or "").strip()

    if not provided:
        return False
    return hmac.compare_digest(provided, settings.studio_api_key)
