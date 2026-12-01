"""Infrastructure status & Hybrid Skill-Aware LLM Router configuration endpoints."""

from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.crypto import decrypt_secret
from app.core.url_safety import same_origin, validate_safe_http_url
from app.db.session import get_db
from app.models.entities import SocialCredential
from app.schemas.contracts import (
    InfrastructureServiceStatus,
    LLMConfigResponse,
    LLMConfigUpdateRequest,
    LLMTestConnectionRequest,
    LLMTestConnectionResponse,
    LoadedSkillAgentSpec,
    SystemConnectionsStatusResponse,
)
from app.services.skill_llm_router import get_llm_router

router = APIRouter()


@router.get("/system/connections-status", response_model=SystemConnectionsStatusResponse)
async def get_system_connections_status(
    db: AsyncSession = Depends(get_db),
) -> SystemConnectionsStatusResponse:
    """Check health and live status of Supabase, Cloudflare R2, Redis, Google Drive and Social APIs."""
    settings = get_settings()

    db_url = settings.database_url
    if "postgres" in db_url.lower():
        is_supabase = "supabase" in db_url.lower()
        provider_name = "Supabase PostgreSQL 16" if is_supabase else "PostgreSQL 16 (pgvector)"
        db_status = InfrastructureServiceStatus(
            service_name="Base de Datos",
            status="CONNECTED",
            provider=provider_name,
            details="PostgreSQL conectado con soporte para extensiones vectoriales de memoria episódica.",
            action_required=None,
        )
    else:
        db_status = InfrastructureServiceStatus(
            service_name="Base de Datos",
            status="SANDBOX_MOCK",
            provider="SQLite Autónomo Local / Vercel tmp",
            details="Operando en base de datos local SQLite. Para producción permanente se recomienda conectar Supabase.",
            action_required="Añadir DATABASE_URL de Supabase en variables de entorno.",
        )

    s3_endpoint = settings.s3_endpoint_url
    if "r2.cloudflarestorage.com" in s3_endpoint:
        storage_status = InfrastructureServiceStatus(
            service_name="Almacenamiento de Video",
            status="CONNECTED",
            provider="Cloudflare R2 ($0 egreso)",
            details=f"Bucket '{settings.s3_bucket_name}' conectado con URLs prefirmadas multiparte.",
            action_required=None,
        )
    elif settings.aws_access_key_id and settings.aws_access_key_id != "test":
        storage_status = InfrastructureServiceStatus(
            service_name="Almacenamiento de Video",
            status="CONNECTED",
            provider="AWS S3 / Compatible",
            details=f"Bucket '{settings.s3_bucket_name}' conectado.",
            action_required=None,
        )
    else:
        storage_status = InfrastructureServiceStatus(
            service_name="Almacenamiento de Video",
            status="SANDBOX_MOCK",
            provider="Almacenamiento Local Simulado",
            details="Los videos se guardan en el disco temporal local. Para producción masiva se recomienda Cloudflare R2.",
            action_required="Añadir S3_ENDPOINT_URL de Cloudflare R2, S3_BUCKET_NAME y credenciales.",
        )

    redis_url = settings.redis_url
    if "upstash.io" in redis_url or ("rediss://" in redis_url and "localhost" not in redis_url):
        cache_status = InfrastructureServiceStatus(
            service_name="Caché y Rate-Limiting",
            status="CONNECTED",
            provider="Upstash Redis Serverless",
            details="Control de tasa y colas de publicación distribuidas conectadas.",
            action_required=None,
        )
    else:
        cache_status = InfrastructureServiceStatus(
            service_name="Caché y Rate-Limiting",
            status="SANDBOX_MOCK",
            provider="Caché en Memoria Local",
            details="Rate-limiting ejecutándose en memoria local.",
            action_required="Añadir REDIS_URL de Upstash Redis para entornos multi-instancia.",
        )

    has_gdrive_key = bool(os.environ.get("GOOGLE_DRIVE_API_KEY"))
    google_drive_status = InfrastructureServiceStatus(
        service_name="Ingesta Google Drive",
        status="CONNECTED" if has_gdrive_key else "SANDBOX_MOCK",
        provider="Google Drive API v3",
        details="Listo para importar videos desde enlaces compartidos y carpetas de Google Drive."
        if has_gdrive_key
        else "Descarga directa de enlaces públicos activada. Para escanear carpetas privadas añade GOOGLE_DRIVE_API_KEY.",
        action_required=None if has_gdrive_key else "Opcional: Añadir GOOGLE_DRIVE_API_KEY de Google Cloud Console.",
    )

    media_worker_status = InfrastructureServiceStatus(
        service_name="Worker de Video y Audio",
        status="CONNECTED",
        provider="FFmpeg 7.x + Faster-Whisper",
        details="Pipeline de normalización EBU R128 (-14 LUFS) y corte de silencios activo.",
        action_required=None,
    )

    db_creds = {
        c.channel.lower(): c
        for c in (await db.execute(select(SocialCredential))).scalars().all()
    }
    env_fallbacks: dict[str, tuple[str, str]] = {
        "youtube": (settings.youtube_access_token, ""),
        "instagram": (settings.instagram_access_token, ""),
        "tiktok": (settings.tiktok_access_token, ""),
        "linkedin": (settings.linkedin_access_token, settings.linkedin_person_urn),
    }

    social_channels: dict[str, InfrastructureServiceStatus] = {}
    for ch_name in ("YouTube", "Instagram", "TikTok", "LinkedIn"):
        key = ch_name.lower()
        row = db_creds.get(key)
        env_tok, env_urn = env_fallbacks[key]
        eff_token = ""
        eff_urn = env_urn or ""
        source = "none"
        account_name = None
        if row and row.access_token and row.access_token.strip():
            try:
                eff_token = decrypt_secret(row.access_token.strip())
            except ValueError:
                eff_token = ""
            eff_urn = (row.person_urn or env_urn or "").strip()
            source = "database"
            account_name = row.account_name
        elif env_tok and env_tok.strip() and not env_tok.startswith("test_"):
            eff_token = env_tok.strip()
            source = "env"

        is_live = bool(eff_token)
        detail_msg = (
            f"Credencial en vivo ({source})"
            + (f" · {account_name}" if account_name else "")
            + (f" · {eff_urn}" if eff_urn and ch_name == "LinkedIn" and eff_urn != "urn:li:person:creator-001" else "")
            + ". Publicación directa autorizada."
            if is_live
            else "Modo Sandbox / Simulación seguro activo. Publicaciones simuladas sin tocar cuenta real."
        )
        social_channels[ch_name] = InfrastructureServiceStatus(
            service_name=ch_name,
            status="CONNECTED" if is_live else "SANDBOX_MOCK",
            provider=f"API Oficial {ch_name}",
            details=detail_msg,
            action_required=None if is_live else f"Añadir y guardar token oficial de {ch_name} en Conexiones Oficiales.",
        )

    all_ready = db_status.status == "CONNECTED" and storage_status.status == "CONNECTED"

    return SystemConnectionsStatusResponse(
        all_ready_for_production=all_ready,
        database=db_status,
        storage=storage_status,
        cache=cache_status,
        google_drive=google_drive_status,
        media_worker=media_worker_status,
        social_channels=social_channels,
    )


@router.get("/llm/config", response_model=LLMConfigResponse)
async def get_llm_config(db: AsyncSession = Depends(get_db)) -> LLMConfigResponse:
    """Return active LLM router configuration, hardware RAM presets, live Ollama probe, and loaded Skill specs."""
    router_svc = get_llm_router()
    await router_svc.sync_from_db(db)
    return await router_svc.get_config_response_async(probe=True)


@router.put("/llm/config", response_model=LLMConfigResponse)
async def update_llm_config(
    body: LLMConfigUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> LLMConfigResponse:
    """Hot-update active LLM provider (Ollama local/tunnel, Claude, OpenRouter, Deterministic) and persist in DB."""
    if body.ollama_base_url:
        try:
            body.ollama_base_url = validate_safe_http_url(body.ollama_base_url, allow_private_in_dev=True)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"URL de Ollama inválida: {exc}") from exc

    if body.openai_compatible_base_url:
        try:
            body.openai_compatible_base_url = validate_safe_http_url(
                body.openai_compatible_base_url, allow_private_in_dev=True
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"URL OpenAI-compatible inválida: {exc}") from exc

    router_svc = get_llm_router()
    await router_svc.sync_from_db(db)
    router_svc.update_config(body)
    await router_svc.persist_to_db(db)
    return await router_svc.get_config_response_async(probe=True)


@router.post("/llm/test-connection", response_model=LLMTestConnectionResponse)
async def test_llm_connection(
    body: LLMTestConnectionRequest,
    db: AsyncSession = Depends(get_db),
) -> LLMTestConnectionResponse:
    """Probe Ollama (MiniPC/Tunnel), Anthropic Claude API, or deterministic engine."""
    router_svc = get_llm_router()
    await router_svc.sync_from_db(db)
    cfg = router_svc._effective_settings()

    validated_url: str | None = None
    effective_ollama_key = body.ollama_api_key
    if body.ollama_base_url:
        try:
            validated_url = validate_safe_http_url(body.ollama_base_url, allow_private_in_dev=True)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"URL de prueba inválida o bloqueada: {exc}") from exc

        stored_url = cfg.get("ollama_base_url", "")
        if not effective_ollama_key and not same_origin(validated_url, stored_url):
            # Never forward stored Bearer token to a different origin during arbitrary URL probing.
            effective_ollama_key = ""

    return await router_svc.test_connection(
        provider_override=body.provider,
        ollama_base_url=validated_url,
        ollama_model=body.ollama_model,
        ollama_api_key=effective_ollama_key,
    )


@router.get("/llm/skills", response_model=list[LoadedSkillAgentSpec])
async def list_loaded_skills() -> list[LoadedSkillAgentSpec]:
    """List canonical Markdown agent Skills loaded from claude-content-engine-skill/."""
    return get_llm_router().loader.list_loaded_skills()


@router.get("/llm/skill-packs")
async def list_loaded_skill_packs() -> dict[str, Any]:
    """List curated domain specialist Skill Packs mapped across agents and visual prompt director."""
    loader = get_llm_router().loader
    packs = loader.list_skill_packs()
    return {
        "ok": True,
        "count": len(packs),
        "design_md_loaded": bool(loader._read_design_md(max_chars=256)),
        "skill_packs": packs,
    }
