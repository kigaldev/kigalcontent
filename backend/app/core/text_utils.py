"""Shared text formatting and boundary-trimming helpers."""

from __future__ import annotations


def fit_char_limit(text: str, limit: int) -> str:
    """Collapse excessive whitespace and trim copy on clean word boundaries within `limit`."""
    clean = " ".join((text or "").split()).strip()
    if len(clean) <= limit:
        return clean
    cut = clean[:limit].rstrip()
    if " " in cut and len(cut) > int(limit * 0.55):
        cut = cut.rsplit(" ", 1)[0].rstrip(" ,.;:-")
    return (cut or clean[:limit]).strip()[:limit]
