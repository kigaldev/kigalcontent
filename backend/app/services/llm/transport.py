"""Provider transport, JSON parsing, and encrypted DB/runtime config persistence."""

from __future__ import annotations

import json
import logging
import os
import re
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.crypto import decrypt_secret, encrypt_secret
from app.core.url_safety import sanitize_upstream_error

logger = logging.getLogger("ace.llm_router")

SECRET_OVERRIDE_KEYS: tuple[str, ...] = (
    "ollama_api_key",
    "anthropic_api_key",
    "openai_compatible_api_key",
)


def extract_json_object(raw_text: str) -> dict[str, Any] | None:
    """Robustly extract JSON from LLM output (handles markdown fences or <think> tags)."""
    cleaned = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL).strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(0)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except ValueError:
        return None


def runtime_config_file() -> Path:
    """Path for non-secret runtime routing preferences (never API keys)."""
    if os.environ.get("VERCEL"):
        return Path("/tmp/ace_llm_runtime_config.json")
    if "ace_test_suite.db" in os.environ.get("DATABASE_URL", ""):
        return Path(tempfile.gettempdir()) / f"ace_test_llm_runtime_{os.getpid()}.json"
    return get_settings().learned_rules_path.parent / "llm_runtime_config.json"


def load_runtime_overrides() -> dict[str, Any]:
    path = runtime_config_file()
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return {}
        return {k: v for k, v in data.items() if k not in SECRET_OVERRIDE_KEYS}
    except Exception as exc:
        logger.debug("Could not read runtime LLM overrides: %s", exc)
        return {}


def save_runtime_overrides(data: dict[str, Any]) -> None:
    """Persist ONLY non-secret routing settings to disk (API keys stay in encrypted DB / env)."""
    sanitized = {k: v for k, v in data.items() if k not in SECRET_OVERRIDE_KEYS}
    path = runtime_config_file()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(sanitized, indent=2, ensure_ascii=False), encoding="utf-8")
    except Exception as exc:
        logger.warning("Could not persist runtime LLM overrides: %s", exc)


async def sync_overrides_from_db(db: Any, target_overrides: dict[str, Any]) -> None:
    """Hydrate runtime LLM overrides from encrypted PostgreSQL/SQLite row."""
    try:
        from sqlalchemy import select
        from app.models.entities import SocialCredential

        row = (
            await db.execute(
                select(SocialCredential).where(SocialCredential.channel == "llm_router_config")
            )
        ).scalar_one_or_none()
        if row and row.access_token:
            raw_json = decrypt_secret(row.access_token)
            data = json.loads(raw_json)
            if isinstance(data, dict):
                target_overrides.update(data)

        gem_row = (
            await db.execute(
                select(SocialCredential).where(SocialCredential.channel == "gemini_nano_banana")
            )
        ).scalar_one_or_none()
        if gem_row and gem_row.access_token:
            gem_key = decrypt_secret(gem_row.access_token).strip()
            if gem_key:
                target_overrides["gemini_api_key"] = gem_key
    except Exception as exc:
        logger.warning("Could not sync LLM router config from DB: %s", exc)


async def persist_overrides_to_db(db: Any, overrides: dict[str, Any]) -> None:
    """Persist runtime LLM overrides encrypted at rest into PostgreSQL/SQLite."""
    try:
        from sqlalchemy import select
        from app.models.entities import SocialCredential

        payload = encrypt_secret(json.dumps(overrides, ensure_ascii=False))
        row = (
            await db.execute(
                select(SocialCredential).where(SocialCredential.channel == "llm_router_config")
            )
        ).scalar_one_or_none()
        if row is None:
            db.add(
                SocialCredential(
                    channel="llm_router_config",
                    access_token=payload,
                    account_name="Hybrid LLM Router",
                )
            )
        else:
            row.access_token = payload
            row.account_name = "Hybrid LLM Router"
        await db.commit()
    except Exception as exc:
        logger.warning("Could not persist LLM router config to DB: %s", exc)


def ollama_headers(api_key: str | None = None) -> dict[str, str]:
    token = (api_key or "").strip()
    return {"Authorization": f"Bearer {token}"} if token else {}


def pick_installed_chat_model(preferred: str, available: list[str]) -> str:
    if not available:
        return preferred
    if preferred in available:
        return preferred
    base = preferred.split(":")[0]
    matched = next((m for m in available if m.startswith(base)), None)
    if matched:
        return matched
    chat_candidates = [
        m for m in available
        if not any(emb in m.lower() for emb in ("embed", "bge-", "nomic-embed", "mxbai-embed"))
    ]
    return chat_candidates[0] if chat_candidates else available[0]


async def probe_ollama_endpoint(url: str, api_key: str) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{url}/api/tags", headers=ollama_headers(api_key))
            latency_ms = round((time.perf_counter() - t0) * 1000, 1)
            if resp.status_code == 200:
                data = resp.json()
                models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
                return {"reachable": True, "models": models, "latency_ms": latency_ms, "error": None}
            return {"reachable": False, "models": [], "latency_ms": latency_ms, "error": f"HTTP {resp.status_code}"}
    except Exception as exc:
        return {
            "reachable": False,
            "models": [],
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            "error": sanitize_upstream_error(exc),
        }


async def stream_ollama_chat(
    *,
    base_url: str,
    api_key: str,
    model_name: str,
    system_prompt: str,
    user_prompt: str,
    temperature: float | None = 0.4,
    num_predict: int = 2400,
) -> str:
    """Stream Ollama /api/chat tokens so Cloudflare Tunnel never hits its 100s idle timeout."""
    options: dict[str, Any] = {"num_predict": num_predict}
    if temperature is not None:
        options["temperature"] = temperature

    payload: dict[str, Any] = {
        "model": model_name,
        "stream": True,
        "think": False,
        "format": "json",
        "keep_alive": "30m",
        "options": options,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    chunks: list[str] = []
    timeout = httpx.Timeout(connect=10.0, read=110.0, write=15.0, pool=15.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream(
            "POST",
            f"{base_url.rstrip('/')}/api/chat",
            headers=ollama_headers(api_key),
            json=payload,
        ) as resp:
            if resp.status_code != 200:
                return ""
            async for line in resp.aiter_lines():
                raw = line.strip()
                if not raw:
                    continue
                try:
                    evt = json.loads(raw)
                except ValueError:
                    continue
                msg = evt.get("message")
                if isinstance(msg, dict):
                    piece = msg.get("content")
                    if piece:
                        chunks.append(str(piece))
                if evt.get("done"):
                    break
    return "".join(chunks)


async def invoke_anthropic_json(
    *,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 4096,
) -> dict[str, Any] | None:
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "anthropic-beta": "prompt-caching-2024-07-31",
                "content-type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": max_tokens,
                "system": [
                    {
                        "type": "text",
                        "text": system_prompt,
                        "cache_control": {"type": "ephemeral"},
                    }
                ],
                "messages": [{"role": "user", "content": user_prompt}],
            },
        )
        if resp.status_code != 200:
            return None
        blocks = resp.json().get("content", [])
        text = "".join(b.get("text", "") for b in blocks if isinstance(b, dict))
        return extract_json_object(text)


async def invoke_openai_compatible_json(
    *,
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
) -> dict[str, Any] | None:
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(
            f"{base_url.rstrip('/')}/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            },
        )
        if resp.status_code != 200:
            return None
        choices = resp.json().get("choices", [])
        content = choices[0].get("message", {}).get("content", "") if choices else ""
        return extract_json_object(content)


async def invoke_gemini_json(
    *,
    api_key: str,
    system_prompt: str,
    user_prompt: str,
    model: str = "gemini-2.5-flash",
    max_output_tokens: int = 8192,
) -> dict[str, Any] | None:
    """Invoke Google Gemini REST API with JSON output mode as cloud fallback."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    effective_tokens = max(4096, int(max_output_tokens or 8192))
    generation_config: dict[str, Any] = {
        "responseMimeType": "application/json",
        "temperature": 0.4,
        "maxOutputTokens": effective_tokens,
    }
    if model.startswith("gemini-2.5"):
        generation_config["thinkingConfig"] = {"thinkingBudget": 0}

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            url,
            headers={
                "x-goog-api-key": api_key,
                "Content-Type": "application/json",
            },
            json={
                "systemInstruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": generation_config,
            },
        )
        if resp.status_code != 200:
            return None
        candidates = resp.json().get("candidates", [])
        if not candidates:
            return None
        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict))
        return extract_json_object(text)
