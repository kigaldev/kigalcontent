"""Closed-Loop Analytics, Network Sync & RMT-A Diagnosis router."""

from __future__ import annotations

import logging
import os
import urllib.parse
import uuid
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_default_workspace, record_audit
from app.api.ws import broadcaster
from app.core.config import get_settings
from app.core.crypto import decrypt_secret
from app.core.url_safety import sanitize_upstream_error, validate_safe_http_url
from app.db.session import get_db
from app.models.entities import (
    CampaignKit,
    ContentProject,
    HookVaultEntry,
    LearnedRule,
    PerformanceSnapshot,
    SocialCredential,
    SocialPost,
)
from app.schemas.contracts import (
    FSMState,
    ManualAnalyticsSnapshotRequest,
    RMTADiagnosisRequest,
    RMTADiagnosisResponse,
    WatchTimeShareRequest,
    WatchTimeShareResponse,
)
from app.services.domain_engines import (
    append_learned_rule_file,
    calculate_watch_time_share,
    diagnose_rmta,
)

router = APIRouter()
logger = logging.getLogger(__name__)


def _decrypted_cred_token(cred: SocialCredential | None) -> str:
    if not cred or not cred.access_token:
        return ""
    try:
        return decrypt_secret(cred.access_token.strip())
    except ValueError:
        return ""


CHANNEL_METRICS_TOOL_MAP: dict[str, dict[str, Any]] = {
    "Blog Web": {
        "step_id": "article",
        "cred_keys": ("website_blog",),
        "auto_fetch": False,
        "tool_label": "Google Search Console / GA4",
        "tool_url": "https://search.google.com/search-console",
        "connect_supported": True,
    },
    "LinkedIn": {
        "step_id": "linkedin",
        "cred_keys": ("linkedin",),
        "auto_fetch": True,
        "tool_label": "LinkedIn Analytics",
        "tool_url": "https://www.linkedin.com/analytics/",
        "connect_supported": True,
    },
    "Reels / Vídeo": {
        "step_id": "reels",
        "cred_keys": ("instagram", "youtube", "tiktok"),
        "auto_fetch": True,
        "tool_label": "IG / TikTok / YouTube Studio",
        "tool_url": "https://business.facebook.com/latest/insights",
        "connect_supported": True,
    },
    "Instagram Carrusel": {
        "step_id": "carousel",
        "cred_keys": ("instagram",),
        "auto_fetch": True,
        "tool_label": "Instagram Insights",
        "tool_url": "https://business.facebook.com/latest/insights",
        "connect_supported": True,
    },
    "Email Newsletter": {
        "step_id": "email",
        "cred_keys": ("email_brevo",),
        "auto_fetch": False,
        "tool_label": "Brevo / Hostinger Webmail",
        "tool_url": "https://app.brevo.com/",
        "connect_supported": True,
    },
    "Instagram Stories": {
        "step_id": "stories",
        "cred_keys": ("instagram",),
        "auto_fetch": True,
        "tool_label": "Instagram Insights (24h)",
        "tool_url": "https://business.facebook.com/latest/insights",
        "connect_supported": True,
    },
    "Google Business": {
        "step_id": "gmb",
        "cred_keys": ("google_business",),
        "auto_fetch": False,
        "tool_label": "Google Business Profile",
        "tool_url": "https://business.google.com/",
        "connect_supported": True,
    },
    "X / Twitter": {
        "step_id": "twitter",
        "cred_keys": (),
        "auto_fetch": False,
        "tool_label": "X Analytics",
        "tool_url": "https://analytics.x.com/",
        "connect_supported": False,
    },
    "Instagram": {
        "step_id": "carousel",
        "cred_keys": ("instagram",),
        "auto_fetch": True,
        "tool_label": "Instagram Insights",
        "tool_url": "https://business.facebook.com/latest/insights",
        "connect_supported": True,
    },
    "YouTube": {
        "step_id": "reels",
        "cred_keys": ("youtube",),
        "auto_fetch": True,
        "tool_label": "YouTube Studio",
        "tool_url": "https://studio.youtube.com/",
        "connect_supported": True,
    },
    "TikTok": {
        "step_id": "reels",
        "cred_keys": ("tiktok",),
        "auto_fetch": True,
        "tool_label": "TikTok Studio Analytics",
        "tool_url": "https://www.tiktok.com/tiktokstudio/analytics",
        "connect_supported": True,
    },
    "X": {
        "step_id": "twitter",
        "cred_keys": (),
        "auto_fetch": False,
        "tool_label": "X Analytics",
        "tool_url": "https://analytics.x.com/",
        "connect_supported": False,
    },
}


def _build_channel_metrics_meta(
    channel: str,
    canonical_url: str | None,
    cred_connected: dict[str, bool],
) -> dict[str, Any]:
    spec = CHANNEL_METRICS_TOOL_MAP.get(
        channel,
        {
            "step_id": None,
            "cred_keys": (),
            "auto_fetch": False,
            "tool_label": f"Estadísticas de {channel}",
            "tool_url": "",
            "connect_supported": False,
        },
    )
    cred_keys = tuple(spec.get("cred_keys") or ())
    platform_connected = any(cred_connected.get(k, False) for k in cred_keys)
    can_auto_fetch = bool(spec.get("auto_fetch")) and platform_connected
    has_url = bool((canonical_url or "").strip())
    return {
        "step_id": spec.get("step_id"),
        "platform_connected": platform_connected,
        "can_auto_fetch_metrics": can_auto_fetch,
        "missing_url": not has_url,
        "results_tool_label": str(spec.get("tool_label") or f"Métricas de {channel}"),
        "results_tool_url": str(spec.get("tool_url") or ""),
        "connect_supported": bool(spec.get("connect_supported")),
    }


@router.get("/analytics/overview")
async def analytics_overview(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    snapshots = (
        await db.execute(select(PerformanceSnapshot).order_by(desc(PerformanceSnapshot.recorded_at)))
    ).scalars().all()
    rules = (await db.execute(select(LearnedRule).order_by(desc(LearnedRule.created_at)).limit(20))).scalars().all()
    hooks = (await db.execute(select(HookVaultEntry).order_by(desc(HookVaultEntry.created_at)).limit(20))).scalars().all()

    latest_snap_by_post: dict[Any, PerformanceSnapshot] = {}
    for s in snapshots:
        if s.social_post_id not in latest_snap_by_post:
            latest_snap_by_post[s.social_post_id] = s

    all_projects = (
        await db.execute(select(ContentProject).order_by(desc(ContentProject.created_at)))
    ).scalars().all()
    projects_by_id = {p.id: p for p in all_projects}

    all_kits = (await db.execute(select(CampaignKit))).scalars().all()
    kits_by_project = {k.project_id: k for k in all_kits}

    published_social_posts = (
        await db.execute(
            select(SocialPost)
            .where(
                (SocialPost.publish_status == "PUBLISHED")
                | (SocialPost.external_platform_id.is_not(None))
            )
            .order_by(desc(SocialPost.published_at), desc(SocialPost.created_at))
        )
    ).scalars().all()

    step_to_channel_label = {
        "article": "Blog Web",
        "linkedin": "LinkedIn",
        "reels": "Reels / Vídeo",
        "carousel": "Instagram Carrusel",
        "email": "Email Newsletter",
        "stories": "Instagram Stories",
        "gmb": "Google Business",
        "twitter": "X / Twitter",
    }

    published_items: list[dict[str, Any]] = []
    covered_project_channels: set[tuple[Any, str]] = set()
    covered_project_ids: set[Any] = set()
    for sp in published_social_posts:
        proj = projects_by_id.get(sp.project_id)
        snap = latest_snap_by_post.get(sp.id)
        live_m = (sp.metadata_payload or {}).get("live_metrics") or {}
        covered_project_ids.add(sp.project_id)
        covered_project_channels.add((sp.project_id, sp.channel))
        views_val = snap.view_count if snap else int(live_m.get("views") or 0)
        likes_val = int(live_m.get("likes") or 0)
        comments_val = int(live_m.get("comments") or 0)
        shares_val = int(live_m.get("shares") or 0)
        clicks_val = int(live_m.get("web_clicks") or 0)
        leads_val = int(live_m.get("leads") or 0)
        published_items.append(
            {
                "post_id": str(sp.id),
                "project_id": str(sp.project_id),
                "asset_code": proj.asset_code if proj else "",
                "title": sp.title or (proj.working_title if proj else "Publicación"),
                "channel": sp.channel,
                "external_platform_id": sp.external_platform_id,
                "canonical_url": sp.canonical_url,
                "published_at": (sp.published_at or sp.created_at).isoformat() if (sp.published_at or sp.created_at) else None,
                "view_count": views_val,
                "likes": likes_val,
                "comments": comments_val,
                "shares": shares_val,
                "web_clicks": clicks_val,
                "leads": leads_val,
                "hold_rate_3s": snap.hold_rate_3s if snap else None,
                "completion_rate": snap.completion_rate if snap else None,
                "has_metrics": bool(
                    snap is not None or views_val > 0 or likes_val > 0 or clicks_val > 0 or leads_val > 0
                ),
                "metrics_source": str(live_m.get("source") or ("snapshot" if snap else "pending")),
            }
        )

    # Also include every channel marked as published inside the 8-step CampaignKit
    for kit in all_kits:
        proj = projects_by_id.get(kit.project_id)
        if not proj:
            continue
        pub_map = kit.published_channels if isinstance(kit.published_channels, dict) else {}
        for step_key, label in step_to_channel_label.items():
            entry = pub_map.get(step_key)
            is_pub = isinstance(entry, dict) and bool(entry.get("published"))
            if step_key == "article" and not is_pub and kit.article_status == "PUBLISHED":
                is_pub = True
            if not is_pub:
                continue
            if (proj.id, label) in covered_project_channels:
                continue
            covered_project_ids.add(proj.id)
            covered_project_channels.add((proj.id, label))
            pub_url = (
                str(entry.get("published_url") or "").strip()
                if isinstance(entry, dict)
                else ""
            ) or (kit.article_url if step_key == "article" else "")
            pub_at = (
                entry.get("published_at") if isinstance(entry, dict) else None
            ) or (kit.updated_at.isoformat() if kit.updated_at else proj.created_at.isoformat())
            published_items.append(
                {
                    "post_id": None,
                    "project_id": str(proj.id),
                    "asset_code": proj.asset_code,
                    "title": (kit.article_payload or {}).get("title") or proj.working_title,
                    "channel": label,
                    "external_platform_id": None,
                    "canonical_url": pub_url or None,
                    "published_at": pub_at,
                    "view_count": 0,
                    "likes": 0,
                    "comments": 0,
                    "shares": 0,
                    "web_clicks": 0,
                    "leads": 0,
                    "hold_rate_3s": None,
                    "completion_rate": None,
                    "has_metrics": False,
                    "metrics_source": "pending",
                }
            )

    for proj in all_projects:
        if proj.id in covered_project_ids:
            continue
        if proj.current_state in (FSMState.PUBLISHED_LIVE.value, FSMState.AUDITED_CLOSED_LOOP.value):
            primary_channel = (proj.target_platforms or ["LinkedIn"])[0]
            published_items.append(
                {
                    "post_id": None,
                    "project_id": str(proj.id),
                    "asset_code": proj.asset_code,
                    "title": proj.working_title,
                    "channel": primary_channel,
                    "external_platform_id": None,
                    "canonical_url": None,
                    "published_at": proj.updated_at.isoformat() if proj.updated_at else proj.created_at.isoformat(),
                    "view_count": 0,
                    "likes": 0,
                    "comments": 0,
                    "shares": 0,
                    "web_clicks": 0,
                    "leads": 0,
                    "hold_rate_3s": None,
                    "completion_rate": None,
                    "has_metrics": False,
                    "metrics_source": "pending",
                }
            )

    settings = get_settings()
    db_creds = {
        c.channel.lower(): c
        for c in (await db.execute(select(SocialCredential))).scalars().all()
    }
    li_ok = bool(_decrypted_cred_token(db_creds.get("linkedin")) or (settings.linkedin_access_token and not settings.linkedin_access_token.startswith("test_")))
    ig_ok = bool(_decrypted_cred_token(db_creds.get("instagram")) or (settings.instagram_access_token and not settings.instagram_access_token.startswith("test_")))
    yt_ok = bool(_decrypted_cred_token(db_creds.get("youtube")) or (settings.youtube_access_token and not settings.youtube_access_token.startswith("test_")))
    tt_ok = bool(_decrypted_cred_token(db_creds.get("tiktok")) or (settings.tiktok_access_token and not settings.tiktok_access_token.startswith("test_")))
    web_ok = bool(_decrypted_cred_token(db_creds.get("website_blog")) or os.environ.get("WEBSITE_BLOG_TOKEN"))
    email_ok = bool(_decrypted_cred_token(db_creds.get("email_brevo")) or os.environ.get("BREVO_API_KEY"))
    gmb_ok = bool(_decrypted_cred_token(db_creds.get("google_business")) or os.environ.get("GOOGLE_BUSINESS_TOKEN"))
    fc_ok = bool(_decrypted_cred_token(db_creds.get("firecrawl")) or settings.firecrawl_api_key or os.environ.get("FIRECRAWL_API_KEY"))

    cred_connected = {
        "linkedin": li_ok,
        "instagram": ig_ok,
        "youtube": yt_ok,
        "tiktok": tt_ok,
        "website_blog": web_ok,
        "email_brevo": email_ok,
        "google_business": gmb_ok,
        "firecrawl": fc_ok,
    }

    for item in published_items:
        item.update(
            _build_channel_metrics_meta(
                str(item.get("channel") or ""),
                item.get("canonical_url"),
                cred_connected,
            )
        )

    # Aggregate campaign-level summaries (from CampaignKit + live metrics)
    items_by_proj: dict[str, list[dict[str, Any]]] = {}
    for item in published_items:
        items_by_proj.setdefault(item["project_id"], []).append(item)

    campaign_summaries: list[dict[str, Any]] = []
    for proj in all_projects:
        kit = kits_by_project.get(proj.id)
        pid_str = str(proj.id)
        proj_items = items_by_proj.get(pid_str, [])
        pub_map = (kit.published_channels if kit and isinstance(kit.published_channels, dict) else {})
        pub_steps_count = sum(
            1 for v in pub_map.values() if isinstance(v, dict) and v.get("published")
        )
        if kit and kit.article_status == "PUBLISHED" and not (
            isinstance(pub_map.get("article"), dict) and pub_map["article"].get("published")
        ):
            pub_steps_count += 1
        if pub_steps_count == 0 and not proj_items:
            continue

        art = (kit.article_payload or {}) if kit else {}
        target_site = str(art.get("target_site") or ("kikegallego" if "kikegallego.com" in (kit.article_url if kit else "") else "kigaldev"))
        campaign_summaries.append(
            {
                "project_id": pid_str,
                "asset_code": proj.asset_code,
                "title": str(art.get("title") or proj.working_title),
                "target_site": target_site,
                "article_url": (kit.article_url if kit else "") or "",
                "published_steps_count": pub_steps_count,
                "published_channels": pub_map,
                "total_views": sum(int(i.get("view_count") or 0) for i in proj_items),
                "total_clicks": sum(int(i.get("web_clicks") or 0) for i in proj_items),
                "total_interactions": sum(
                    int(i.get("likes") or 0) + int(i.get("comments") or 0) + int(i.get("shares") or 0)
                    for i in proj_items
                ),
                "total_leads": sum(int(i.get("leads") or 0) for i in proj_items),
            }
        )

    channel_connections = [
        {
            "channel": "LinkedIn",
            "connected": li_ok,
            "account_name": db_creds["linkedin"].account_name if db_creds.get("linkedin") else "",
            "auto_sync_supported": True,
            "note": (
                "Conectado. Si LinkedIn restringe lectura automática por permiso Community Management, usa el botón de LinkedIn Analytics o anota métricas en 1 clic."
                if li_ok
                else "Conecta tu token OAuth de LinkedIn en Ajustes -> Lectura de Métricas."
            ),
        },
        {
            "channel": "Instagram",
            "connected": ig_ok,
            "account_name": db_creds["instagram"].account_name if db_creds.get("instagram") else "",
            "auto_sync_supported": True,
            "note": (
                "Listo para sincronizar reproducciones, alcance, likes, comentarios, guardados y compartidos vía Meta Graph API."
                if ig_ok
                else "Conecta tu cuenta Instagram Business/Creator en Ajustes -> Lectura de Métricas."
            ),
        },
        {
            "channel": "YouTube",
            "connected": yt_ok,
            "account_name": db_creds["youtube"].account_name if db_creds.get("youtube") else "",
            "auto_sync_supported": True,
            "note": (
                "Listo para sincronizar visualizaciones, likes y comentarios vía YouTube Data API v3."
                if yt_ok
                else "Pendiente: conecta YouTube OAuth (youtube.readonly) en Ajustes."
            ),
        },
        {
            "channel": "TikTok",
            "connected": tt_ok,
            "account_name": db_creds["tiktok"].account_name if db_creds.get("tiktok") else "",
            "auto_sync_supported": True,
            "note": (
                "Listo para sincronizar vistas, likes, comentarios y compartidos vía TikTok Display API."
                if tt_ok
                else "Pendiente: conecta TikTok API (video.list) en Ajustes."
            ),
        },
        {
            "channel": "Blog Web",
            "connected": web_ok,
            "account_name": db_creds["website_blog"].account_name if db_creds.get("website_blog") else "",
            "auto_sync_supported": False,
            "note": "Visitas y clics se revisan en Google Search Console / GA4 y se registran aquí.",
        },
        {
            "channel": "Email Newsletter",
            "connected": email_ok,
            "account_name": db_creds["email_brevo"].account_name if db_creds.get("email_brevo") else "",
            "auto_sync_supported": False,
            "note": "Aperturas y clics disponibles en Brevo o tu webmail Hostinger.",
        },
        {
            "channel": "Google Business",
            "connected": gmb_ok,
            "account_name": db_creds["google_business"].account_name if db_creds.get("google_business") else "",
            "auto_sync_supported": False,
            "note": "Visualizaciones y clics locales disponibles en Google Business Profile / Make.",
        },
        {
            "channel": "Firecrawl (Web)",
            "connected": fc_ok,
            "account_name": "",
            "auto_sync_supported": False,
            "note": "Investigación web y scraping SEO/GEO activos para el Paso 1.",
        },
    ]

    return {
        "snapshots": [
            {
                "id": str(s.id),
                "social_post_id": str(s.social_post_id),
                "window_type": s.window_type,
                "view_count": s.view_count,
                "hold_rate_3s": s.hold_rate_3s,
                "completion_rate": s.completion_rate,
                "watch_time_share": s.watch_time_share,
                "sends_per_reach": s.sends_per_reach,
                "dwell_time_seconds": s.dwell_time_seconds,
                "outlier_multiplier": s.outlier_multiplier,
                "retention_curve": s.retention_curve,
                "diagnosis_layer": s.diagnosis_layer,
                "rmta_classification": s.rmta_classification,
                "recommended_action": s.recommended_action,
            }
            for s in snapshots
        ],
        "learned_rules": [
            {
                "id": str(r.id),
                "rmta_classification": r.rmta_classification,
                "diagnosis_layer": r.diagnosis_layer,
                "rule_statement": r.rule_statement,
                "confidence_weight": r.confidence_weight,
                "created_at": r.created_at.isoformat(),
            }
            for r in rules
        ],
        "hook_vault": [
            {
                "id": str(h.id),
                "hook_text": h.hook_text,
                "hook_type": h.hook_type,
                "verdict": h.verdict,
                "observed_hold_rate": h.observed_hold_rate,
            }
            for h in hooks
        ],
        "published_posts": published_items,
        "campaign_summaries": campaign_summaries,
        "channel_connections": channel_connections,
    }


@router.post("/analytics/sync")
async def sync_analytics_from_networks(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """Pull real post metrics from connected social APIs (LinkedIn, Instagram, YouTube, TikTok)."""
    db_creds = {
        c.channel.lower(): c
        for c in (await db.execute(select(SocialCredential))).scalars().all()
    }
    posts = (
        await db.execute(
            select(SocialPost)
            .where(SocialPost.external_platform_id.is_not(None))
            .order_by(desc(SocialPost.published_at))
            .limit(30)
        )
    ).scalars().all()

    synced: list[dict[str, Any]] = []
    warnings: list[str] = []

    async with httpx.AsyncClient(timeout=20.0) as client:
        for sp in posts:
            ch = (sp.channel or "").lower()
            ext_id = (sp.external_platform_id or "").strip()
            if not ext_id:
                continue

            views = 0
            likes = 0
            comments = 0
            shares = 0
            fetched_any = False

            if ch == "linkedin":
                li_token = _decrypted_cred_token(db_creds.get("linkedin"))
                if not li_token:
                    warnings.append("LinkedIn: sin token configurado.")
                    continue
                headers = {
                    "Authorization": f"Bearer {li_token}",
                    "X-Restli-Protocol-Version": "2.0.0",
                    "LinkedIn-Version": "202405",
                }
                encoded_urn = urllib.parse.quote(ext_id, safe="")
                try:
                    r_act = await client.get(
                        f"https://api.linkedin.com/v2/socialActions/{encoded_urn}",
                        headers={"Authorization": f"Bearer {li_token}"},
                    )
                    if r_act.status_code == 200:
                        data = r_act.json()
                        likes = int((data.get("likesSummary") or {}).get("totalLikes") or 0)
                        comments = int((data.get("commentsSummary") or {}).get("totalFirstLevelComments") or 0)
                        fetched_any = True
                    elif r_act.status_code in (401, 403):
                        warnings.append(
                            f"LinkedIn ({(sp.title or '')[:40]}): API devolvió {r_act.status_code}. Tu app OAuth actual solo tiene permiso de publicación (w_member_social); para leer métricas automáticas LinkedIn exige aprobar el producto «Community Management API» (r_member_postAnalytics), o puedes introducir impresiones/likes en 1 clic abajo."
                        )
                except Exception as exc:
                    warnings.append(f"LinkedIn socialActions error: {sanitize_upstream_error(exc)}")

                try:
                    entity_key = "ugcPost" if "ugcPost" in ext_id else "share"
                    r_imp = await client.get(
                        f"https://api.linkedin.com/rest/memberCreatorPostAnalytics?q=entity&entity=({entity_key}:{encoded_urn})&queryType=IMPRESSION",
                        headers=headers,
                    )
                    if r_imp.status_code == 200:
                        elems = r_imp.json().get("elements") or []
                        if elems:
                            views = int(elems[0].get("count") or 0)
                            fetched_any = True
                except Exception as exc:
                    logger.debug("LinkedIn memberCreatorPostAnalytics skipped for %s: %s", ext_id, exc)

            elif ch == "instagram":
                ig_token = _decrypted_cred_token(db_creds.get("instagram"))
                if not ig_token:
                    warnings.append("Instagram: sin token configurado.")
                    continue
                ig_headers = {"Authorization": f"Bearer {ig_token}"}
                try:
                    r_media = await client.get(
                        f"https://graph.facebook.com/v21.0/{ext_id}",
                        params={"fields": "like_count,comments_count,media_type,permalink"},
                        headers=ig_headers,
                    )
                    if r_media.status_code == 200:
                        md = r_media.json()
                        likes = int(md.get("like_count") or 0)
                        comments = int(md.get("comments_count") or 0)
                        fetched_any = True
                    r_ins = await client.get(
                        f"https://graph.facebook.com/v21.0/{ext_id}/insights",
                        params={"metric": "plays,reach,shares,saved"},
                        headers=ig_headers,
                    )
                    if r_ins.status_code == 200:
                        for item in r_ins.json().get("data") or []:
                            val = int(((item.get("values") or [{}])[0]).get("value") or 0)
                            if item.get("name") in ("plays", "reach") and val > views:
                                views = val
                            elif item.get("name") == "shares":
                                shares = val
                        fetched_any = True
                except Exception as exc:
                    warnings.append(f"Instagram sync error: {sanitize_upstream_error(exc)}")

            elif ch == "youtube":
                yt_token = _decrypted_cred_token(db_creds.get("youtube"))
                if not yt_token:
                    continue
                try:
                    r_yt = await client.get(
                        "https://www.googleapis.com/youtube/v3/videos",
                        params={"part": "statistics", "id": ext_id},
                        headers={"Authorization": f"Bearer {yt_token}"},
                    )
                    if r_yt.status_code == 200:
                        items = r_yt.json().get("items") or []
                        if items:
                            st = items[0].get("statistics") or {}
                            views = int(st.get("viewCount") or 0)
                            likes = int(st.get("likeCount") or 0)
                            comments = int(st.get("commentCount") or 0)
                            fetched_any = True
                except Exception as exc:
                    warnings.append(f"YouTube sync error: {sanitize_upstream_error(exc)}")

            if fetched_any:
                meta = dict(sp.metadata_payload or {})
                meta["live_metrics"] = {
                    "views": views,
                    "likes": likes,
                    "comments": comments,
                    "shares": shares,
                    "source": f"{ch}_api",
                    "synced_at": datetime.now(timezone.utc).isoformat(),
                }
                sp.metadata_payload = meta

                existing_snap = (
                    await db.execute(
                        select(PerformanceSnapshot)
                        .where(
                            PerformanceSnapshot.social_post_id == sp.id,
                            PerformanceSnapshot.window_type == "7d",
                        )
                        .limit(1)
                    )
                ).scalar_one_or_none()
                sends_pct = round((shares / views) * 100.0, 2) if views > 0 and shares > 0 else None
                if existing_snap:
                    existing_snap.view_count = views
                    existing_snap.sends_per_reach = sends_pct
                    existing_snap.recorded_at = datetime.now(timezone.utc)
                else:
                    db.add(
                        PerformanceSnapshot(
                            social_post_id=sp.id,
                            window_type="7d",
                            view_count=views,
                            sends_per_reach=sends_pct,
                            retention_curve=[],
                        )
                    )
                synced.append(
                    {
                        "post_id": str(sp.id),
                        "channel": sp.channel,
                        "title": sp.title,
                        "views": views,
                        "likes": likes,
                        "comments": comments,
                        "shares": shares,
                    }
                )

    await db.commit()
    return {
        "ok": True,
        "synced_count": len(synced),
        "synced": synced,
        "warnings": list(dict.fromkeys(warnings)),
    }


@router.post("/analytics/snapshots/manual")
async def record_manual_analytics_snapshot(
    body: ManualAnalyticsSnapshotRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Record real metrics for any published post/project (ideal when LinkedIn API restricts r_member_postAnalytics)."""
    proj = (
        await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))
    ).scalar_one_or_none()
    if not proj:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")

    sp: SocialPost | None = None
    if body.social_post_id:
        sp = (
            await db.execute(select(SocialPost).where(SocialPost.id == body.social_post_id))
        ).scalar_one_or_none()
    if sp is None:
        sp = (
            await db.execute(
                select(SocialPost)
                .where(
                    SocialPost.project_id == proj.id,
                    SocialPost.channel == body.channel,
                )
                .limit(1)
            )
        ).scalar_one_or_none()
    if sp is None:
        sp = SocialPost(
            project_id=proj.id,
            channel=body.channel,
            title=proj.working_title,
            post_body=proj.context_notes or proj.working_title,
            canonical_url=body.canonical_url,
            publish_status="PUBLISHED",
            published_at=proj.updated_at or datetime.now(timezone.utc),
            metadata_payload={},
        )
        db.add(sp)
        await db.flush()
    else:
        if body.canonical_url and not sp.canonical_url:
            sp.canonical_url = body.canonical_url
        if sp.publish_status != "PUBLISHED":
            sp.publish_status = "PUBLISHED"
            sp.published_at = sp.published_at or datetime.now(timezone.utc)

    meta = dict(sp.metadata_payload or {})
    meta["live_metrics"] = {
        "views": body.view_count,
        "likes": body.likes,
        "comments": body.comments,
        "shares": body.shares,
        "web_clicks": body.web_clicks,
        "leads": body.leads,
        "source": "manual_verified",
        "synced_at": datetime.now(timezone.utc).isoformat(),
    }
    sp.metadata_payload = meta

    sends_pct = round((body.shares / body.view_count) * 100.0, 2) if body.view_count > 0 and body.shares > 0 else None
    existing_snap = (
        await db.execute(
            select(PerformanceSnapshot)
            .where(
                PerformanceSnapshot.social_post_id == sp.id,
                PerformanceSnapshot.window_type == body.window_type,
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    if existing_snap:
        existing_snap.view_count = body.view_count
        existing_snap.hold_rate_3s = body.hold_rate_3s
        existing_snap.completion_rate = body.completion_rate
        existing_snap.sends_per_reach = sends_pct
        existing_snap.recorded_at = datetime.now(timezone.utc)
    else:
        db.add(
            PerformanceSnapshot(
                social_post_id=sp.id,
                window_type=body.window_type,
                view_count=body.view_count,
                hold_rate_3s=body.hold_rate_3s,
                completion_rate=body.completion_rate,
                sends_per_reach=sends_pct,
                retention_curve=[],
            )
        )

    if proj.current_state != FSMState.AUDITED_CLOSED_LOOP.value:
        prev_state = proj.current_state
        proj.current_state = FSMState.AUDITED_CLOSED_LOOP.value
        history = list(proj.state_history or [])
        history.append(
            {
                "from": prev_state,
                "to": FSMState.AUDITED_CLOSED_LOOP.value,
                "agent": "AnalyticsManualEntry",
                "tier": 1,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
        proj.state_history = history

    await db.commit()
    return {
        "ok": True,
        "social_post_id": str(sp.id),
        "project_id": str(proj.id),
        "view_count": body.view_count,
        "likes": body.likes,
        "comments": body.comments,
        "shares": body.shares,
        "web_clicks": body.web_clicks,
        "leads": body.leads,
    }


@router.post("/analytics/watch-time-share", response_model=WatchTimeShareResponse)
async def compute_watch_time_share(body: WatchTimeShareRequest) -> WatchTimeShareResponse:
    return calculate_watch_time_share(body)


@router.post("/analytics/diagnose-rmta", response_model=RMTADiagnosisResponse)
async def diagnose_rmta_endpoint(
    body: RMTADiagnosisRequest,
    db: AsyncSession = Depends(get_db),
) -> RMTADiagnosisResponse:
    ws = await get_default_workspace(db)
    diag = diagnose_rmta(body)

    if body.persist_rule:
        db.add(
            LearnedRule(
                workspace_id=ws.id,
                project_id=body.project_id,
                rmta_classification=diag.rmta_classification,
                diagnosis_layer=diag.diagnosis_layer,
                rule_statement=diag.learned_rule_statement,
                confidence_weight=0.95 if diag.is_outlier_positive else 0.8,
            )
        )
        if body.social_post_id:
            db.add(
                PerformanceSnapshot(
                    social_post_id=body.social_post_id,
                    window_type=body.window_type,
                    view_count=body.views,
                    hold_rate_3s=body.hold_rate_3s,
                    completion_rate=body.completion_rate,
                    watch_time_share=body.watch_time_share,
                    sends_per_reach=body.sends_per_reach,
                    dwell_time_seconds=body.dwell_time_seconds,
                    outlier_multiplier=diag.views_factor_vs_baseline,
                    diagnosis_layer=diag.diagnosis_layer,
                    rmta_classification=diag.rmta_classification,
                    recommended_action=diag.recommended_action,
                )
            )
        if body.project_id:
            proj = (
                await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))
            ).scalar_one_or_none()
            if proj and proj.current_state == FSMState.PUBLISHED_LIVE.value:
                proj.current_state = FSMState.AUDITED_CLOSED_LOOP.value

        append_learned_rule_file(
            {
                "project_id": str(body.project_id) if body.project_id else None,
                "rmta_classification": diag.rmta_classification,
                "diagnosis_layer": diag.diagnosis_layer,
                "rule_statement": diag.learned_rule_statement,
            }
        )
        await record_audit(
            db=db,
            workspace_id=ws.id,
            project_id=body.project_id,
            action_type="CLOSED_LOOP_RMTA_AUDIT",
            agent_or_user_id="AnalyticsExperimenter",
            security_tier=1,
            operation_status="SUCCESS",
            payload={"rmta": diag.rmta_classification, "layer": diag.diagnosis_layer},
        )
        await db.commit()

        await broadcaster.broadcast(
            "RMTA_RULE_LEARNED",
            {
                "rmta": diag.rmta_classification,
                "layer": diag.diagnosis_layer,
                "rule": diag.learned_rule_statement,
            },
        )

    return diag


@router.patch("/analytics/published-link")
async def update_published_link(
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Attach or update the published URL on a confirmed publication (SocialPost + CampaignKit)."""
    raw_project_id = str(payload.get("project_id") or "").strip()
    channel = str(payload.get("channel") or "").strip()
    raw_url = str(payload.get("canonical_url") or "").strip()
    raw_post_id = str(payload.get("post_id") or "").strip()

    if not raw_project_id or not channel:
        raise HTTPException(status_code=400, detail="project_id y channel son obligatorios.")

    try:
        project_uuid = uuid.UUID(raw_project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="project_id inválido.") from exc

    clean_url = ""
    if raw_url:
        try:
            clean_url = validate_safe_http_url(raw_url, allow_private_in_dev=False)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Enlace no válido: {exc}") from exc

    proj = (
        await db.execute(select(ContentProject).where(ContentProject.id == project_uuid))
    ).scalar_one_or_none()
    if not proj:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")

    sp: SocialPost | None = None
    if raw_post_id:
        try:
            sp_uuid = uuid.UUID(raw_post_id)
            sp = (await db.execute(select(SocialPost).where(SocialPost.id == sp_uuid))).scalar_one_or_none()
        except ValueError:
            sp = None
    if sp is None:
        sp = (
            await db.execute(
                select(SocialPost)
                .where(SocialPost.project_id == project_uuid, SocialPost.channel == channel)
                .limit(1)
            )
        ).scalar_one_or_none()
    if sp is not None:
        sp.canonical_url = clean_url or None

    kit = (
        await db.execute(select(CampaignKit).where(CampaignKit.project_id == project_uuid))
    ).scalar_one_or_none()
    spec = CHANNEL_METRICS_TOOL_MAP.get(channel)
    step_id = str(spec["step_id"]) if spec and spec.get("step_id") else None
    if kit is not None and step_id:
        pub_map = dict(kit.published_channels or {})
        existing_entry = pub_map.get(step_id) if isinstance(pub_map.get(step_id), dict) else {}
        pub_map[step_id] = {
            "published": bool(existing_entry.get("published", True)),
            "skipped": False,
            "published_url": clean_url,
            "published_at": existing_entry.get("published_at") or datetime.now(timezone.utc).isoformat(),
            "notes": existing_entry.get("notes") or "",
        }
        kit.published_channels = pub_map
        if step_id == "article" and clean_url:
            kit.article_url = clean_url

    await db.commit()
    return {
        "ok": True,
        "project_id": raw_project_id,
        "channel": channel,
        "step_id": step_id,
        "canonical_url": clean_url,
    }
