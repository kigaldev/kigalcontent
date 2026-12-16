"""Social Copycrafting, Preflight, Visual Generation, Credentials & Publishing router."""

from __future__ import annotations

import base64
import html
import logging
import os
import textwrap
import uuid
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_creator_profile_row_or_default,
    record_audit,
    upsert_social_credential,
)
from app.api.serializers import serialize_social_post
from app.api.ws import broadcaster
from app.core.config import get_settings
from app.core.crypto import decrypt_secret, mask_secret
from app.core.security import HITLSecurityManager
from app.core.url_safety import sanitize_upstream_error
from app.db.session import get_db
from app.models.entities import ContentProject, SocialCredential, SocialPost
from app.schemas.contracts import (
    ConversionGoal,
    FSMState,
    PreflightCheckResult,
    PrepareVisualPromptRequest,
    SocialChannel,
    SocialCopyGenerateRequest,
    SocialPostResponse,
    SocialPublishExecuteRequest,
)
from app.services.linkedin_ads import LinkedInAdLibraryClient
from app.services.publishing_scheduler import (
    RATE_LIMITED_STATUS,
    channel_pause_message,
    get_channel_pause_until,
    rate_limit_audit_payload,
    register_channel_pause,
    resolve_effective_social_credential,
)
from app.services.skill_llm_router import get_llm_router
from app.services.social_connectors import (
    InstagramApiError,
    MetaGraphConnector,
    SocialCopyCraftEngine,
    SocialRateLimitError,
    get_connector_for_channel,
    validate_preflight,
)
from app.services.zimage_service import generate_image_with_zimage, get_zimage_status

router = APIRouter()
logger = logging.getLogger(__name__)

SUPPORTED_CREDENTIAL_CHANNELS = (
    "youtube",
    "instagram",
    "tiktok",
    "linkedin",
    "linkedin_ads",
    "gemini_nano_banana",
    "openai_gpt_images",
    "anthropic_claude",
    "canva",
    "apify",
    "firecrawl",
    "website_blog",
    "email_brevo",
    "google_business",
)


def _safe_decrypt(raw: str | None) -> str:
    if not raw or not raw.strip():
        return ""
    try:
        return decrypt_secret(raw.strip())
    except ValueError:
        return ""


@router.post("/social/copycraft", response_model=list[SocialPostResponse])
async def generate_social_copy_matrix(
    body: SocialCopyGenerateRequest,
    db: AsyncSession = Depends(get_db),
) -> list[SocialPostResponse]:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    goal = body.conversion_goal or ConversionGoal(project.conversion_goal)
    engine = SocialCopyCraftEngine()
    generated = engine.generate_all_channels(
        headline=body.headline or project.working_title,
        core_value=body.core_value,
        debate_question=body.debate_question,
        thesis_points=body.thesis_points,
        chapters=body.chapters,
        goal=goal,
        context_notes=project.context_notes,
    )

    if project.context_notes and project.context_notes.strip():
        gem_key, _, _, _ = await resolve_effective_social_credential(db, "gemini_nano_banana")
        oai_key, _, _, _ = await resolve_effective_social_credential(db, "openai_gpt_images")
        anth_key, _, _, _ = await resolve_effective_social_credential(db, "anthropic_claude")
        prof_row, prof_dict = await get_creator_profile_row_or_default(db)
        polished = await get_llm_router().polish_linkedin_post(
            title=body.headline or project.working_title,
            context_notes=project.context_notes,
            creator_profile=prof_dict if prof_row is not None else None,
            gemini_api_key=gem_key,
            openai_api_key=oai_key,
            anthropic_api_key=anth_key,
        )
        for item in generated:
            if item.get("channel") == SocialChannel.LINKEDIN.value:
                item["title"] = polished["hook"]
                item["post_body"] = polished["post_body"]
                if polished.get("first_comment"):
                    item["first_comment"] = polished["first_comment"]
                if polished.get("hashtags"):
                    item["hashtags"] = polished["hashtags"]

    existing = (await db.execute(select(SocialPost).where(SocialPost.project_id == project.id))).scalars().all()
    for e in existing:
        if e.publish_status != "PUBLISHED":
            await db.delete(e)
    await db.flush()

    created_posts: list[SocialPost] = []
    for item in generated:
        ch = SocialChannel(item["channel"])
        pf = validate_preflight(ch, item)
        sp = SocialPost(
            project_id=project.id,
            channel=item["channel"],
            title=item.get("title"),
            post_body=item["post_body"],
            first_comment=item.get("first_comment"),
            hashtags=item.get("hashtags", []),
            metadata_payload=item.get("metadata_payload", {}),
            preflight_warnings=pf.warnings + pf.blocking_errors,
            preflight_passed=pf.passed,
            publish_status="READY_FOR_HITL",
        )
        db.add(sp)
        created_posts.append(sp)

    await db.commit()
    for sp in created_posts:
        await db.refresh(sp)
    return [serialize_social_post(sp, project) for sp in created_posts]


@router.post("/social/preflight", response_model=PreflightCheckResult)
async def check_social_preflight(channel: SocialChannel, payload: dict[str, Any]) -> PreflightCheckResult:
    return validate_preflight(channel, payload)


@router.put("/social/posts/{post_id}", response_model=SocialPostResponse)
async def update_social_post(
    post_id: uuid.UUID,
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> SocialPostResponse:
    post = (await db.execute(select(SocialPost).where(SocialPost.id == post_id))).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Social post not found.")

    if "title" in payload:
        post.title = payload["title"]
    if "post_body" in payload:
        post.post_body = payload["post_body"]
    if "first_comment" in payload:
        post.first_comment = payload["first_comment"]
    if "hashtags" in payload:
        post.hashtags = payload["hashtags"]
    if "metadata_payload" in payload and isinstance(payload["metadata_payload"], dict):
        merged_meta = dict(post.metadata_payload or {})
        merged_meta.update(payload["metadata_payload"])
        post.metadata_payload = merged_meta

    pf = validate_preflight(
        SocialChannel(post.channel),
        {
            "title": post.title,
            "post_body": post.post_body,
            "first_comment": post.first_comment,
            "hashtags": post.hashtags,
        },
    )
    post.preflight_warnings = pf.warnings + pf.blocking_errors
    post.preflight_passed = pf.passed
    await db.commit()
    await db.refresh(post)
    return serialize_social_post(post)


@router.post("/social/polish-linkedin")
async def polish_linkedin_draft_endpoint(
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Rewrite and polish a LinkedIn post using Gemini, OpenAI, Claude/Ollama, or Spanish Editorial Rewriter."""
    title = str(payload.get("title") or "").strip()
    body = str(payload.get("body") or "").strip()
    context_notes = str(payload.get("context_notes") or "").strip()
    project_id = payload.get("project_id")

    if project_id and (not context_notes or not title):
        try:
            proj = (
                await db.execute(select(ContentProject).where(ContentProject.id == uuid.UUID(str(project_id))))
            ).scalar_one_or_none()
            if proj:
                if not title:
                    title = proj.working_title
                if not context_notes and proj.context_notes:
                    context_notes = proj.context_notes
        except ValueError:
            pass

    if not (title or body or context_notes):
        raise HTTPException(status_code=400, detail="Envía un título, borrador o contexto para pulir con IA.")

    gem_key, _, _, _ = await resolve_effective_social_credential(db, "gemini_nano_banana")
    oai_key, _, _, _ = await resolve_effective_social_credential(db, "openai_gpt_images")
    anth_key, _, _, _ = await resolve_effective_social_credential(db, "anthropic_claude")
    preferred_engine = str(payload.get("preferred_engine") or "auto").strip().lower()
    prof_row, prof_dict = await get_creator_profile_row_or_default(db)

    return await get_llm_router().polish_linkedin_post(
        title=title,
        body=body,
        context_notes=context_notes,
        creator_profile=prof_dict if prof_row is not None else None,
        gemini_api_key=gem_key,
        openai_api_key=oai_key,
        anthropic_api_key=anth_key,
        preferred_engine=preferred_engine,
    )


@router.post("/social/optimize-copy")
async def optimize_social_copy_endpoint(
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Optimize native copy/SEO/hooks for YouTube, Instagram, TikTok, LinkedIn, or X using active LLM + Skills."""
    channel = str(payload.get("channel") or "Instagram").strip()
    title = str(payload.get("title") or "").strip()
    current_body = str(payload.get("body") or "").strip()
    context_notes = str(payload.get("context_notes") or "").strip()
    keyword = str(payload.get("keyword") or "INFO").strip()
    blocks = payload.get("blocks") if isinstance(payload.get("blocks"), list) else []
    project_id = payload.get("project_id")

    if project_id and (not context_notes or not title):
        try:
            proj = (
                await db.execute(select(ContentProject).where(ContentProject.id == uuid.UUID(str(project_id))))
            ).scalar_one_or_none()
            if proj:
                if not title:
                    title = proj.working_title
                if not context_notes and proj.context_notes:
                    context_notes = proj.context_notes
        except ValueError:
            pass

    if not (title or current_body or context_notes or blocks):
        raise HTTPException(status_code=400, detail="Envía un título, guión o contexto para optimizar con IA.")

    gem_key, _, _, _ = await resolve_effective_social_credential(db, "gemini_nano_banana")
    oai_key, _, _, _ = await resolve_effective_social_credential(db, "openai_gpt_images")
    anth_key, _, _, _ = await resolve_effective_social_credential(db, "anthropic_claude")
    preferred_engine = str(payload.get("preferred_engine") or "auto").strip().lower()
    prof_row, prof_dict = await get_creator_profile_row_or_default(db)

    return await get_llm_router().optimize_platform_copy(
        channel=channel,
        title=title,
        blocks=blocks,
        context_notes=context_notes,
        current_body=current_body,
        keyword=keyword,
        creator_profile=prof_dict if prof_row is not None else None,
        gemini_api_key=gem_key,
        openai_api_key=oai_key,
        anthropic_api_key=anth_key,
        preferred_engine=preferred_engine,
    )


@router.post("/social/prepare-visual-prompt")
async def prepare_social_visual_prompt_endpoint(
    body: PrepareVisualPromptRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Prepare single or carousel-plan visual prompts tailored to Z-Image-Turbo, Nano Banana, or GPT Images."""
    llm_router = get_llm_router()
    await llm_router.sync_from_db(db)
    creator_row, profile_dict = await get_creator_profile_row_or_default(db)
    return await llm_router.prepare_visual_prompts(
        title=body.title,
        body=body.body,
        channel=body.channel,
        visual_type=body.visual_type,
        provider=body.provider,
        mode=body.mode,
        user_idea=body.user_idea,
        slide_count=body.slide_count,
        creator_profile=profile_dict if creator_row is not None else None,
    )


@router.post("/social/generate-visual")
async def generate_social_visual(
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """
    Generate an infographic or editorial image for LinkedIn / social posts.
    Supports Z-Image-Turbo (MiniPC GPU), Nano Banana (Gemini Imagen), GPT Images (OpenAI), or local SVG rendering.
    """
    title = str(payload.get("title") or "KigalContent").strip()
    body = str(payload.get("body") or "").strip()
    channel = str(payload.get("channel") or "LinkedIn").strip() or "LinkedIn"
    visual_type = str(payload.get("visual_type") or "INFOGRAPHIC").upper()
    provider = str(payload.get("provider") or "svg_local").lower()
    custom_prompt = str(payload.get("prompt") or "").strip()
    auto_enhance_prompt = bool(payload.get("auto_enhance_prompt", False))
    user_idea = str(payload.get("user_idea") or "").strip() or None

    _, profile_dict = await get_creator_profile_row_or_default(db)
    author_name = str(payload.get("author_name") or profile_dict.get("name") or "Kike Gallego")

    raw_paras = [p.strip() for p in body.split("\n") if p.strip() and not p.strip().startswith("#")]
    key_points = [p[:115] + ("…" if len(p) > 115 else "") for p in raw_paras[:4]]
    if not key_points:
        key_points = ["Contenido diseñado desde el editor de KigalContent Studio."]

    llm_router = get_llm_router()
    if custom_prompt:
        ai_prompt = custom_prompt
    elif auto_enhance_prompt:
        await llm_router.sync_from_db(db)
        prepared = await llm_router.prepare_visual_prompts(
            title=title,
            body=body,
            channel=channel,
            visual_type=visual_type,
            provider=provider,
            mode="single",
            user_idea=user_idea,
            creator_profile=profile_dict,
        )
        ai_prompt = str(prepared.get("prompt") or "").strip()
    elif provider == "z_image":
        ai_prompt = llm_router.build_provider_visual_prompt(
            headline=title[:120],
            subtext="; ".join(key_points[:2]),
            channel=channel,
            visual_type=visual_type,
            provider="z_image",
            role="HOOK_COVER",
            slide_number=1,
            total_slides=1,
            user_idea=user_idea,
        )
    else:
        ai_prompt = (
            f"Editorial minimalist {visual_type.lower()} for {channel} in Spanish, dark obsidian #070B14 & cyan #22D3EE Pro Studio aesthetic, "
            f"clean typography, topic: '{title[:120]}'. Key concepts: {'; '.join(key_points[:3])}. "
            f"No gibberish text, crisp modern geometric layout, 4:5 portrait."
        )

    image_url: str | None = None
    used_provider = "svg_local"
    provider_note = "Infografía vectorial generada al instante desde el texto de tu publicación."

    openai_key, _, _, _ = await resolve_effective_social_credential(db, "openai_gpt_images")
    gemini_key, _, _, _ = await resolve_effective_social_credential(db, "gemini_nano_banana")

    if provider == "z_image":
        llm_cfg = llm_router._effective_settings()
        default_w = 768
        default_h = 960 if visual_type in ("INFOGRAPHIC", "CAROUSEL") else 768
        req_w = int(payload.get("width") or default_w)
        req_h = int(payload.get("height") or default_h)
        req_steps = int(payload.get("steps") or 8)
        req_seed = int(payload.get("seed") if payload.get("seed") is not None else -1)
        try:
            z_res = await generate_image_with_zimage(
                prompt=ai_prompt,
                width=req_w,
                height=req_h,
                steps=req_steps,
                seed=req_seed,
                ollama_base_url=str(llm_cfg.get("ollama_base_url") or ""),
                ollama_api_key=str(llm_cfg.get("ollama_api_key") or ""),
            )
            image_url = z_res["image_url"]
            used_provider = "z_image"
            secs = z_res.get("elapsed_seconds")
            secs_txt = f" en {secs}s" if secs is not None else ""
            mode_txt = "GPU local del MiniPC" if z_res.get("mode") == "local_gpu" else "túnel GPU MiniPC"
            provider_note = (
                f"✅ Imagen {z_res.get('width', req_w)}×{z_res.get('height', req_h)} generada con "
                f"Z-Image-Turbo ({mode_txt}{secs_txt} · 0,00 €)."
            )
        except Exception as exc:
            err_msg = sanitize_upstream_error(exc)
            logger.warning("Z-Image fallback to SVG: %s", err_msg)
            provider_note = f"⚠️ Error con Z-Image-Turbo ({err_msg}). Se generó infografía SVG nativa como respaldo."

    if not image_url and provider == "gpt_images":
        if not openai_key:
            provider_note = (
                "⚠️ No tienes guardada tu API Key de GPT Images (OpenAI). "
                "Añádela en 'Configurar API Keys' aquí mismo o en Conexiones Oficiales. "
                "Mientras tanto, hemos generado la infografía SVG nativa."
            )
        else:
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    for model_name, req_json in (
                        ("gpt-image-1", {"model": "gpt-image-1", "prompt": ai_prompt, "size": "1024x1024", "n": 1}),
                        ("dall-e-3", {"model": "dall-e-3", "prompt": ai_prompt, "size": "1024x1024", "n": 1}),
                    ):
                        resp = await client.post(
                            "https://api.openai.com/v1/images/generations",
                            headers={"Authorization": f"Bearer {openai_key}"},
                            json=req_json,
                        )
                        if resp.status_code == 200:
                            item = resp.json()["data"][0]
                            if item.get("b64_json"):
                                image_url = f"data:image/png;base64,{item['b64_json']}"
                            elif item.get("url"):
                                image_url = item["url"]
                            if image_url:
                                used_provider = "gpt_images"
                                provider_note = f"✅ Imagen generada en vivo con GPT Images ({model_name})."
                                break
                    if not image_url:
                        provider_note = (
                            "⚠️ OpenAI no pudo generar la imagen con la clave actual (revisa saldo/permisos en platform.openai.com). "
                            "Se generó infografía SVG nativa como respaldo."
                        )
            except Exception as exc:
                err_msg = sanitize_upstream_error(exc)
                logger.warning("GPT Images fallback to SVG: %s", err_msg)
                provider_note = f"⚠️ Error conectando con GPT Images ({err_msg}). Se generó infografía SVG nativa."

    if not image_url and provider == "nano_banana":
        if not gemini_key:
            provider_note = (
                "⚠️ No tienes guardada tu API Key de Nano Banana (Google Gemini). "
                "Añádela en 'Configurar API Keys' aquí mismo o en Conexiones Oficiales. "
                "Mientras tanto, hemos generado la infografía SVG nativa."
            )
        else:
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    nb_resp = await client.post(
                        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent",
                        headers={"x-goog-api-key": gemini_key},
                        json={
                            "contents": [{"parts": [{"text": ai_prompt}]}],
                            "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]},
                        },
                    )
                    if nb_resp.status_code == 200:
                        parts = (
                            nb_resp.json()
                            .get("candidates", [{}])[0]
                            .get("content", {})
                            .get("parts", [])
                        )
                        for part in parts:
                            inline = part.get("inlineData") or part.get("inline_data")
                            if isinstance(inline, dict) and inline.get("data"):
                                mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                                image_url = f"data:{mime};base64,{inline['data']}"
                                used_provider = "nano_banana"
                                provider_note = "✅ Imagen generada en vivo con Nano Banana (Gemini 2.5 Flash Image)."
                                break

                    if not image_url:
                        im_resp = await client.post(
                            "https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict",
                            headers={"x-goog-api-key": gemini_key},
                            json={"instances": [{"prompt": ai_prompt}], "parameters": {"sampleCount": 1, "aspectRatio": "3:4"}},
                        )
                        if im_resp.status_code == 200:
                            preds = im_resp.json().get("predictions", [])
                            if preds and preds[0].get("bytesBase64Encoded"):
                                image_url = f"data:image/png;base64,{preds[0]['bytesBase64Encoded']}"
                                used_provider = "nano_banana"
                                provider_note = "✅ Imagen generada en vivo con Nano Banana (Google Imagen 3)."

                    if not image_url:
                        provider_note = (
                            "⚠️ Google Gemini no devolvió imagen con la clave actual (verifica que tu API Key tenga habilitada la generación de imágenes en Google AI Studio). "
                            "Se generó infografía SVG nativa como respaldo."
                        )
            except Exception as exc:
                err_msg = sanitize_upstream_error(exc)
                logger.warning("Nano Banana fallback to SVG: %s", err_msg)
                provider_note = f"⚠️ Error conectando con Nano Banana ({err_msg}). Se generó infografía SVG nativa."

    if not image_url:
        wrapped_title = textwrap.wrap(title, width=32)[:3]
        title_svg = "".join(
            f'<text x="80" y="{210 + i * 56}" fill="#f8fafc" font-family="Inter, system-ui, sans-serif" font-size="44" font-weight="800">{html.escape(line)}</text>'
            for i, line in enumerate(wrapped_title)
        )
        cards_svg = ""
        start_y = 420
        for idx, pt in enumerate(key_points[:4]):
            cy = start_y + idx * 195
            lines = textwrap.wrap(pt, width=48)[:3]
            lines_svg = "".join(
                f'<text x="155" y="{cy + 62 + li * 34}" fill="#cbd5e1" font-family="Inter, system-ui, sans-serif" font-size="25" font-weight="500">{html.escape(l)}</text>'
                for li, l in enumerate(lines)
            )
            cards_svg += f"""
            <rect x="75" y="{cy}" width="930" height="165" rx="18" fill="#0d1526" stroke="#1e293b" stroke-width="2"/>
            <circle cx="115" cy="{cy + 58}" r="20" fill="#06b6d4" fill-opacity="0.18" stroke="#22d3ee" stroke-width="2"/>
            <text x="115" y="{cy + 66}" text-anchor="middle" fill="#22d3ee" font-family="monospace" font-size="20" font-weight="700">0{idx + 1}</text>
            {lines_svg}
            """

        svg_doc = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#040711"/>
              <stop offset="100%" stop-color="#0b1326"/>
            </linearGradient>
          </defs>
          <rect width="1080" height="1350" fill="url(#bg)"/>
          <rect x="75" y="90" width="240" height="38" rx="19" fill="#0891b2" fill-opacity="0.2" stroke="#22d3ee" stroke-opacity="0.5"/>
          <text x="195" y="116" text-anchor="middle" fill="#67e8f9" font-family="monospace" font-size="18" font-weight="700">{html.escape(visual_type)}</text>
          {title_svg}
          <line x1="80" y1="385" x2="260" y2="385" stroke="#22d3ee" stroke-width="4" stroke-linecap="round"/>
          {cards_svg}
          <text x="80" y="1280" fill="#94a3b8" font-family="Inter, system-ui, sans-serif" font-size="24" font-weight="600">{html.escape(author_name)}</text>
          <text x="1000" y="1280" text-anchor="end" fill="#22d3ee" font-family="monospace" font-size="20" font-weight="700">KigalContent Studio</text>
        </svg>"""
        b64 = base64.b64encode(svg_doc.encode("utf-8")).decode("ascii")
        image_url = f"data:image/svg+xml;base64,{b64}"

    return {
        "image_url": image_url,
        "provider": used_provider,
        "visual_type": visual_type,
        "prompt": ai_prompt,
        "note": provider_note,
    }


@router.get("/social/credentials")
async def list_social_credentials(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """List connection status (masked) for social networks and visual/AI engines."""
    settings = get_settings()
    db_rows = {
        r.channel.lower(): r
        for r in (await db.execute(select(SocialCredential))).scalars().all()
    }
    env_map: dict[str, tuple[str, str]] = {
        "youtube": (settings.youtube_access_token, ""),
        "instagram": (settings.instagram_access_token, ""),
        "tiktok": (settings.tiktok_access_token, ""),
        "linkedin": (settings.linkedin_access_token, settings.linkedin_person_urn),
        "gemini_nano_banana": (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "", ""),
        "openai_gpt_images": (os.environ.get("OPENAI_API_KEY") or "", ""),
        "anthropic_claude": (settings.anthropic_api_key or os.environ.get("ANTHROPIC_API_KEY") or "", ""),
        "canva": (os.environ.get("CANVA_ACCESS_TOKEN") or "", ""),
        "apify": (os.environ.get("APIFY_API_TOKEN") or "", ""),
        "firecrawl": (settings.firecrawl_api_key or os.environ.get("FIRECRAWL_API_KEY") or "", ""),
        "website_blog": (os.environ.get("WEBSITE_BLOG_TOKEN") or "", os.environ.get("WEBSITE_BLOG_TARGET") or ""),
        "email_brevo": (os.environ.get("BREVO_API_KEY") or "", os.environ.get("BREVO_LIST_ID") or ""),
        "google_business": (os.environ.get("GOOGLE_BUSINESS_TOKEN") or "", os.environ.get("GOOGLE_BUSINESS_TARGET") or ""),
    }

    result: dict[str, Any] = {}
    for ch in SUPPORTED_CREDENTIAL_CHANNELS:
        token = ""
        urn = ""
        source = "none"
        account_name: str | None = None

        if ch == "linkedin_ads":
            ads_row = db_rows.get("linkedin_ads")
            li_row = db_rows.get("linkedin")
            ads_tok = _safe_decrypt(ads_row.access_token if ads_row else None)
            li_tok = _safe_decrypt(li_row.access_token if li_row else None)
            env_li = settings.linkedin_access_token
            if ads_tok:
                token = ads_tok
                urn = (ads_row.person_urn or settings.linkedin_person_urn or "").strip() if ads_row else ""
                source = "database"
                account_name = ads_row.account_name if ads_row else None
            elif li_tok:
                token = li_tok
                urn = (li_row.person_urn or settings.linkedin_person_urn or "").strip() if li_row else ""
                source = "database_linkedin"
                account_name = li_row.account_name if li_row else None
            elif env_li and env_li.strip() and not env_li.startswith("test_"):
                token = env_li.strip()
                urn = (settings.linkedin_person_urn or "").strip()
                source = "env"
        else:
            row = db_rows.get(ch)
            row_tok = _safe_decrypt(row.access_token if row else None)
            env_tok, env_urn = env_map.get(ch, ("", ""))
            if row_tok:
                token = row_tok
                urn = ((row.person_urn if row else None) or env_urn or "").strip()
                source = "database"
                account_name = row.account_name if row else None
            elif env_tok and env_tok.strip() and not env_tok.startswith("test_"):
                token = env_tok.strip()
                urn = (env_urn or "").strip()
                source = "env"
            else:
                urn = (env_urn or "").strip()

        result[ch] = {
            "channel": ch,
            "configured": bool(token),
            "source": source,
            "person_urn": urn if (urn and urn != "urn:li:person:creator-001") else "",
            "account_name": account_name or "",
            "masked_token": mask_secret(token),
        }

    llm_cfg = get_llm_router()._effective_settings()
    z_status = await get_zimage_status(
        ollama_base_url=str(llm_cfg.get("ollama_base_url") or ""),
        ollama_api_key=str(llm_cfg.get("ollama_api_key") or ""),
    )
    result["z_image"] = {
        "channel": "z_image",
        "configured": bool(z_status.get("available")),
        "source": str(z_status.get("mode") or "unavailable"),
        "person_urn": "",
        "account_name": str(z_status.get("model") or "z_image_turbo-Q8_0.gguf"),
        "masked_token": "GPU Local 0 €" if z_status.get("available") else "",
    }
    return {"channels": result}


@router.get("/zimage/status")
async def zimage_status_endpoint() -> dict[str, Any]:
    """Return availability and hardware details for local/tunneled Z-Image-Turbo."""
    llm_cfg = get_llm_router()._effective_settings()
    return await get_zimage_status(
        ollama_base_url=str(llm_cfg.get("ollama_base_url") or ""),
        ollama_api_key=str(llm_cfg.get("ollama_api_key") or ""),
    )


@router.put("/social/credentials")
async def save_social_credential(
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Persist an OAuth2 access token or Visual/AI API key in PostgreSQL (encrypted at rest)."""
    ch = str(payload.get("channel") or "").strip().lower()
    if ch not in SUPPORTED_CREDENTIAL_CHANNELS:
        raise HTTPException(status_code=400, detail="Canal no soportado.")

    token = str(payload.get("access_token") or "").strip()
    person_urn = str(payload.get("person_urn") or "").strip() or None
    account_name = str(payload.get("account_name") or "").strip() or None

    existing = (
        await db.execute(select(SocialCredential).where(SocialCredential.channel == ch))
    ).scalar_one_or_none()

    if existing is not None and token and ch == "instagram" and person_urn is None:
        prev_plain = _safe_decrypt(existing.access_token)
        if token != prev_plain:
            existing.person_urn = None
            existing.account_name = None

    token_arg: str | None = token if token else ("" if existing is None else None)
    row = await upsert_social_credential(
        db,
        ch,
        access_token=token_arg,
        person_urn=person_urn,
        account_name=account_name,
    )

    await db.commit()
    await db.refresh(row)
    return {
        "saved": True,
        "channel": ch,
        "configured": bool(row.access_token),
        "person_urn": row.person_urn or "",
        "account_name": row.account_name or "",
    }


@router.post("/social/credentials/test")
async def test_social_credential(
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Test a social channel OAuth2 token or Visual/AI API key live against the official API."""
    ch = str(payload.get("channel") or "").strip().lower()
    if ch not in SUPPORTED_CREDENTIAL_CHANNELS:
        raise HTTPException(status_code=400, detail="Canal no soportado.")

    provided_token = str(payload.get("access_token") or "").strip()
    provided_urn = str(payload.get("person_urn") or "").strip()

    saved_token, saved_urn, saved_source, saved_account = await resolve_effective_social_credential(db, ch)
    token = provided_token or saved_token
    if not token:
        return {
            "ok": False,
            "channel": ch,
            "message": f"No hay ninguna clave/token de {ch} guardada ni introducida. Pégala y pulsa Guardar.",
        }

    if ch == "apify":
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://api.apify.com/v2/users/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            if r.status_code == 200:
                u_data = r.json().get("data") or {}
                uname = str(u_data.get("username") or u_data.get("email") or "Apify Account")
                acct = f"Apify (@{uname})"
                await upsert_social_credential(db, ch, access_token=token, account_name=acct)
                await db.commit()
                return {
                    "ok": True,
                    "channel": ch,
                    "account_name": acct,
                    "message": f"✅ API Token de Apify verificado (@{uname}) y guardado. El Radar Diario de Reels Virales (Flujo 06) ya está listo.",
                }
            return {
                "ok": False,
                "channel": ch,
                "message": f"Apify rechazó el token (HTTP {r.status_code}). Cópialo desde console.apify.com/settings/integrations.",
            }

    if ch == "gemini_nano_banana":
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://generativelanguage.googleapis.com/v1beta/models",
                headers={"x-goog-api-key": token},
            )
            if r.status_code == 200:
                await upsert_social_credential(db, ch, access_token=token, account_name="Google Gemini API")
                await db.commit()
                return {
                    "ok": True,
                    "channel": ch,
                    "account_name": "Google Gemini API",
                    "message": "✅ API Key de Nano Banana (Google Gemini) verificada y guardada. Activa para imágenes, infografías y redacción IA.",
                }
            return {
                "ok": False,
                "channel": ch,
                "message": f"Google Gemini rechazó la API Key (HTTP {r.status_code}). Comprueba tu clave en aistudio.google.com/apikey.",
            }

    if ch == "openai_gpt_images":
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://api.openai.com/v1/models",
                headers={"Authorization": f"Bearer {token}"},
            )
            if r.status_code == 200:
                await upsert_social_credential(db, ch, access_token=token, account_name="OpenAI API")
                await db.commit()
                return {
                    "ok": True,
                    "channel": ch,
                    "account_name": "OpenAI API",
                    "message": "✅ API Key de GPT Images (OpenAI) verificada y guardada. Activa para imágenes y redacción IA.",
                }
            return {
                "ok": False,
                "channel": ch,
                "message": f"OpenAI rechazó la API Key (HTTP {r.status_code}). Comprueba tu clave en platform.openai.com/api-keys.",
            }

    if ch == "anthropic_claude":
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://api.anthropic.com/v1/models",
                headers={
                    "x-api-key": token,
                    "anthropic-version": "2023-06-01",
                },
            )
            if r.status_code == 200:
                await upsert_social_credential(db, ch, access_token=token, account_name="Anthropic Claude API")
                await db.commit()
                return {
                    "ok": True,
                    "channel": ch,
                    "account_name": "Anthropic Claude API",
                    "message": "✅ API Key de Anthropic (Claude) verificada y guardada. Activa para redacción y pulido IA de LinkedIn.",
                }
            return {
                "ok": False,
                "channel": ch,
                "message": f"Anthropic rechazó la API Key (HTTP {r.status_code}). Comprueba tu clave en console.anthropic.com/settings/keys.",
            }

    if ch == "canva":
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://api.canva.com/rest/v1/users/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            if r.status_code == 200:
                profile_data = r.json()
                cname = (
                    profile_data.get("team_user", {}).get("display_name")
                    or profile_data.get("display_name")
                    or "Cuenta Canva Connect"
                )
                await upsert_social_credential(db, ch, access_token=token, account_name=cname)
                await db.commit()
                return {
                    "ok": True,
                    "channel": ch,
                    "account_name": cname,
                    "message": f"✅ Canva Connect verificado y guardado ({cname}).",
                }
            return {
                "ok": False,
                "channel": ch,
                "message": f"Canva Connect rechazó el token (HTTP {r.status_code}). Genera un token OAuth válido en canva.dev.",
            }

    if ch == "linkedin_ads":
        status_res = await LinkedInAdLibraryClient().check_status(
            token,
            token_source="input" if provided_token else saved_source,
            account_name=saved_account or "",
        )
        if status_res.live_verified:
            await upsert_social_credential(db, "linkedin_ads", access_token=token)
            await db.commit()
        return {
            "ok": status_res.live_verified,
            "channel": "linkedin_ads",
            "live_verified": status_res.live_verified,
            "api_version_used": status_res.api_version_used,
            "status_code": status_res.status_code,
            "needs_token_refresh": status_res.needs_token_refresh,
            "message": status_res.message,
        }

    if ch == "instagram":
        try:
            me = await MetaGraphConnector(token).fetch_profile()
        except InstagramApiError as exc:
            return {"ok": False, "channel": "instagram", "status_code": exc.http_status, "message": sanitize_upstream_error(exc, 250)}
        except httpx.HTTPError as exc:
            return {
                "ok": False,
                "channel": "instagram",
                "message": f"No se pudo contactar con graph.instagram.com ({type(exc).__name__}).",
            }
        username = str(me.get("username") or "").strip()
        ig_user_id = str(me.get("user_id") or "").strip()
        if not username or not ig_user_id:
            return {
                "ok": False,
                "channel": "instagram",
                "message": "Instagram respondió sin user_id/username: revisa que el token sea de Instagram Login.",
            }
        await upsert_social_credential(
            db,
            "instagram",
            access_token=token,
            person_urn=ig_user_id,
            account_name=f"@{username}",
        )
        await db.commit()
        return {
            "ok": True,
            "channel": "instagram",
            "account_name": f"@{username}",
            "ig_user_id": ig_user_id,
            "message": f"✅ Conectado con Instagram como @{username}. Token guardado en el servidor.",
        }

    if ch == "linkedin":
        async with httpx.AsyncClient(timeout=15.0) as client:
            resolved_urn = provided_urn or (saved_urn if saved_urn != "urn:li:person:creator-001" else "")
            account_name = ""

            r_ui = await client.get(
                "https://api.linkedin.com/v2/userinfo",
                headers={"Authorization": f"Bearer {token}"},
            )
            if r_ui.status_code == 200:
                data = r_ui.json()
                sub = data.get("sub")
                if sub:
                    resolved_urn = f"urn:li:person:{sub}"
                account_name = data.get("name") or data.get("email") or ""
            else:
                r_me = await client.get(
                    "https://api.linkedin.com/v2/me",
                    headers={"Authorization": f"Bearer {token}"},
                )
                if r_me.status_code == 200:
                    data = r_me.json()
                    lid = data.get("id")
                    if lid:
                        resolved_urn = f"urn:li:person:{lid}"
                    first = data.get("localizedFirstName", "")
                    last = data.get("localizedLastName", "")
                    account_name = f"{first} {last}".strip()
                else:
                    return {
                        "ok": False,
                        "channel": "linkedin",
                        "status_code": r_ui.status_code,
                        "message": (
                            f"LinkedIn rechazó el token (HTTP {r_ui.status_code}). "
                            f"Comprueba que no esté caducado y tenga los permisos 'openid', 'profile' y 'w_member_social'. "
                            f"Detalle: {sanitize_upstream_error(r_ui.text, 200)}"
                        ),
                    }

            await upsert_social_credential(
                db,
                "linkedin",
                access_token=token,
                person_urn=resolved_urn or None,
                account_name=account_name or None,
            )
            await db.commit()

            return {
                "ok": True,
                "channel": "linkedin",
                "account_name": account_name,
                "person_urn": resolved_urn,
                "message": f"✅ Conectado en vivo con LinkedIn ({account_name or 'Cuenta verificada'} · {resolved_urn}). Token guardado en el servidor.",
            }

    return {
        "ok": True,
        "channel": ch,
        "message": f"Token de {ch.capitalize()} recibido. Pulsa Guardar Token para persistirlo en el servidor.",
    }


@router.post("/social/publish")
async def execute_social_publish(
    body: SocialPublishExecuteRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    posts = (
        await db.execute(
            select(SocialPost)
            .where(SocialPost.project_id == project.id)
            .order_by(SocialPost.created_at.asc())
        )
    ).scalars().all()

    post_by_channel: dict[str, SocialPost] = {}
    for p in posts:
        existing = post_by_channel.get(p.channel)
        if existing is None:
            post_by_channel[p.channel] = p
            continue
        p_meta = p.metadata_payload or {}
        e_meta = existing.metadata_payload or {}
        p_has_media = bool(p_meta.get("media_urls") or p_meta.get("media_url") or p_meta.get("visual_asset_url"))
        e_has_media = bool(e_meta.get("media_urls") or e_meta.get("media_url") or e_meta.get("visual_asset_url"))
        if p_has_media and not e_has_media:
            post_by_channel[p.channel] = p
        elif p_has_media == e_has_media:
            post_by_channel[p.channel] = p

    if body.social_post_id is not None:
        explicit_post = (
            await db.execute(select(SocialPost).where(SocialPost.id == body.social_post_id))
        ).scalar_one_or_none()
        if explicit_post is not None and explicit_post.project_id == project.id:
            post_by_channel[explicit_post.channel] = explicit_post

    missing = [ch.value for ch in body.channels if ch.value not in post_by_channel]
    if missing:
        raise HTTPException(status_code=404, detail=f"No prepared post found for {', '.join(missing)}.")
    ip_addr = request.client.host if request.client else "127.0.0.1"
    sec_mgr = HITLSecurityManager()

    results: list[dict[str, Any]] = []
    max_retry_after = 0
    for ch in body.channels:
        sp = post_by_channel[ch.value]
        if sp.publish_status == "PUBLISHED":
            results.append(
                {
                    "status": "PUBLISHED",
                    "already_published": True,
                    "channel": ch.value,
                    "external_platform_id": sp.external_platform_id,
                    "canonical_url": sp.canonical_url,
                }
            )
            continue

        paused_until = await get_channel_pause_until(db, ch.value)
        if paused_until is not None:
            retry_after = max(1, int((paused_until - datetime.now(timezone.utc)).total_seconds()))
            max_retry_after = max(max_retry_after, retry_after)
            results.append(
                {
                    "status": RATE_LIMITED_STATUS,
                    "channel": ch.value,
                    "error": channel_pause_message(ch.value, paused_until),
                    "retry_after": retry_after,
                }
            )
            continue

        eff_token, eff_urn, _, _ = await resolve_effective_social_credential(db, ch.value.lower())
        connector = get_connector_for_channel(
            ch,
            access_token_override=eff_token or None,
            person_urn_override=eff_urn or None,
        )
        try:
            pub_res = await connector.publish(
                project_id=str(project.id),
                payload={
                    "title": sp.title,
                    "post_body": sp.post_body,
                    "first_comment": sp.first_comment,
                    "hashtags": sp.hashtags,
                    "metadata_payload": sp.metadata_payload,
                },
                hitl_token=body.hitl_token,
                actor=body.actor,
                security_manager=sec_mgr,
            )
        except PermissionError as exc:
            await record_audit(
                db=db,
                workspace_id=project.workspace_id,
                project_id=project.id,
                action_type=f"PUBLISH_{ch.value.upper()}",
                agent_or_user_id=body.actor,
                security_tier=3,
                operation_status="BLOCKED_HITL_REQUIRED",
                hitl_token_id=body.hitl_token,
                payload={"error": str(exc)},
                ip_source=ip_addr,
            )
            await db.commit()
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except SocialRateLimitError as exc:
            resume_at = register_channel_pause(ch.value, exc.retry_after)
            max_retry_after = max(max_retry_after, int(exc.retry_after))
            sp.publish_error = f"{exc} Se podrá reintentar a partir de {resume_at.isoformat()}."
            await record_audit(
                db=db,
                workspace_id=project.workspace_id,
                project_id=project.id,
                action_type=f"PUBLISH_{ch.value.upper()}",
                agent_or_user_id=body.actor,
                security_tier=3,
                operation_status=RATE_LIMITED_STATUS,
                hitl_token_id=body.hitl_token,
                payload=rate_limit_audit_payload(ch.value, str(exc), exc.retry_after, resume_at),
                ip_source=ip_addr,
            )
            await db.commit()
            results.append(
                {
                    "status": RATE_LIMITED_STATUS,
                    "channel": ch.value,
                    "error": str(exc),
                    "retry_after": int(exc.retry_after),
                }
            )
            continue
        except Exception as exc:
            err_detail = sanitize_upstream_error(exc, 300)
            resp = getattr(exc, "response", None)
            if resp is not None:
                err_detail = f"Error API {ch.value} ({resp.status_code}): {sanitize_upstream_error(resp.text, 300)}"
            sp.publish_status = "FAILED"
            sp.publish_error = err_detail
            await record_audit(
                db=db,
                workspace_id=project.workspace_id,
                project_id=project.id,
                action_type=f"PUBLISH_{ch.value.upper()}",
                agent_or_user_id=body.actor,
                security_tier=3,
                operation_status="FAILED",
                hitl_token_id=body.hitl_token,
                payload={"channel": ch.value, "error": err_detail},
                ip_source=ip_addr,
            )
            await db.commit()
            results.append({"status": "FAILED", "channel": ch.value, "error": err_detail})
            continue

        if pub_res.get("status") != "PUBLISHED":
            results.append(pub_res)
            await record_audit(
                db=db,
                workspace_id=project.workspace_id,
                project_id=project.id,
                action_type=f"PUBLISH_{ch.value.upper()}",
                agent_or_user_id=body.actor,
                security_tier=3,
                operation_status=str(pub_res.get("status") or "NOT_CONFIGURED"),
                hitl_token_id=body.hitl_token,
                payload={"channel": ch.value, "message": pub_res.get("message")},
                ip_source=ip_addr,
            )
            await db.commit()
            continue

        sp.external_platform_id = pub_res["external_platform_id"]
        sp.canonical_url = pub_res.get("canonical_url")
        sp.publish_status = "PUBLISHED"
        sp.publish_error = None
        sp.published_at = datetime.now(timezone.utc)
        sp.hitl_approval_token = body.hitl_token
        results.append(pub_res)

        await record_audit(
            db=db,
            workspace_id=project.workspace_id,
            project_id=project.id,
            action_type=f"PUBLISH_{ch.value.upper()}",
            agent_or_user_id=body.actor,
            security_tier=3,
            operation_status="SUCCESS",
            hitl_token_id=body.hitl_token,
            payload=pub_res,
            ip_source=ip_addr,
        )
        await db.commit()

    if max_retry_after:
        response.headers["Retry-After"] = str(max_retry_after)

    published_count = sum(1 for r in results if r.get("status") == "PUBLISHED")
    if published_count > 0 and project.current_state not in (
        FSMState.PUBLISHED_LIVE.value,
        FSMState.AUDITED_CLOSED_LOOP.value,
    ):
        prev_state = project.current_state
        project.current_state = FSMState.PUBLISHED_LIVE.value
        history = list(project.state_history or [])
        history.append(
            {
                "from": prev_state,
                "to": FSMState.PUBLISHED_LIVE.value,
                "agent": body.actor,
                "tier": 3,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
        project.state_history = history

    if published_count < len(results):
        await db.commit()
        if published_count:
            overall = "PARTIALLY_PUBLISHED"
        elif max_retry_after:
            overall = RATE_LIMITED_STATUS
        else:
            overall = "NOT_PUBLISHED"
        return {"status": overall, "project_id": str(project.id), "publications": results}

    await db.commit()

    await broadcaster.broadcast(
        "PUBLISHED_LIVE",
        {"project_id": str(project.id), "channels": [c.value for c in body.channels]},
    )
    return {"status": "PUBLISHED_LIVE", "project_id": str(project.id), "publications": results}
