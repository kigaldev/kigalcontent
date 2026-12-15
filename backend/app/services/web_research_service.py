"""Live web research & clean Markdown scraping via Firecrawl API (or free Jina Reader fallback)."""

from __future__ import annotations

import logging
import urllib.parse
from typing import Any

import httpx

from app.core.url_safety import sanitize_upstream_error, validate_safe_http_url

logger = logging.getLogger("ace.web_research")

FIRECRAWL_BASE = "https://api.firecrawl.dev/v1"


def _compact_markdown(text: str, max_chars: int = 3200) -> str:
    cleaned = "\n".join(line.rstrip() for line in (text or "").splitlines() if line.strip())
    if len(cleaned) <= max_chars:
        return cleaned
    return cleaned[:max_chars].rsplit(" ", 1)[0].rstrip() + "…"


async def research_topic_or_url(
    *,
    query: str = "",
    url: str = "",
    api_key: str = "",
) -> dict[str, Any]:
    """Research a topic or scrape a reference URL into clean Markdown with sources."""
    clean_url = (url or "").strip()
    clean_query = (query or "").strip()
    if not clean_url and not clean_query:
        raise ValueError("Debes indicar un tema o una URL para investigar.")

    if clean_url:
        clean_url = validate_safe_http_url(clean_url, allow_private_in_dev=False)

    fc_key = (api_key or "").strip()
    sources: list[dict[str, str]] = []
    chunks: list[str] = []

    async with httpx.AsyncClient(timeout=25.0, follow_redirects=True) as client:
        if fc_key:
            headers = {
                "Authorization": f"Bearer {fc_key}",
                "Content-Type": "application/json",
            }
            try:
                if clean_url:
                    resp = await client.post(
                        f"{FIRECRAWL_BASE}/scrape",
                        headers=headers,
                        json={"url": clean_url, "formats": ["markdown"], "onlyMainContent": True},
                    )
                    resp.raise_for_status()
                    data = (resp.json() or {}).get("data") or {}
                    md = str(data.get("markdown") or "").strip()
                    title = str((data.get("metadata") or {}).get("title") or clean_url)
                    if md:
                        snippet = _compact_markdown(md, 1600)
                        sources.append({"title": title, "url": clean_url, "snippet": snippet[:320]})
                        chunks.append(f"### Fuente: {title} ({clean_url})\n{snippet}")
                else:
                    resp = await client.post(
                        f"{FIRECRAWL_BASE}/search",
                        headers=headers,
                        json={
                            "query": clean_query,
                            "limit": 4,
                            "lang": "es",
                            "scrapeOptions": {"formats": ["markdown"], "onlyMainContent": True},
                        },
                    )
                    resp.raise_for_status()
                    items = (resp.json() or {}).get("data") or []
                    for item in items[:4]:
                        item_url = str(item.get("url") or "").strip()
                        item_title = str(item.get("title") or item_url or "Fuente web").strip()
                        md = str(item.get("markdown") or item.get("description") or "").strip()
                        if md:
                            snippet = _compact_markdown(md, 900)
                            sources.append({"title": item_title, "url": item_url, "snippet": snippet[:280]})
                            chunks.append(f"### {item_title}\nURL: {item_url}\n{snippet}")

                if chunks:
                    return {
                        "provider": "firecrawl",
                        "sources": sources,
                        "summary_markdown": _compact_markdown("\n\n".join(chunks), 3600),
                    }
            except Exception as exc:
                logger.warning("Firecrawl request failed, falling back to Jina Reader: %s", sanitize_upstream_error(str(exc)))

        # Free zero-config fallback via Jina Reader (r.jina.ai / s.jina.ai)
        try:
            if clean_url:
                resp = await client.get(
                    f"https://r.jina.ai/{clean_url}",
                    headers={"Accept": "text/plain", "X-Return-Format": "markdown"},
                )
                resp.raise_for_status()
                md = _compact_markdown(resp.text, 2400)
                if md:
                    sources.append({"title": clean_url, "url": clean_url, "snippet": md[:320]})
                    chunks.append(f"### Fuente extraída ({clean_url})\n{md}")
            else:
                encoded_q = urllib.parse.quote(clean_query)
                resp = await client.get(
                    f"https://s.jina.ai/{encoded_q}",
                    headers={"Accept": "text/plain"},
                )
                resp.raise_for_status()
                md = _compact_markdown(resp.text, 2800)
                if md:
                    sources.append({"title": f"Búsqueda web: {clean_query}", "url": "", "snippet": md[:320]})
                    chunks.append(md)
        except Exception as exc:
            logger.warning("Jina Reader fallback failed: %s", sanitize_upstream_error(str(exc)))
            raise ValueError("No se pudo extraer información web en este momento. Comprueba la URL o inténtalo de nuevo.") from exc

    return {
        "provider": "jina_reader",
        "sources": sources,
        "summary_markdown": _compact_markdown("\n\n".join(chunks), 3400),
    }
