"""Banco de Inspiración (Reels, Imágenes & Referencias de Edición) router."""

from __future__ import annotations

import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import create_filtered_social_drafts, get_default_workspace
from app.api.serializers import serialize_project_summary
from app.core.crypto import decrypt_secret
from app.core.url_safety import sanitize_upstream_error, validate_safe_http_url
from app.db.session import get_db
from app.models.entities import ContentProject, InspirationReference, Script, SocialCredential
from app.schemas.contracts import (
    ContentFormat,
    ConversionGoal,
    DurationPreset,
    FSMState,
    InspirationCreateRequest,
    InspirationUpdateRequest,
    ProjectSummaryResponse,
)
from app.services.domain_engines import compute_block_metrics, generate_parametric_script

router = APIRouter()
logger = logging.getLogger(__name__)

_SAFE_DATA_IMAGE_PREFIXES = (
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/png;base64,",
    "data:image/webp;base64,",
)


def _serialize_inspiration(row: InspirationReference) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "title": row.title,
        "media_type": row.media_type,
        "source_url": row.source_url,
        "thumbnail_url": row.thumbnail_url,
        "what_i_like": row.what_i_like,
        "ai_breakdown": row.ai_breakdown or {},
        "apply_to_future": bool(row.apply_to_future),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def _validate_optional_url(raw: str | None, *, allow_image_data: bool = False) -> str | None:
    cleaned = (raw or "").strip()
    if not cleaned:
        return None
    if allow_image_data and cleaned.lower().startswith("data:"):
        if not cleaned.lower().startswith(_SAFE_DATA_IMAGE_PREFIXES):
            raise HTTPException(
                status_code=400,
                detail="Formato data URL no permitido para miniaturas (solo PNG, JPG o WebP).",
            )
        return cleaned
    try:
        return validate_safe_http_url(cleaned, allow_private_in_dev=False)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"URL de referencia inválida: {exc}") from exc


async def _analyze_inspiration_with_ai(
    *,
    db: AsyncSession,
    title: str,
    media_type: str,
    source_url: str | None,
    what_i_like: str,
    preview_image_base64: str | None,
) -> dict[str, Any]:
    """Analyze an inspiration image/video frame (Gemini Vision if available) or notes into a replicable formula."""
    prompt_text = (
        "Eres el Director Creativo de KigalContent (estilo @kikegallego_, España, IA y automatización para pymes). "
        "Analiza esta referencia visual/de vídeo que el creador quiere usar como inspiración y extrae una fórmula replicable en español claro y conciso.\n"
        f"Título: {title}\n"
        f"Tipo: {media_type}\n"
        f"Enlace: {source_url or 'Ninguno'}\n"
        f"Qué le gusta al creador: {what_i_like or 'No especificado'}\n\n"
        "Devuelve EXCLUSIVAMENTE JSON válido con estas claves:\n"
        '{"hook_pattern": "Cómo atrapa la atención en los primeros 3 segundos", '
        '"editing_pace": "Ritmo de cortes, cambios de plano o transición", '
        '"visual_style": "Encuadre, colores, iluminación o composición destacable", '
        '"subtitle_style": "Estilo de subtítulos o texto en pantalla", '
        '"replicable_formula": "Guía paso a paso en 2 frases para replicarlo en tus próximos Reels/carruseles", '
        '"tags": ["tag1", "tag2", "tag3"]}'
    )

    gemini_cred = (
        await db.execute(select(SocialCredential).where(SocialCredential.channel == "gemini_nano_banana"))
    ).scalar_one_or_none()
    gemini_key = ""
    if gemini_cred and gemini_cred.access_token:
        try:
            gemini_key = decrypt_secret(gemini_cred.access_token.strip())
        except ValueError:
            gemini_key = ""
    if not gemini_key:
        gemini_key = os.getenv("GEMINI_API_KEY", "")

    if gemini_key:
        parts: list[dict[str, Any]] = [{"text": prompt_text}]
        if preview_image_base64:
            raw_b64 = preview_image_base64.strip()
            mime = "image/jpeg"
            if "," in raw_b64 and raw_b64.lower().startswith("data:"):
                header, raw_b64 = raw_b64.split(",", 1)
                if "png" in header.lower():
                    mime = "image/png"
                elif "webp" in header.lower():
                    mime = "image/webp"
            parts.append({"inline_data": {"mime_type": mime, "data": raw_b64}})
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                r = await client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
                    headers={"x-goog-api-key": gemini_key},
                    json={
                        "contents": [{"parts": parts}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.35},
                    },
                )
                if r.status_code == 200:
                    cands = r.json().get("candidates") or []
                    if cands:
                        txt = ((cands[0].get("content") or {}).get("parts") or [{}])[0].get("text") or ""
                        parsed = json.loads(txt)
                        if isinstance(parsed, dict) and parsed.get("replicable_formula"):
                            parsed["analyzed_by"] = "Gemini 2.5 Flash Vision" if preview_image_base64 else "Gemini 2.5 Flash"
                            return parsed
        except Exception as exc:
            logger.warning("Inspiration Gemini Vision fallback to deterministic analyzer: %s", sanitize_upstream_error(exc))

    note_clean = (what_i_like or "").strip()
    is_video = media_type in ("reel_video", "editing_style")
    return {
        "hook_pattern": (
            f"Entrada directa al problema en 0–3s inspirada en «{title}»"
            + (f" ({note_clean[:90]})" if note_clean else ".")
        ),
        "editing_pace": (
            "Cortes limpios cada 2–3 segundos con cambio de plano o zoom suave"
            if is_video
            else "Una sola idea por diapositiva con lectura rápida de izquierda a derecha"
        ),
        "visual_style": (
            "Encuadre limpio 9:16 con zona segura libre arriba (10%) y abajo (15%)"
            if is_video
            else "Diseño editorial 4:5 con mucho aire, tipografía limpia y acento único de marca"
        ),
        "subtitle_style": (
            "Subtítulos dinámicos de 3–4 palabras por línea en zona central-baja"
            if is_video
            else "Titular corto en negrita + frase breve de apoyo debajo"
        ),
        "replicable_formula": (
            f"1) Abre con el patrón de «{title}» sin saludos. "
            f"2) Aplica {note_clean[:120] if note_clean else 'este ritmo visual limpio'} y cierra con llamada a comentario o DM."
        ),
        "tags": ["Reels", "Edición", "Inspiración"] if is_video else ["Carrusel", "Diseño", "Inspiración"],
        "analyzed_by": "Motor Editorial KigalContent",
    }


@router.get("/inspiration")
async def list_inspiration_references(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    rows = (
        await db.execute(select(InspirationReference).order_by(desc(InspirationReference.created_at)))
    ).scalars().all()
    return {
        "items": [_serialize_inspiration(r) for r in rows],
        "active_count": sum(1 for r in rows if r.apply_to_future),
    }


@router.post("/inspiration")
async def create_inspiration_reference(
    body: InspirationCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    safe_source_url = _validate_optional_url(body.source_url, allow_image_data=False)
    safe_thumb_url = _validate_optional_url(body.thumbnail_url, allow_image_data=True)

    breakdown = await _analyze_inspiration_with_ai(
        db=db,
        title=body.title.strip(),
        media_type=body.media_type.strip() or "reel_video",
        source_url=safe_source_url,
        what_i_like=body.what_i_like.strip(),
        preview_image_base64=body.preview_image_base64,
    )
    row = InspirationReference(
        title=body.title.strip(),
        media_type=body.media_type.strip() or "reel_video",
        source_url=safe_source_url,
        thumbnail_url=safe_thumb_url,
        what_i_like=body.what_i_like.strip(),
        ai_breakdown=breakdown,
        apply_to_future=body.apply_to_future,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _serialize_inspiration(row)


@router.patch("/inspiration/{ref_id}")
async def update_inspiration_reference(
    ref_id: uuid.UUID,
    body: InspirationUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    row = (
        await db.execute(select(InspirationReference).where(InspirationReference.id == ref_id))
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Referencia no encontrada.")
    if body.title is not None and body.title.strip():
        row.title = body.title.strip()
    if body.what_i_like is not None:
        row.what_i_like = body.what_i_like.strip()
    if body.apply_to_future is not None:
        row.apply_to_future = body.apply_to_future
    await db.commit()
    await db.refresh(row)
    return _serialize_inspiration(row)


@router.delete("/inspiration/{ref_id}")
async def delete_inspiration_reference(
    ref_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    row = (
        await db.execute(select(InspirationReference).where(InspirationReference.id == ref_id))
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Referencia no encontrada.")
    await db.delete(row)
    await db.commit()
    return {"deleted": True, "id": str(ref_id)}


@router.post("/inspiration/{ref_id}/to-project", response_model=ProjectSummaryResponse)
async def create_project_from_inspiration(
    ref_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ProjectSummaryResponse:
    """Turn any saved Inspiration Reference into a ready-to-script Kanban project in 1 click."""
    row = (
        await db.execute(select(InspirationReference).where(InspirationReference.id == ref_id))
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Referencia no encontrada.")

    ws = await get_default_workspace(db)
    bd = row.ai_breakdown or {}
    is_carousel = row.media_type == "carousel_image"

    notes_lines = [
        f"✨ REFERENCIA DEL BANCO DE INSPIRACIÓN: {row.title}",
    ]
    if row.source_url:
        notes_lines.append(f"🔗 Enlace / Archivo: {row.source_url}")
    if row.what_i_like:
        notes_lines.append(f"💡 Qué replicar: {row.what_i_like}")
    if bd.get("hook_pattern"):
        notes_lines.append(f"🧲 Gancho: {bd['hook_pattern']}")
    if bd.get("editing_pace"):
        notes_lines.append(f"✂️ Ritmo / Edición: {bd['editing_pace']}")
    if bd.get("visual_style"):
        notes_lines.append(f"🎨 Estilo visual: {bd['visual_style']}")
    if bd.get("replicable_formula"):
        notes_lines.append(f"📋 Fórmula: {bd['replicable_formula']}")

    code = f"KC-{uuid.uuid4().hex[:5].upper()}"
    target_platforms = ["Instagram", "LinkedIn"] if is_carousel else ["Instagram", "TikTok", "YouTube"]
    working_title = f"Inspirado en: {row.title[:85]}"
    context_notes = "\n".join(notes_lines)
    blocks, ab_variants, cta_text = generate_parametric_script(
        topic=working_title,
        preset=DurationPreset.STANDARD_SHORT,
        goal=ConversionGoal.EMAIL_LEAD_CAPTURE,
    )
    proj = ContentProject(
        workspace_id=ws.id,
        asset_code=code,
        working_title=working_title,
        current_state=FSMState.SCRIPTED_PACKAGED.value,
        target_duration=DurationPreset.STANDARD_SHORT.value,
        conversion_goal=ConversionGoal.EMAIL_LEAD_CAPTURE.value,
        ice_score=8.5,
        source_origin="inspiration_bank",
        context_notes=context_notes,
        target_platforms=target_platforms,
        content_format=ContentFormat.TEXT_ONLY.value if is_carousel else ContentFormat.VIDEO_ONLY.value,
        ab_variants=[v.model_dump(mode="json") for v in ab_variants],
        state_history=[
            {
                "from": "INIT",
                "to": FSMState.SCRIPTED_PACKAGED.value,
                "agent": "InspirationBank",
                "tier": 1,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        ],
    )
    db.add(proj)
    await db.flush()

    computed_blocks, wc, est_sec, _ = compute_block_metrics(blocks, 140, DurationPreset.STANDARD_SHORT)
    db.add(
        Script(
            project_id=proj.id,
            script_version=1,
            duration_preset=DurationPreset.STANDARD_SHORT.value,
            conversion_goal=ConversionGoal.EMAIL_LEAD_CAPTURE.value,
            wpm_rate=140,
            two_column_blocks=[b.model_dump(mode="json") for b in computed_blocks],
            hook_variants=[],
            selected_hook_index=0,
            cta_text=cta_text,
            word_count=wc,
            estimated_duration_sec=est_sec,
        )
    )
    create_filtered_social_drafts(
        db,
        project_id=proj.id,
        headline=working_title,
        goal=ConversionGoal.EMAIL_LEAD_CAPTURE,
        target_platforms=target_platforms,
        context_notes=context_notes,
    )
    await db.commit()
    await db.refresh(proj)
    return serialize_project_summary(proj)
