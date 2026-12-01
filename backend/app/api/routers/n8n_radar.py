"""n8n Workflow Templates, Live Status Monitoring & Radar Reels Inspiration router."""

from __future__ import annotations

import asyncio
import json
import os
import re
import unicodedata
import uuid
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import upsert_social_credential
from app.core.crypto import decrypt_secret
from app.core.url_safety import same_origin, sanitize_upstream_error, validate_safe_http_url
from app.db.session import get_db
from app.models.entities import ContentProject, SocialCredential
from app.schemas.contracts import (
    N8nConnectionPayload,
    N8nWorkflowTemplateResponse,
    ReelsInspirationRequest,
)
from app.services.publishing_scheduler import resolve_effective_social_credential
from app.services.skill_llm_router import get_llm_router

router = APIRouter()

N8N_WORKFLOW_CATALOG: list[dict[str, Any]] = [
    {
        "workflow_id": "01-radar-ideas-ice",
        "filename": "01_radar_ideas_ice_matutino.json",
        "name": "01 - Radar Matutino de Ideas ICE y Guionización IA",
        "trigger_type": "Schedule / Cron",
        "schedule_or_webhook": "Todos los días 08:00 AM",
        "description": "Evalúa propuestas con ICE Score. Si supera 7.0, crea el proyecto en el tablero Kanban y redacta el guión AV con Ollama.",
        "endpoints_used": [
            "POST /api/v1/ideas/score-ice",
            "POST /api/v1/projects",
            "POST /api/v1/scripts/generate",
        ],
    },
    {
        "workflow_id": "02-drive-ffmpeg",
        "filename": "02_ingesta_google_drive_ffmpeg.json",
        "name": "02 - Ingesta Google Drive y Procesado FFmpeg (-14 LUFS)",
        "trigger_type": "Webhook",
        "schedule_or_webhook": "POST /webhook/ace-drive-ingest",
        "description": "Escanea nuevas grabaciones en Google Drive, recorta silencios, normaliza el audio a EBU R128 (-14 LUFS) y genera subtítulos con Whisper.",
        "endpoints_used": [
            "POST /api/v1/media/google-drive/scan",
            "POST /api/v1/media/google-drive/import",
        ],
    },
    {
        "workflow_id": "03-hitl-alert",
        "filename": "03_alerta_hitl_aprobacion_movil.json",
        "name": "03 - Alerta HITL al Móvil (Revisión antes de Publicar)",
        "trigger_type": "Webhook",
        "schedule_or_webhook": "POST /webhook/ace-hitl-alert",
        "description": "Cuando un vídeo queda listo para publicar, envía un aviso a Telegram con el resumen y enlace directo para tu aprobación humana (Nivel 3).",
        "endpoints_used": [
            "Telegram Bot API",
        ],
    },
    {
        "workflow_id": "04-publish-multichannel",
        "filename": "04_publicacion_multicanal_escalonada.json",
        "name": "04 - Publicación Multicanal Segura (Con Token HMAC)",
        "trigger_type": "Webhook",
        "schedule_or_webhook": "POST /webhook/ace-publish-approved",
        "description": "Emite token criptográfico HITL Nivel 3 con verificación 2FA y publica simultáneamente en YouTube, Instagram, TikTok y LinkedIn.",
        "endpoints_used": [
            "POST /api/v1/hitl/issue-token",
            "POST /api/v1/social/publish",
        ],
    },
    {
        "workflow_id": "05-rmta-weekly",
        "filename": "05_auditoria_rmta_aprendizaje.json",
        "name": "05 - Auditoría Semanal RMT-A y Memoria Episódica",
        "trigger_type": "Schedule / Cron",
        "schedule_or_webhook": "Lunes 09:00 AM",
        "description": "Ejecuta diagnóstico de 4 capas (Hold Rate 3s, Retención, Envíos) y guarda las lecciones aprendidas en learned_rules.md para mejorar futuros guiones.",
        "endpoints_used": [
            "POST /api/v1/analytics/diagnose-rmta",
        ],
    },
    {
        "workflow_id": "06-radar-reels-virales",
        "filename": "06_radar_reels_virales_inspiracion.json",
        "name": "06 - Radar Diario de Reels Virales (Inspiración del Tema del Día)",
        "trigger_type": "Schedule / Cron",
        "schedule_or_webhook": "Todos los días 08:15 AM",
        "description": "Toma las temáticas recién capturadas por el Flujo 01, busca los Reels con más reproducciones y engagement vía Apify y adjunta los mejores enlaces y ganchos a cada proyecto del Kanban.",
        "endpoints_used": [
            "GET /api/v1/projects",
            "POST /api/v1/radar/reels-inspiration",
        ],
    },
]

_TOPIC_HASHTAG_MAP: list[tuple[tuple[str, ...], str]] = [
    (("automatiz", "n8n", "workflow", "flujo"), "automatizacion"),
    (("ecommerce", "e-commerce", "tienda online", "shopify"), "ecommerce"),
    (("pyme", "pymes", "empresa", "negocio", "autonomo"), "pymes"),
    (("marketing", "ventas", "cliente", "leads", "seo"), "marketingdigital"),
    (("claude", "chatgpt", "openai", "gemini", "agente", "llm"), "herramientasia"),
    (("digitaliz", "web", "transformacion"), "transformaciondigital"),
]


def _resolve_n8n_workflows_dir() -> Path | None:
    resolved = Path(__file__).resolve()
    candidates = [
        resolved.parents[3] / "infra" / "n8n" / "workflows",
        resolved.parents[2] / "infra" / "n8n" / "workflows",
        Path.cwd() / "infra" / "n8n" / "workflows",
        Path.cwd().parent / "infra" / "n8n" / "workflows",
    ]
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return None


@router.get("/n8n/workflows", response_model=list[N8nWorkflowTemplateResponse])
async def list_n8n_workflows() -> list[N8nWorkflowTemplateResponse]:
    """Return official n8n workflow templates ready to download/import into MiniPC n8n."""
    workflows_dir = _resolve_n8n_workflows_dir()
    results: list[N8nWorkflowTemplateResponse] = []

    for meta in N8N_WORKFLOW_CATALOG:
        parsed_json: dict[str, Any] = {}
        if workflows_dir is not None:
            file_path = workflows_dir / meta["filename"]
            if file_path.is_file():
                try:
                    parsed_json = json.loads(file_path.read_text(encoding="utf-8"))
                except json.JSONDecodeError:
                    parsed_json = {}

        results.append(
            N8nWorkflowTemplateResponse(
                workflow_id=meta["workflow_id"],
                filename=meta["filename"],
                name=meta["name"],
                trigger_type=meta["trigger_type"],
                schedule_or_webhook=meta["schedule_or_webhook"],
                description=meta["description"],
                endpoints_used=meta["endpoints_used"],
                workflow_json=parsed_json,
            )
        )

    return results


def _match_n8n_catalog_id(wf_name: str) -> str | None:
    low = (wf_name or "").strip().lower()
    for meta in N8N_WORKFLOW_CATALOG:
        prefix = meta["name"].split("-")[0].strip().lower()
        if prefix and (low.startswith(f"{prefix} -") or low.startswith(f"{prefix}-")):
            return meta["workflow_id"]
        if low == meta["name"].strip().lower():
            return meta["workflow_id"]
    return None


def _extract_n8n_execution_error(exec_obj: dict[str, Any]) -> tuple[str | None, str | None]:
    data = exec_obj.get("data")
    if not isinstance(data, dict):
        return None, None
    result_data = data.get("resultData")
    if not isinstance(result_data, dict):
        return None, None

    last_node = result_data.get("lastNodeExecuted")
    err = result_data.get("error")
    err_msg: str | None = None
    if isinstance(err, dict):
        node_info = err.get("node")
        if not last_node and isinstance(node_info, dict):
            last_node = node_info.get("name")
        err_msg = err.get("message") or err.get("description")
        if err.get("name") and err_msg and not str(err_msg).startswith(str(err.get("name"))):
            err_msg = f"{err['name']}: {err_msg}"
    if not err_msg:
        run_data = result_data.get("runData")
        if isinstance(run_data, dict):
            for node_name, runs in run_data.items():
                if isinstance(runs, list):
                    for run_item in runs:
                        if isinstance(run_item, dict) and isinstance(run_item.get("error"), dict):
                            node_err = run_item["error"]
                            last_node = last_node or node_name
                            err_msg = node_err.get("message") or node_err.get("description")
                            break
                if err_msg:
                    break
    return (str(last_node) if last_node else None, str(err_msg)[:320] if err_msg else None)


async def _fetch_n8n_live_status_impl(db: AsyncSession) -> dict[str, Any]:
    row = (
        await db.execute(select(SocialCredential).where(SocialCredential.channel == "n8n_server"))
    ).scalar_one_or_none()
    base_url = str(
        (row.account_name if row and row.account_name else "")
        or os.environ.get("N8N_BASE_URL")
        or "http://127.0.0.1:5678"
    ).strip().rstrip("/")
    raw_key = str((row.access_token if row else "") or os.environ.get("N8N_API_KEY") or "").strip()
    try:
        api_key = decrypt_secret(raw_key) if raw_key else ""
    except ValueError:
        api_key = ""

    if not api_key:
        return {
            "configured": False,
            "reachable": False,
            "n8n_base_url": base_url,
            "api_key_configured": False,
            "active_count": 0,
            "error_count": 0,
            "message": "Añade tu N8N API Key (en n8n → Settings → n8n API) para ver qué flujos están activos y detectar errores en vivo.",
            "workflows": [],
        }

    try:
        validate_safe_http_url(base_url, allow_private_in_dev=True)
    except ValueError as exc:
        return {
            "configured": True,
            "reachable": False,
            "n8n_base_url": base_url,
            "api_key_configured": True,
            "active_count": 0,
            "error_count": 0,
            "message": f"URL de n8n inválida o bloqueada: {exc}",
            "workflows": [],
        }

    headers = {"X-N8N-API-KEY": api_key, "Accept": "application/json"}
    via_tunnel = False

    async def _query_n8n_pair(target_base: str, req_headers: dict[str, str]):
        async with httpx.AsyncClient(timeout=8.0) as client:
            return await asyncio.gather(
                client.get(f"{target_base}/api/v1/workflows?limit=100", headers=req_headers),
                client.get(f"{target_base}/api/v1/executions?limit=40&includeData=true", headers=req_headers),
            )

    try:
        try:
            wf_resp, ex_resp = await _query_n8n_pair(base_url, headers)
        except Exception as direct_exc:
            llm_cfg = get_llm_router()._effective_settings()
            tunnel_base = str(llm_cfg.get("ollama_base_url") or "").strip().rstrip("/")
            tunnel_token = str(llm_cfg.get("ollama_api_key") or "").strip()
            if tunnel_base and not any(h in tunnel_base for h in ("127.0.0.1", "localhost")):
                tunnel_headers = dict(headers)
                if tunnel_token:
                    tunnel_headers["Authorization"] = f"Bearer {tunnel_token}"
                wf_resp, ex_resp = await _query_n8n_pair(f"{tunnel_base}/n8n-proxy", tunnel_headers)
                via_tunnel = True
            else:
                raise direct_exc

        if wf_resp.status_code in (401, 403):
            return {
                "configured": True,
                "reachable": False,
                "n8n_base_url": base_url,
                "api_key_configured": True,
                "active_count": 0,
                "error_count": 0,
                "message": f"n8n rechazó la API Key (HTTP {wf_resp.status_code}). Genera una nueva en n8n → Settings → n8n API.",
                "workflows": [],
            }
        wf_resp.raise_for_status()
        wf_payload = wf_resp.json()
        raw_wfs = wf_payload.get("data", wf_payload) if isinstance(wf_payload, dict) else wf_payload
        if not isinstance(raw_wfs, list):
            raw_wfs = []

        raw_execs: list[dict[str, Any]] = []
        if ex_resp.status_code == 200:
            ex_payload = ex_resp.json()
            ex_list = ex_payload.get("data", ex_payload) if isinstance(ex_payload, dict) else ex_payload
            if isinstance(ex_list, list):
                raw_execs = ex_list
    except Exception as exc:
        return {
            "configured": True,
            "reachable": False,
            "n8n_base_url": base_url,
            "api_key_configured": True,
            "active_count": 0,
            "error_count": 0,
            "message": f"No se pudo conectar con n8n en {base_url}: {sanitize_upstream_error(exc, 180)}",
            "workflows": [],
        }

    latest_exec_by_wf: dict[str, dict[str, Any]] = {}
    for ex in raw_execs:
        if not isinstance(ex, dict):
            continue
        wf_id = str(ex.get("workflowId") or "")
        if wf_id and wf_id not in latest_exec_by_wf:
            latest_exec_by_wf[wf_id] = ex

    workflows_out: list[dict[str, Any]] = []
    active_count = 0
    error_count = 0
    for wf in raw_wfs:
        if not isinstance(wf, dict):
            continue
        wf_id = str(wf.get("id") or "")
        wf_name = str(wf.get("name") or "")
        is_active = bool(wf.get("active"))
        matched_id = _match_n8n_catalog_id(wf_name)
        last_ex = latest_exec_by_wf.get(wf_id)
        last_status = "none"
        last_at: str | None = None
        last_exec_id: str | None = None
        err_node: str | None = None
        err_msg: str | None = None
        if last_ex:
            last_exec_id = str(last_ex.get("id") or "")
            raw_status = str(last_ex.get("status") or "").lower()
            if not raw_status:
                raw_status = "success" if last_ex.get("finished") else "running"
            last_status = raw_status
            last_at = last_ex.get("stoppedAt") or last_ex.get("startedAt")
            if last_status == "error":
                err_node, err_msg = _extract_n8n_execution_error(last_ex)

        if matched_id:
            if is_active:
                active_count += 1
            if last_status == "error":
                error_count += 1

        workflows_out.append(
            {
                "n8n_workflow_id": wf_id,
                "matched_catalog_id": matched_id,
                "name": wf_name,
                "active": is_active,
                "last_execution_id": last_exec_id,
                "last_execution_status": last_status,
                "last_execution_at": last_at,
                "last_error_node": err_node,
                "last_error_message": err_msg,
                "editor_url": f"{base_url}/workflow/{wf_id}",
            }
        )

    via_txt = " vía túnel MiniPC" if via_tunnel else ""
    return {
        "configured": True,
        "reachable": True,
        "n8n_base_url": base_url,
        "api_key_configured": True,
        "active_count": active_count,
        "error_count": error_count,
        "message": f"Conectado a n8n{via_txt} ({len(workflows_out)} flujos totales · {active_count} de KigalContent activos · {error_count} con error).",
        "workflows": workflows_out,
    }


@router.get("/n8n/live-status")
async def get_n8n_live_status(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """Query the connected n8n server API for live active/inactive state and execution errors."""
    return await _fetch_n8n_live_status_impl(db)


@router.put("/n8n/connection")
async def save_n8n_connection(
    body: N8nConnectionPayload,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Save n8n server base URL and Public API key (encrypted at rest) and return fresh live status."""
    clean_url = body.base_url.strip().rstrip("/")
    if not clean_url.startswith(("http://", "https://")):
        is_local = clean_url.startswith(("localhost", "127.", "192.168.", "10.", "172."))
        clean_url = f"{'http' if is_local else 'https'}://{clean_url}"

    try:
        clean_url = validate_safe_http_url(clean_url, allow_private_in_dev=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"URL de n8n inválida o bloqueada: {exc}") from exc

    existing = (
        await db.execute(select(SocialCredential).where(SocialCredential.channel == "n8n_server"))
    ).scalar_one_or_none()
    provided_key = (body.api_key or "").strip()

    # Do not forward a previously stored n8n API key if the host/origin changed without supplying a new key.
    token_arg: str | None
    if provided_key:
        token_arg = provided_key
    elif existing is not None and not same_origin(clean_url, existing.account_name or ""):
        token_arg = ""
    elif existing is None:
        token_arg = ""
    else:
        token_arg = None

    await upsert_social_credential(
        db,
        "n8n_server",
        access_token=token_arg,
        account_name=clean_url,
    )
    await db.commit()
    return await _fetch_n8n_live_status_impl(db)


def _derive_reels_hashtags(topic: str, explicit: list[str]) -> list[str]:
    clean_explicit = [
        re.sub(r"[^a-z0-9]", "", h.lower().lstrip("#"))
        for h in explicit
        if h and h.strip()
    ]
    clean_explicit = [h for h in clean_explicit if len(h) >= 3]
    if clean_explicit:
        return list(dict.fromkeys(clean_explicit))[:3]

    norm = unicodedata.normalize("NFD", (topic or "").lower())
    norm = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    picked: list[str] = ["inteligenciaartificial"]
    for keys, tag in _TOPIC_HASHTAG_MAP:
        if any(k in norm for k in keys) and tag not in picked:
            picked.append(tag)
        if len(picked) >= 3:
            break
    if len(picked) < 2:
        picked.append("automatizacion")
    return picked[:3]


@router.post("/radar/reels-inspiration")
async def radar_reels_inspiration(
    body: ReelsInspirationRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Find top-performing Instagram Reels matching a Radar Matutino project topic via Apify and attach them to context_notes."""
    apify_token, _, _, _ = await resolve_effective_social_credential(db, "apify")
    apify_token = (apify_token or os.environ.get("APIFY_API_TOKEN") or "").strip()
    if not apify_token:
        raise HTTPException(
            status_code=400,
            detail="Falta APIFY_API_TOKEN. Consigue tu token gratuito en console.apify.com/settings/integrations y guárdalo en Conexiones Oficiales → Motores Visuales → Apify.",
        )

    project: ContentProject | None = None
    if body.project_id:
        try:
            pid = uuid.UUID(body.project_id)
            project = (
                await db.execute(select(ContentProject).where(ContentProject.id == pid))
            ).scalar_one_or_none()
        except ValueError:
            project = None
    elif not body.topic:
        project = (
            await db.execute(
                select(ContentProject)
                .where(ContentProject.source_origin == "radar_matutino")
                .order_by(desc(ContentProject.created_at))
                .limit(1)
            )
        ).scalar_one_or_none()

    topic = (body.topic or (project.working_title if project else "") or "inteligencia artificial para pymes").strip()
    hashtags = _derive_reels_hashtags(topic, body.hashtags)

    apify_url = (
        "https://api.apify.com/v2/acts/apify~instagram-hashtag-scraper/"
        "run-sync-get-dataset-items"
    )
    apify_payload = {
        "hashtags": hashtags,
        "resultsType": "reels",
        "resultsLimit": 12,
    }

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(
                apify_url,
                headers={"Authorization": f"Bearer {apify_token}"},
                json=apify_payload,
            )
            if resp.status_code in (401, 403):
                raise HTTPException(
                    status_code=401,
                    detail=f"Apify rechazó el token (HTTP {resp.status_code}). Revísalo en Conexiones Oficiales → Motores Visuales.",
                )
            resp.raise_for_status()
            raw_items = resp.json()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Error consultando Apify Reels Scraper: {sanitize_upstream_error(exc, 220)}",
        ) from exc

    if not isinstance(raw_items, list):
        raw_items = []

    ranked: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        url = str(item.get("url") or "").strip()
        if not url and item.get("shortCode"):
            url = f"https://www.instagram.com/reel/{item['shortCode']}/"
        if not url or url in seen_urls:
            continue
        seen_urls.add(url)

        views = int(item.get("videoPlayCount") or item.get("videoViewCount") or item.get("playCount") or 0)
        likes = int(item.get("likesCount") or 0)
        comments = int(item.get("commentsCount") or 0)
        duration = item.get("videoDuration")
        caption = " ".join(str(item.get("caption") or "").split())
        hook = caption[:140] + ("…" if len(caption) > 140 else "")
        owner = str(item.get("ownerUsername") or item.get("ownerFullName") or "creador")
        score = views + likes * 15 + comments * 40

        ranked.append(
            {
                "url": url,
                "owner_username": owner,
                "views": views,
                "likes": likes,
                "comments": comments,
                "duration_seconds": round(float(duration), 1) if isinstance(duration, (int, float)) else None,
                "hook_excerpt": hook,
                "engagement_score": score,
                "timestamp": item.get("timestamp"),
            }
        )

    ranked.sort(key=lambda r: r["engagement_score"], reverse=True)
    top_reels = ranked[: body.limit]

    attached_to_project = False
    if project is not None and top_reels:
        lines = [f"🎬 REELS VIRALES DE INSPIRACIÓN (#{', #'.join(hashtags)}):"]
        for idx, r in enumerate(top_reels, start=1):
            dur_txt = f" · {r['duration_seconds']}s" if r["duration_seconds"] else ""
            lines.append(
                f"{idx}. @{r['owner_username']} ({r['views']:,} views · {r['likes']:,} likes{dur_txt}) — {r['url']}\n   Gancho: \"{r['hook_excerpt']}\""
            )
        block = "\n".join(lines)
        existing_notes = (project.context_notes or "").strip()
        if "🎬 REELS VIRALES DE INSPIRACIÓN" in existing_notes:
            existing_notes = existing_notes.split("🎬 REELS VIRALES DE INSPIRACIÓN")[0].strip()
        project.context_notes = f"{existing_notes}\n\n{block}".strip() if existing_notes else block
        await db.commit()
        attached_to_project = True

    return {
        "ok": True,
        "topic": topic,
        "hashtags_used": hashtags,
        "total_scanned": len(raw_items),
        "top_reels": top_reels,
        "project_id": str(project.id) if project else None,
        "asset_code": project.asset_code if project else None,
        "attached_to_project": attached_to_project,
    }
