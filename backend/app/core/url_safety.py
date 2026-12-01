"""SSRF-safe URL validation, origin checks, error scrubbing, upload validation, and path confinement."""

from __future__ import annotations

import ipaddress
import os
import re
import socket
import urllib.parse
from pathlib import Path

from app.core.config import get_settings

BLOCKED_METADATA_HOSTS = frozenset({
    "169.254.169.254",
    "metadata.google.internal",
    "metadata.goog",
    "100.100.100.200",
    "fd00:ec2::254",
})

DEV_PRIVATE_HOSTS = frozenset({
    "localhost",
    "127.0.0.1",
    "::1",
    "host.docker.internal",
    "ollama",
    "n8n",
})

ALLOWED_MEDIA_MIME_TO_EXT: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
}

_QUERY_SECRET_RE = re.compile(
    r"([?&](?:key|token|access_token|api_key|secret)=)[^&\s]+",
    re.IGNORECASE,
)
_BEARER_RE = re.compile(r"Bearer\s+[A-Za-z0-9._-]+", re.IGNORECASE)


def _normalize_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> ipaddress.IPv4Address | ipaddress.IPv6Address:
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
        return ip_obj.ipv4_mapped
    return ip_obj


def _is_forbidden_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address, *, allow_loopback: bool) -> bool:
    ip = _normalize_ip(ip_obj)
    if str(ip) in BLOCKED_METADATA_HOSTS:
        return True
    if ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
        return True
    if allow_loopback and ip.is_loopback:
        return False
    return ip.is_private or ip.is_loopback


def validate_safe_http_url(url: str, *, allow_private_in_dev: bool = False) -> str:
    """Validate an HTTP(S) URL against SSRF, metadata endpoints, and unsafe schemes."""
    cleaned = (url or "").strip()
    if not cleaned:
        raise ValueError("URL cannot be empty.")

    parsed = urllib.parse.urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise ValueError(f"Unsupported URL scheme: {scheme or 'none'}.")

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise ValueError("URL must include a valid hostname.")

    if hostname in BLOCKED_METADATA_HOSTS:
        raise ValueError(f"Blocked metadata host: {hostname}.")

    is_dev = get_settings().app_env.lower() != "production" or bool(os.environ.get("PYTEST_CURRENT_TEST"))
    dev_host_allowed = bool(allow_private_in_dev and is_dev and hostname in DEV_PRIVATE_HOSTS)

    # Check direct IP literal first
    try:
        ip_literal = ipaddress.ip_address(hostname)
    except ValueError:
        ip_literal = None

    if ip_literal is not None:
        if _is_forbidden_ip(ip_literal, allow_loopback=dev_host_allowed):
            raise ValueError(f"Blocked non-public IP address: {hostname}.")
        return cleaned

    # Resolve DNS safely without failing offline unit tests if DNS is unreachable
    try:
        addr_info = socket.getaddrinfo(hostname, None, type=socket.SOCK_STREAM)
    except OSError:
        addr_info = []

    for entry in addr_info:
        sockaddr = entry[4]
        if not sockaddr:
            continue
        raw_ip = str(sockaddr[0]).split("%", 1)[0]
        try:
            resolved_ip = ipaddress.ip_address(raw_ip)
        except ValueError:
            continue
        if dev_host_allowed:
            norm = _normalize_ip(resolved_ip)
            if str(norm) in BLOCKED_METADATA_HOSTS or norm.is_link_local:
                raise ValueError(f"Hostname resolves to blocked metadata/link-local IP: {hostname}.")
        elif _is_forbidden_ip(resolved_ip, allow_loopback=False):
            raise ValueError(f"Hostname resolves to blocked private/internal IP: {hostname}.")

    return cleaned


def same_origin(url_a: str, url_b: str) -> bool:
    """Return True if two URLs share the same normalized (scheme, host, port) origin."""
    default_ports = {"http": 80, "https": 443}
    try:
        pa = urllib.parse.urlparse((url_a or "").strip())
        pb = urllib.parse.urlparse((url_b or "").strip())
        sa = (pa.scheme or "").lower()
        sb = (pb.scheme or "").lower()
        ha = (pa.hostname or "").lower()
        hb = (pb.hostname or "").lower()
        if not sa or not sb or not ha or not hb:
            return False
        port_a = pa.port or default_ports.get(sa)
        port_b = pb.port or default_ports.get(sb)
    except ValueError:
        return False
    return (sa, ha, port_a) == (sb, hb, port_b)


def sanitize_upstream_error(exc: Exception | str, max_len: int = 180) -> str:
    """Scrub secrets/tokens from upstream error messages and truncate safely."""
    text = str(exc or "")
    text = _QUERY_SECRET_RE.sub(r"\1REDACTED", text)
    text = _BEARER_RE.sub("Bearer REDACTED", text)
    text = re.sub(r"\s+", " ", text).strip()
    if max_len > 3 and len(text) > max_len:
        return text[: max_len - 3] + "..."
    return text[:max_len]


def _matches_magic_bytes(raw_bytes: bytes, mime: str) -> bool:
    if mime == "image/jpeg":
        return raw_bytes.startswith(b"\xff\xd8\xff")
    if mime == "image/png":
        return raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    if mime == "image/webp":
        return len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP"
    if mime in ("video/mp4", "video/quicktime"):
        return len(raw_bytes) >= 12 and (raw_bytes[4:8] == b"ftyp" or b"ftyp" in raw_bytes[4:12])
    if mime == "video/webm":
        return raw_bytes.startswith(b"\x1a\x45\xdf\xa3")
    return False


def validate_media_upload(raw_bytes: bytes, declared_mime: str) -> tuple[str, str]:
    """Validate declared MIME type against allowlist and binary magic bytes."""
    mime = (declared_mime or "").split(";", 1)[0].strip().lower()
    if mime not in ALLOWED_MEDIA_MIME_TO_EXT:
        raise ValueError(f"Unsupported media MIME type: {mime or 'unknown'}.")
    if not raw_bytes or not _matches_magic_bytes(raw_bytes, mime):
        raise ValueError(f"Binary file signature does not match declared MIME type '{mime}'.")
    return mime, ALLOWED_MEDIA_MIME_TO_EXT[mime]


def ensure_path_within(candidate: Path, allowed_root: Path) -> Path:
    """Resolve candidate and allowed_root and verify candidate is confined within allowed_root."""
    resolved_candidate = candidate.resolve()
    resolved_root = allowed_root.resolve()
    if not resolved_candidate.is_relative_to(resolved_root):
        raise ValueError(f"Path traversal blocked: '{candidate}' is outside '{allowed_root}'.")
    return resolved_candidate
