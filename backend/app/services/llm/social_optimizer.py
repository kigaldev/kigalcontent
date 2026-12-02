"""Multi-platform AI copy optimizer (YouTube, Instagram, TikTok, X, LinkedIn) using HybridLLMRouter."""

from __future__ import annotations

import logging
import re
from typing import Any

import httpx

from app.core.url_safety import sanitize_upstream_error
from app.services.llm.linkedin_polisher import polish_linkedin_post_task
from app.services.llm.transport import extract_json_object

logger = logging.getLogger("ace.llm_router")


def _clean_hashtags(raw_tags: Any, fallback: list[str], limit: int = 5) -> list[str]:
    if not isinstance(raw_tags, list):
        return fallback[:limit]
    cleaned: list[str] = []
    for t in raw_tags:
        s = re.sub(r"[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ_]", "", str(t or "").lstrip("#").strip())
        if 2 <= len(s) <= 28:
            tag = f"#{s}"
            if tag.lower() not in {c.lower() for c in cleaned}:
                cleaned.append(tag)
        if len(cleaned) >= limit:
            break
    return cleaned or fallback[:limit]


async def optimize_platform_copy_task(
    router: Any,
    *,
    channel: str,
    title: str,
    blocks: list[dict[str, Any]] | None = None,
    context_notes: str = "",
    current_body: str = "",
    keyword: str = "INFO",
    creator_profile: dict[str, Any] | None = None,
    gemini_api_key: str = "",
    openai_api_key: str = "",
    anthropic_api_key: str = "",
    preferred_engine: str = "auto",
) -> dict[str, Any]:
    """Optimize copy for YouTube, Instagram, TikTok, LinkedIn, or X using active LLM + loaded Skills."""
    ch = channel.strip().lower()
    if ch == "linkedin":
        return await polish_linkedin_post_task(
            router,
            title=title,
            body=current_body,
            context_notes=context_notes,
            creator_profile=creator_profile,
            gemini_api_key=gemini_api_key,
            openai_api_key=openai_api_key,
            anthropic_api_key=anthropic_api_key,
            preferred_engine=preferred_engine,
        )

    from app.services.social_connectors import SocialCopyCraftEngine

    creator_name = (creator_profile or {}).get("name") or "Kike Gallego"
    niche = (creator_profile or {}).get("niche") or "IA y automatización para empresas"
    voice = (creator_profile or {}).get("voice_guidelines") or "Directo, claro, humano, español de España, sin clichés ni humo."
    icp = (creator_profile or {}).get("ideal_customer_profile") or "Dueños de pymes y profesionales"

    blocks_summary = "\n".join(
        f"- {b.get('section_label', 'Bloque')}: {str(b.get('audio_voiceover', '')).strip()}"
        for b in (blocks or [])[:6]
        if b.get("audio_voiceover")
    )
    source_material = "\n".join(
        p for p in (context_notes.strip(), blocks_summary, current_body.strip()) if p
    ).strip() or title

    social_pack_md = router.loader._read_markdown("skills_pack/social_copy_multichannel.md").strip()
    skill_section = f"\n\n### SKILL PACK\n{social_pack_md[:2500]}" if social_pack_md else ""

    channel_rules = {
        "youtube": (
            "Canal: YouTube (Shorts / Vídeo). "
            "`title`: título SEO magnético de máximo 58 caracteres (sin clickbait vacío). "
            "`post_body`: descripción optimizada con 2 líneas iniciales de gancho SEO, resumen de 3 puntos clave con valor real, "
            f"y cierre invitando a comentar '{keyword}'. "
            "`hashtags`: lista de 4-5 etiquetas cortas de 1-2 palabras sin espacios."
        ),
        "instagram": (
            "Canal: Instagram Reels. "
            "`title`: titular corto de portada (máximo 55 caracteres, 4-7 palabras de alto impacto). "
            "`post_body`: línea 1 potente (<120 caracteres antes de '...más'), luego 2-3 líneas breves con la idea clave en lenguaje natural (NUNCA pegues etiquetas de guión como 'Gancho Verbal:'), "
            f"y CTA final invitando a comentar '{keyword}' para recibir el recurso por DM. NO incluyas hashtags dentro de post_body. "
            "`hashtags`: lista de 4 hashtags cortos y relevantes."
        ),
        "tiktok": (
            "Canal: TikTok. "
            "`title`: frase exacta de búsqueda TikTok Search SEO (<95 caracteres, lenguaje natural que buscaría el usuario). "
            "`post_body`: caption ágil de 2-3 líneas que genere debate/comentarios (máximo 200 caracteres sin hashtags). "
            "`hashtags`: lista de 3-4 hashtags cortos y limpios (ej: '#IA', '#Pymes', '#Automatizacion')."
        ),
        "x": (
            "Canal: X (Twitter). "
            "`title`: Tweet único independiente de máximo 265 caracteres, directo y con gancho fuerte. "
            "`post_body`: Hilo viral de 4 tweets separados exactamente por '\\n\\n---\\n\\n'. Cada tweet numerado (1/, 2/, 3/, 4/) y de máximo 265 caracteres. "
            "`hashtags`: lista vacía []."
        ),
    }
    rules_txt = channel_rules.get(ch, channel_rules["instagram"])

    system_prompt = (
        "Eres un estratega y copywriter senior en español (España) con política 100% anti-slop.\n"
        f"Autor: {creator_name}. Nicho: {niche}. Audiencia: {icp}. Tono: {voice}.\n"
        f"{rules_txt}\n"
        "PROHIBIDO usar frases cliché como 'En el mundo actual', 'Hoy en día', 'Lleva tu negocio al siguiente nivel', 'Sin lugar a dudas'.\n"
        "Devuelve EXCLUSIVAMENTE un JSON válido con claves exactas: `title`, `post_body`, `hashtags` (lista de strings)."
        f"{skill_section}"
    )
    user_prompt = (
        f"Título del proyecto: {title}\n"
        f"Palabra clave DM: {keyword}\n\n"
        f"Material y guión base:\n{source_material[:3200]}\n\n"
        f"Genera el mejor empaquetado nativo para {ch.upper()}."
    )

    cfg = router._effective_settings()
    eff_anthropic = anthropic_api_key.strip() or (cfg.get("anthropic_api_key") or "").strip()
    eff_gemini = gemini_api_key.strip() or (cfg.get("gemini_api_key") or "").strip()
    eff_openai = openai_api_key.strip()
    pref = (preferred_engine or "auto").strip().lower()

    default_tags = SocialCopyCraftEngine._extract_dynamic_hashtags(title, source_material)[:4]

    def _format(parsed: dict[str, Any], engine_label: str) -> dict[str, Any]:
        return {
            "channel": channel,
            "title": str(parsed.get("title") or title).strip()[:140],
            "post_body": str(parsed["post_body"]).strip(),
            "hashtags": _clean_hashtags(parsed.get("hashtags"), default_tags, limit=5),
            "engine": engine_label,
            "used_ai_llm": True,
        }

    async def _try_ollama() -> dict[str, Any] | None:
        try:
            probe = await router.probe_ollama(cfg["ollama_base_url"])
            if not probe["reachable"]:
                return None
            models = probe.get("models") or []
            model_name = router._pick_installed_chat_model(
                cfg.get("ollama_model") or (models[0] if models else ""),
                models,
            )
            if not model_name:
                return None
            raw = await router._ollama_chat_stream(
                base_url=cfg["ollama_base_url"].rstrip("/"),
                api_key=cfg["ollama_api_key"],
                model_name=model_name,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.55,
            )
            parsed = extract_json_object(raw) if raw else None
            if parsed and parsed.get("post_body"):
                return _format(parsed, f"Ollama ({model_name})")
        except Exception as exc:
            logger.warning("Ollama optimize_platform_copy (%s) failed: %s", ch, sanitize_upstream_error(exc))
        return None

    async def _try_gemini() -> dict[str, Any] | None:
        if not eff_gemini:
            return None
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
                    headers={"x-goog-api-key": eff_gemini},
                    json={
                        "systemInstruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"parts": [{"text": user_prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.65},
                    },
                )
                if resp.status_code == 200:
                    cands = resp.json().get("candidates") or []
                    txt = (((cands[0].get("content") or {}).get("parts") or [{}])[0]).get("text") or "" if cands else ""
                    parsed = extract_json_object(txt) if txt else None
                    if parsed and parsed.get("post_body"):
                        return _format(parsed, "Google Gemini 2.5 Flash")
        except Exception as exc:
            logger.warning("Gemini optimize_platform_copy (%s) failed: %s", ch, sanitize_upstream_error(exc))
        return None

    async def _try_openai() -> dict[str, Any] | None:
        if not eff_openai:
            return None
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {eff_openai}"},
                    json={
                        "model": "gpt-4o-mini",
                        "response_format": {"type": "json_object"},
                        "temperature": 0.65,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                )
                if resp.status_code == 200:
                    txt = resp.json()["choices"][0]["message"]["content"]
                    parsed = extract_json_object(txt) if txt else None
                    if parsed and parsed.get("post_body"):
                        return _format(parsed, "OpenAI GPT-4o-mini")
        except Exception as exc:
            logger.warning("OpenAI optimize_platform_copy (%s) failed: %s", ch, sanitize_upstream_error(exc))
        return None

    async def _try_anthropic() -> dict[str, Any] | None:
        if not eff_anthropic:
            return None
        model_name = cfg.get("anthropic_model") or "claude-sonnet-4-20250514"
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": eff_anthropic,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model_name,
                        "max_tokens": 1400,
                        "temperature": 0.65,
                        "system": system_prompt,
                        "messages": [{"role": "user", "content": user_prompt}],
                    },
                )
                if resp.status_code == 200:
                    cblocks = resp.json().get("content", [])
                    txt = "".join(b.get("text", "") for b in cblocks if isinstance(b, dict) and b.get("type") == "text")
                    parsed = extract_json_object(txt) if txt else None
                    if parsed and parsed.get("post_body"):
                        return _format(parsed, f"Anthropic ({model_name})")
        except Exception as exc:
            logger.warning("Anthropic optimize_platform_copy (%s) failed: %s", ch, sanitize_upstream_error(exc))
        return None

    engine_order = {
        "ollama": [_try_ollama, _try_gemini, _try_anthropic, _try_openai],
        "gemini": [_try_gemini, _try_ollama, _try_anthropic, _try_openai],
        "anthropic": [_try_anthropic, _try_gemini, _try_ollama, _try_openai],
        "openai": [_try_openai, _try_gemini, _try_ollama, _try_anthropic],
    }.get(pref, [_try_gemini, _try_ollama, _try_anthropic, _try_openai])

    for fn in engine_order:
        res = await fn()
        if res is not None:
            return res

    # Clean deterministic fallback (zero slop, natural Spanish)
    clean_title = SocialCopyCraftEngine._clean_context_paragraph(title) if title else title
    first_voice = ""
    for b in (blocks or []):
        v = str(b.get("audio_voiceover") or "").strip()
        if v:
            first_voice = v
            break
    if ch == "youtube":
        return {
            "channel": channel,
            "title": clean_title[:58],
            "post_body": (
                f"{first_voice or clean_title}\n\n"
                f"En este vídeo ves el sistema paso a paso aplicado a {clean_title}.\n\n"
                f"💬 Comenta \"{keyword}\" y te paso el recurso completo."
            ).strip(),
            "hashtags": default_tags,
            "engine": "Editor Determinista KigalContent",
            "used_ai_llm": False,
        }
    if ch == "tiktok":
        return {
            "channel": channel,
            "title": f"{clean_title[:85]}",
            "post_body": f"{first_voice[:140] or clean_title} ¿Cómo lo resolverías tú hoy?",
            "hashtags": default_tags[:4],
            "engine": "Editor Determinista KigalContent",
            "used_ai_llm": False,
        }
    if ch == "x":
        tweet1 = f"1/ {clean_title[:220]}"
        tweet2 = f"2/ {(first_voice or context_notes or clean_title)[:255]}"
        tweet3 = f"3/ Si quieres el esquema completo, comenta \"{keyword}\" abajo."
        return {
            "channel": channel,
            "title": f"{clean_title[:180]}\n\nComenta \"{keyword}\" y te envío el recurso.",
            "post_body": f"{tweet1}\n\n---\n\n{tweet2}\n\n---\n\n{tweet3}",
            "hashtags": [],
            "engine": "Editor Determinista KigalContent",
            "used_ai_llm": False,
        }
    return {
        "channel": channel,
        "title": clean_title[:55],
        "post_body": (
            f"{first_voice[:118] or clean_title}\n\n"
            f"Aquí tienes el enfoque práctico para aplicarlo sin complicarte.\n\n"
            f"💬 Comenta \"{keyword}\" y te lo envío por privado."
        ),
        "hashtags": default_tags[:4],
        "engine": "Editor Determinista KigalContent",
        "used_ai_llm": False,
    }
