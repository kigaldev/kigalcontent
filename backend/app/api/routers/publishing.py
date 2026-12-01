"""Metricool-Style Publishing Scheduler, Calendar, Best Times, Autolists & Media Hosting router."""

from __future__ import annotations

import base64
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_default_workspace, record_audit
from app.api.serializers import serialize_social_post
from app.api.ws import broadcaster
from app.core.config import get_settings
from app.core.security import HITLSecurityManager
from app.core.url_safety import sanitize_upstream_error, validate_media_upload
from app.db.session import get_db
from app.models.entities import (
    Autolist,
    AutolistItem,
    ContentProject,
    PerformanceSnapshot,
    PublishingMediaAsset,
    SocialPost,
)
from app.schemas.contracts import (
    AutolistCreateRequest,
    AutolistItemCreateRequest,
    AutolistItemResponse,
    AutolistResponse,
    AutolistUpdateRequest,
    BestTimeHeatmapResponse,
    ComposerPostCreateRequest,
    ContentFormat,
    ConversionGoal,
    DurationPreset,
    FSMState,
    PublishingCalendarResponse,
    PublishingMediaUploadRequest,
    ScheduleUpdateRequest,
    SocialChannel,
    SocialPostResponse,
    TAMClassification,
)
from app.services.publishing_scheduler import (
    RATE_LIMITED_STATUS,
    channel_pause_message,
    compute_best_time_heatmap,
    get_channel_pause_until,
    project_autolist_slots,
    rate_limit_audit_payload,
    register_channel_pause,
    resolve_effective_social_credential,
    run_due_scheduled_posts,
)
from app.services.social_connectors import (
    SocialPublishError,
    SocialRateLimitError,
    get_connector_for_channel,
    validate_preflight,
)

router = APIRouter()


def _normalize_dt_utc(dt: datetime | None, tz_name: str = "Europe/Madrid") -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        try:
            tz_obj = ZoneInfo((tz_name or "Europe/Madrid").strip() or "Europe/Madrid")
        except (ZoneInfoNotFoundError, KeyError, ValueError):
            tz_obj = timezone.utc
        return dt.replace(tzinfo=tz_obj).astimezone(timezone.utc)
    return dt.astimezone(timezone.utc)


def _parse_calendar_bound(raw: str | None, is_end: bool = False) -> datetime | None:
    if not raw or not raw.strip():
        return None
    txt = re.sub(r" (\d{2}:\d{2})$", r"+\1", raw.strip())
    is_date_only = len(txt) == 10 and "T" not in txt and " " not in txt
    try:
        parsed = datetime.fromisoformat(txt.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Fecha inválida en calendario: {raw}") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    else:
        parsed = parsed.astimezone(timezone.utc)
    if is_date_only and is_end:
        parsed = parsed.replace(hour=23, minute=59, second=59)
    return parsed


def _compute_scheduled_hitl_ttl(scheduled_utc: datetime | None) -> int:
    if scheduled_utc is None:
        return 3600
    delta = int((scheduled_utc - datetime.now(timezone.utc)).total_seconds())
    return max(3600, min(180 * 86400, delta + 7200))


def _canonical_channel_name(raw_channel: str) -> str:
    lookup = {
        "youtube": SocialChannel.YOUTUBE.value,
        "instagram": SocialChannel.INSTAGRAM.value,
        "tiktok": SocialChannel.TIKTOK.value,
        "linkedin": SocialChannel.LINKEDIN.value,
    }
    return lookup.get(raw_channel.strip().lower(), raw_channel.strip() or SocialChannel.LINKEDIN.value)


async def _load_autolist(db: AsyncSession, autolist_id: uuid.UUID) -> Autolist:
    row = (
        await db.execute(
            select(Autolist)
            .options(selectinload(Autolist.items))
            .where(Autolist.id == autolist_id)
        )
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Autolist not found.")
    return row


@router.get("/publishing/calendar", response_model=PublishingCalendarResponse)
async def get_publishing_calendar(
    start: str | None = None,
    end: str | None = None,
    channel: str | None = None,
    tz_param: str = Query(default="Europe/Madrid", alias="timezone"),
    db: AsyncSession = Depends(get_db),
) -> PublishingCalendarResponse:
    """Return scheduled/draft/published SocialPosts, projected Autolist slots, and connected channels."""
    now_utc = datetime.now(timezone.utc)
    default_start = (now_utc - timedelta(days=now_utc.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    start_dt = _parse_calendar_bound(start, is_end=False) or default_start
    end_dt = _parse_calendar_bound(end, is_end=True) or (start_dt + timedelta(days=30))

    if end_dt < start_dt:
        raise HTTPException(status_code=400, detail="La fecha 'end' no puede ser anterior a 'start'.")
    if (end_dt - start_dt).days > 366:
        raise HTTPException(status_code=400, detail="El rango máximo permitido en el calendario es de 366 días.")

    channel_filter = channel.strip().lower() if channel and channel.strip() and channel.strip().upper() != "ALL" else None
    effective_col = func.coalesce(SocialPost.scheduled_at, SocialPost.published_at)

    stmt = (
        select(SocialPost, ContentProject)
        .join(ContentProject, SocialPost.project_id == ContentProject.id)
        .where(
            or_(
                effective_col.between(start_dt - timedelta(days=1), end_dt + timedelta(days=1)),
                (
                    SocialPost.scheduled_at.is_(None)
                    & SocialPost.published_at.is_(None)
                    & SocialPost.publish_status.in_(("DRAFT", "MANUAL_REMINDER", "READY_FOR_HITL"))
                ),
            )
        )
        .order_by(SocialPost.scheduled_at.asc(), desc(SocialPost.created_at))
    )
    if channel_filter:
        stmt = stmt.where(func.lower(SocialPost.channel) == channel_filter)

    rows = (await db.execute(stmt)).all()

    calendar_posts: list[SocialPostResponse] = []
    for sp, proj in rows:
        if channel_filter and sp.channel.lower() != channel_filter:
            continue
        effective_dt = sp.scheduled_at or sp.published_at
        if effective_dt is not None:
            eff_utc = _normalize_dt_utc(effective_dt)
            if eff_utc is not None and not (start_dt <= eff_utc <= end_dt):
                continue
        elif sp.publish_status not in ("DRAFT", "MANUAL_REMINDER", "READY_FOR_HITL"):
            continue
        calendar_posts.append(serialize_social_post(sp, proj))

    autolists = (
        (
            await db.execute(
                select(Autolist)
                .options(selectinload(Autolist.items))
                .where(Autolist.is_active.is_(True))
            )
        )
        .scalars()
        .all()
    )
    projected_slots = project_autolist_slots(list(autolists), start_dt, end_dt)
    if channel_filter:
        projected_slots = [
            s for s in projected_slots if str(s.get("channel", "")).lower() == channel_filter
        ]

    connected_channels: dict[str, dict[str, Any]] = {}
    for ch_name in ("YouTube", "Instagram", "TikTok", "LinkedIn"):
        token, urn, source, account_name = await resolve_effective_social_credential(
            db, ch_name.lower()
        )
        connected_channels[ch_name] = {
            "configured": bool(token),
            "account_name": account_name or "",
            "source": source,
            "person_urn": urn if (urn and urn != "urn:li:person:creator-001") else "",
        }

    return PublishingCalendarResponse(
        posts=calendar_posts,
        projected_autolist_slots=projected_slots,
        connected_channels=connected_channels,
        timezone=tz_param,
    )


@router.post("/publishing/posts")
async def create_publishing_posts(
    body: ComposerPostCreateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Create multi-channel draft, manual reminder, scheduled, or immediate posts from Composer."""
    mode = body.publish_mode.strip().upper()
    if mode not in ("DRAFT", "SCHEDULED", "MANUAL_REMINDER", "PUBLISH_NOW"):
        raise HTTPException(status_code=400, detail=f"publish_mode no soportado: {body.publish_mode}")

    scheduled_utc = _normalize_dt_utc(body.scheduled_at, body.timezone)
    if mode == "SCHEDULED" and scheduled_utc is None:
        raise HTTPException(
            status_code=400,
            detail="Debes especificar una fecha/hora (scheduled_at) para programar la publicación.",
        )

    ws = await get_default_workspace(db)
    if body.project_id is not None:
        project = (
            await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))
        ).scalar_one_or_none()
        if not project:
            raise HTTPException(status_code=404, detail="Project not found.")
    else:
        first_line = " ".join(body.post_body.strip().splitlines()[:1])[:80]
        working_title = (body.title or first_line or "Publicación Programada").strip()[:255]
        asset_code = f"PUB-{uuid.uuid4().hex[:5].upper()}"
        target_platforms = list(dict.fromkeys(ch.value for ch in body.channels))
        project = ContentProject(
            workspace_id=ws.id,
            asset_code=asset_code,
            working_title=working_title,
            target_duration=DurationPreset.STANDARD_SHORT.value,
            conversion_goal=ConversionGoal.EMAIL_LEAD_CAPTURE.value,
            current_state=FSMState.HITL_PENDING_PUBLISH.value,
            ice_score=8.0,
            tam_classification=TAMClassification.CORE_80.value,
            source_origin="publishing_composer",
            target_platforms=target_platforms,
            content_format=(
                ContentFormat.TEXT_ONLY.value
                if body.visual_mode == "NONE"
                else ContentFormat.TEXT_AND_VIDEO.value
            ),
            state_history=[
                {"from": "INIT", "to": FSMState.HITL_PENDING_PUBLISH.value, "agent": "PublishingComposer", "tier": 1}
            ],
            temporal_workflow_id=f"wf-pub-{asset_code.lower()}",
        )
        db.add(project)
        await db.flush()

    requires_hitl = mode == "PUBLISH_NOW" or (mode == "SCHEDULED" and body.auto_publish)
    sec_mgr = HITLSecurityManager()
    approval_token: str | None = body.hitl_token
    if requires_hitl and not approval_token:
        ttl_seconds = _compute_scheduled_hitl_ttl(scheduled_utc)
        issued = sec_mgr.issue_hitl_token(
            project_id=str(project.id),
            tier=3,
            action="publish_all_channels",
            actor="creator",
            ttl_seconds=ttl_seconds,
        )
        approval_token = issued["token"]

    unique_channels = list(dict.fromkeys(body.channels))
    created_posts: list[SocialPost] = []
    publications: list[dict[str, Any]] = []
    ip_addr = request.client.host if request.client else "127.0.0.1"

    for ch in unique_channels:
        override = (
            body.per_channel_overrides.get(ch.value)
            or body.per_channel_overrides.get(ch.value.lower())
            or {}
        )
        ch_title = override.get("title") if "title" in override and override.get("title") is not None else body.title
        ch_body = str(override.get("post_body") or body.post_body)
        ch_first_comment = (
            override.get("first_comment") if "first_comment" in override else body.first_comment
        )

        post_payload = {
            "title": ch_title,
            "post_body": ch_body,
            "first_comment": ch_first_comment,
            "hashtags": body.hashtags,
            "metadata_payload": {
                "visual_mode": body.visual_mode,
                "media_url": body.media_url,
                "auto_first_comment": bool(ch_first_comment),
                "source": "publishing_composer",
            },
        }
        pf = validate_preflight(ch, post_payload)

        if mode == "DRAFT":
            pub_status = "DRAFT"
            auto_pub = body.auto_publish
        elif mode == "MANUAL_REMINDER":
            pub_status = "MANUAL_REMINDER"
            auto_pub = False
        elif mode == "SCHEDULED":
            pub_status = "SCHEDULED"
            auto_pub = body.auto_publish
        else:
            pub_status = "SCHEDULED"
            auto_pub = True

        sp = SocialPost(
            project_id=project.id,
            channel=ch.value,
            title=ch_title,
            post_body=ch_body,
            first_comment=ch_first_comment,
            hashtags=body.hashtags,
            metadata_payload=post_payload["metadata_payload"],
            preflight_warnings=pf.warnings + pf.blocking_errors,
            preflight_passed=pf.passed,
            publish_status=pub_status,
            scheduled_at=scheduled_utc,
            hitl_approval_token=approval_token,
            auto_publish=auto_pub,
            timezone=body.timezone or "Europe/Madrid",
        )
        db.add(sp)
        await db.flush()

        paused_until = await get_channel_pause_until(db, ch.value) if mode == "PUBLISH_NOW" else None
        if paused_until is not None:
            pause_msg = channel_pause_message(ch.value, paused_until)
            sp.publish_status = "FAILED"
            sp.publish_error = pause_msg
            publications.append(
                {
                    "channel": ch.value,
                    "status": RATE_LIMITED_STATUS,
                    "error": pause_msg,
                    "retry_after": max(1, int((paused_until - datetime.now(timezone.utc)).total_seconds())),
                }
            )
        elif mode == "PUBLISH_NOW":
            eff_token, eff_urn, _, _ = await resolve_effective_social_credential(db, ch.value.lower())
            connector = get_connector_for_channel(
                ch,
                access_token_override=eff_token or None,
                person_urn_override=eff_urn or None,
            )
            try:
                pub_res = await connector.publish(
                    project_id=str(project.id),
                    payload=post_payload,
                    hitl_token=approval_token,
                    actor="creator",
                    security_manager=sec_mgr,
                )
                if pub_res.get("status") != "PUBLISHED":
                    raise SocialPublishError(
                        str(pub_res.get("message") or f"{ch.value}: no publicado ({pub_res.get('status')}).")
                    )
                sp.external_platform_id = pub_res["external_platform_id"]
                sp.canonical_url = pub_res.get("canonical_url")
                sp.publish_status = "PUBLISHED"
                sp.published_at = datetime.now(timezone.utc)
                sp.publish_error = None
                publications.append(pub_res)

                await record_audit(
                    db=db,
                    workspace_id=project.workspace_id,
                    project_id=project.id,
                    action_type=f"PUBLISH_{ch.value.upper()}",
                    agent_or_user_id="creator",
                    security_tier=3,
                    operation_status="SUCCESS",
                    hitl_token_id=approval_token,
                    payload=pub_res,
                    ip_source=ip_addr,
                )
                await db.commit()
            except SocialRateLimitError as exc:
                resume_at = register_channel_pause(ch.value, exc.retry_after)
                sp.publish_status = "FAILED"
                sp.publish_error = f"{exc} Se podrá reintentar a partir de {resume_at.isoformat()}."
                publications.append(
                    {
                        "channel": ch.value,
                        "status": RATE_LIMITED_STATUS,
                        "error": str(exc),
                        "retry_after": int(exc.retry_after),
                    }
                )
                await record_audit(
                    db=db,
                    workspace_id=project.workspace_id,
                    project_id=project.id,
                    action_type=f"PUBLISH_{ch.value.upper()}",
                    agent_or_user_id="creator",
                    security_tier=3,
                    operation_status=RATE_LIMITED_STATUS,
                    hitl_token_id=approval_token,
                    payload=rate_limit_audit_payload(ch.value, str(exc), exc.retry_after, resume_at),
                    ip_source=ip_addr,
                )
            except Exception as exc:
                resp = getattr(exc, "response", None)
                err_msg = (
                    f"Error API {ch.value} ({resp.status_code}): {sanitize_upstream_error(resp.text, 300)}"
                    if resp is not None
                    else sanitize_upstream_error(exc, 300)
                )
                sp.publish_status = "FAILED"
                sp.publish_error = err_msg
                publications.append({"channel": ch.value, "status": "FAILED", "error": err_msg})
                await record_audit(
                    db=db,
                    workspace_id=project.workspace_id,
                    project_id=project.id,
                    action_type=f"PUBLISH_{ch.value.upper()}",
                    agent_or_user_id="creator",
                    security_tier=3,
                    operation_status="FAILED",
                    hitl_token_id=approval_token,
                    payload={"error": err_msg},
                    ip_source=ip_addr,
                )

        created_posts.append(sp)

    if mode == "PUBLISH_NOW" and all(p.publish_status == "PUBLISHED" for p in created_posts):
        project.current_state = FSMState.PUBLISHED_LIVE.value

    if mode != "PUBLISH_NOW":
        await record_audit(
            db=db,
            workspace_id=project.workspace_id,
            project_id=project.id,
            action_type=f"COMPOSER_{mode}_POSTS",
            agent_or_user_id="creator",
            security_tier=3 if requires_hitl else 1,
            operation_status="SUCCESS",
            hitl_token_id=approval_token,
            payload={
                "channels": [c.value for c in unique_channels],
                "scheduled_at": scheduled_utc.isoformat() if scheduled_utc else None,
                "auto_publish": body.auto_publish,
            },
            ip_source=ip_addr,
        )

    await db.commit()
    for sp in created_posts:
        await db.refresh(sp)

    serialized = [serialize_social_post(sp, project).model_dump(mode="json") for sp in created_posts]
    await broadcaster.broadcast(
        "PUBLISHING_POSTS_CREATED",
        {"created_count": len(serialized), "mode": mode, "project_id": str(project.id)},
    )
    return {
        "created_count": len(serialized),
        "posts": serialized,
        "publications": publications,
    }


@router.patch("/publishing/schedule/{post_id}", response_model=SocialPostResponse)
async def reschedule_publishing_post(
    post_id: uuid.UUID,
    body: ScheduleUpdateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> SocialPostResponse:
    """Reschedule a post (drag & drop), toggle auto_publish, and renew Tier 3 HITL token if needed."""
    post = (await db.execute(select(SocialPost).where(SocialPost.id == post_id))).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Social post not found.")

    project = (
        await db.execute(select(ContentProject).where(ContentProject.id == post.project_id))
    ).scalar_one_or_none()

    if "timezone" in body.model_fields_set and body.timezone:
        post.timezone = body.timezone.strip()
    if "auto_publish" in body.model_fields_set and body.auto_publish is not None:
        post.auto_publish = body.auto_publish
    if "scheduled_at" in body.model_fields_set:
        post.scheduled_at = _normalize_dt_utc(body.scheduled_at, post.timezone)
    if "publish_status" in body.model_fields_set and body.publish_status:
        allowed_statuses = {"DRAFT", "SCHEDULED", "MANUAL_REMINDER", "READY_FOR_HITL", "PUBLISHED", "FAILED"}
        if body.publish_status not in allowed_statuses:
            raise HTTPException(status_code=400, detail=f"Estado inválido: {body.publish_status}")
        post.publish_status = body.publish_status
        if body.publish_status == "PUBLISHED":
            post.publish_error = None
            post.published_at = post.published_at or datetime.now(timezone.utc)

    if post.publish_status == "SCHEDULED" and post.auto_publish:
        scheduled_utc = _normalize_dt_utc(post.scheduled_at, post.timezone)
        if scheduled_utc is None:
            raise HTTPException(
                status_code=400,
                detail="scheduled_at es obligatorio cuando el estado es SCHEDULED con auto_publish.",
            )
        sec_mgr = HITLSecurityManager()
        action = f"publish_{post.channel.lower()}"

        if body.hitl_token:
            post.hitl_approval_token = body.hitl_token
        else:
            needs_new_token = not post.hitl_approval_token
            if post.hitl_approval_token:
                verif = sec_mgr.verify_hitl_token(
                    token=post.hitl_approval_token,
                    project_id=str(post.project_id),
                    required_tier=3,
                    action=action,
                    actor="creator",
                )
                if not verif.valid or int(scheduled_utc.timestamp()) + 3600 > verif.expires_at:
                    needs_new_token = True
            if needs_new_token:
                issued = sec_mgr.issue_hitl_token(
                    project_id=str(post.project_id),
                    tier=3,
                    action="publish_all_channels",
                    actor="creator",
                    ttl_seconds=_compute_scheduled_hitl_ttl(scheduled_utc),
                )
                post.hitl_approval_token = issued["token"]

    if project is not None:
        await record_audit(
            db=db,
            workspace_id=project.workspace_id,
            project_id=project.id,
            action_type="RESCHEDULE_SOCIAL_POST",
            agent_or_user_id="creator",
            security_tier=3 if (post.publish_status == "SCHEDULED" and post.auto_publish) else 1,
            operation_status="SUCCESS",
            hitl_token_id=post.hitl_approval_token,
            payload={
                "post_id": str(post.id),
                "scheduled_at": post.scheduled_at.isoformat() if post.scheduled_at else None,
                "auto_publish": post.auto_publish,
                "publish_status": post.publish_status,
            },
            ip_source=request.client.host if request.client else "127.0.0.1",
        )

    await db.commit()
    await db.refresh(post)
    return serialize_social_post(post, project)


@router.delete("/publishing/posts/{post_id}")
async def delete_publishing_post(
    post_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    post = (await db.execute(select(SocialPost).where(SocialPost.id == post_id))).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Social post not found.")
    await db.delete(post)
    await db.commit()
    return {"deleted": True, "post_id": str(post_id)}


@router.get("/publishing/best-times", response_model=BestTimeHeatmapResponse)
async def get_publishing_best_times(
    channel: str = "LinkedIn",
    tz_param: str = Query(default="Europe/Madrid", alias="timezone"),
    db: AsyncSession = Depends(get_db),
) -> BestTimeHeatmapResponse:
    """Return 7x24 Best Time to Post audience heatmap combining DB snapshots and channel curves."""
    canonical = _canonical_channel_name(channel)
    snapshots = (
        (
            await db.execute(
                select(PerformanceSnapshot)
                .join(SocialPost, PerformanceSnapshot.social_post_id == SocialPost.id)
                .where(SocialPost.channel == canonical)
            )
        )
        .scalars()
        .all()
    )
    return compute_best_time_heatmap(channel=canonical, snapshots=list(snapshots), tz=tz_param)


@router.get("/publishing/autolists", response_model=list[AutolistResponse])
async def list_autolists(db: AsyncSession = Depends(get_db)) -> list[AutolistResponse]:
    rows = (
        (
            await db.execute(
                select(Autolist)
                .options(selectinload(Autolist.items))
                .order_by(desc(Autolist.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [AutolistResponse.model_validate(r) for r in rows]


@router.post("/publishing/autolists", response_model=AutolistResponse)
async def create_autolist(
    body: AutolistCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> AutolistResponse:
    ws = await get_default_workspace(db)
    al = Autolist(
        workspace_id=ws.id,
        name=body.name.strip(),
        description=body.description.strip(),
        channels=[_canonical_channel_name(c) for c in body.channels],
        schedule_slots=body.schedule_slots,
        timezone=body.timezone or "Europe/Madrid",
        is_active=body.is_active,
        repeat_loop=body.repeat_loop,
    )
    db.add(al)
    await db.commit()
    loaded = await _load_autolist(db, al.id)
    return AutolistResponse.model_validate(loaded)


@router.put("/publishing/autolists/{autolist_id}", response_model=AutolistResponse)
async def update_autolist(
    autolist_id: uuid.UUID,
    body: AutolistUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> AutolistResponse:
    al = await _load_autolist(db, autolist_id)
    if body.name is not None:
        al.name = body.name.strip()
    if body.description is not None:
        al.description = body.description.strip()
    if body.channels is not None:
        al.channels = [_canonical_channel_name(c) for c in body.channels]
    if body.schedule_slots is not None:
        al.schedule_slots = body.schedule_slots
    if body.timezone is not None:
        al.timezone = body.timezone.strip() or "Europe/Madrid"
    if body.is_active is not None:
        al.is_active = body.is_active
    if body.repeat_loop is not None:
        al.repeat_loop = body.repeat_loop

    await db.commit()
    loaded = await _load_autolist(db, al.id)
    return AutolistResponse.model_validate(loaded)


@router.delete("/publishing/autolists/{autolist_id}")
async def delete_autolist(
    autolist_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    al = (await db.execute(select(Autolist).where(Autolist.id == autolist_id))).scalar_one_or_none()
    if not al:
        raise HTTPException(status_code=404, detail="Autolist not found.")
    await db.delete(al)
    await db.commit()
    return {"deleted": True, "autolist_id": str(autolist_id)}


@router.post("/publishing/autolists/{autolist_id}/items", response_model=AutolistItemResponse)
async def add_autolist_item(
    autolist_id: uuid.UUID,
    body: AutolistItemCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> AutolistItemResponse:
    al = await _load_autolist(db, autolist_id)
    if body.project_id is not None:
        proj = (
            await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))
        ).scalar_one_or_none()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found.")

    next_pos = body.position
    if next_pos is None:
        next_pos = max((it.position for it in al.items), default=-1) + 1

    item = AutolistItem(
        autolist_id=al.id,
        project_id=body.project_id,
        title=body.title,
        post_body=body.post_body,
        first_comment=body.first_comment,
        media_url=body.media_url,
        position=next_pos,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return AutolistItemResponse.model_validate(item)


@router.delete("/publishing/autolists/{autolist_id}/items/{item_id}")
async def delete_autolist_item(
    autolist_id: uuid.UUID,
    item_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    item = (
        await db.execute(
            select(AutolistItem).where(
                AutolistItem.id == item_id,
                AutolistItem.autolist_id == autolist_id,
            )
        )
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Autolist item not found.")
    await db.delete(item)
    await db.commit()
    return {"deleted": True, "item_id": str(item_id)}


@router.post("/publishing/scheduler/tick")
async def trigger_publishing_scheduler_tick(
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Manually trigger one scheduler pass to dispatch due scheduled posts."""
    results = await run_due_scheduled_posts(db)
    return {"processed_count": len(results), "results": results}


@router.post("/publishing/media/upload")
async def upload_publishing_media(
    body: PublishingMediaUploadRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Persist an uploaded image/video in DB (with MIME + magic-byte validation) and return a public URL."""
    raw_b64 = body.data_base64.strip()
    if "," in raw_b64 and raw_b64.lower().startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]

    try:
        decoded = base64.b64decode(raw_b64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Imagen base64 inválida.") from exc

    if len(decoded) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="El archivo supera el límite de 25 MB.")

    try:
        safe_mime, ext = validate_media_upload(decoded, body.content_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Archivo multimedia no permitido: {exc}") from exc

    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(body.filename or f"slide.{ext}").name)[:120]
    asset = PublishingMediaAsset(
        filename=safe_name or f"slide.{ext}",
        content_type=safe_mime,
        data_b64=raw_b64,
        size_bytes=len(decoded),
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)

    settings = get_settings()
    base_url = (
        settings.public_base_url.strip().rstrip("/")
        if settings.public_base_url
        else str(request.base_url).rstrip("/")
    )
    public_url = f"{base_url}/api/v1/publishing/media/{asset.id}.{ext}"

    return {
        "id": str(asset.id),
        "filename": asset.filename,
        "content_type": asset.content_type,
        "size_bytes": asset.size_bytes,
        "url": public_url,
    }


@router.get("/publishing/media/{asset_filename}")
async def serve_publishing_media(
    asset_filename: str,
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Serve persisted publishing images over public HTTPS with strict anti-XSS response headers."""
    if ".." in asset_filename or "/" in asset_filename or "\\" in asset_filename:
        raise HTTPException(status_code=400, detail="Nombre de recurso inválido.")

    stem = asset_filename.split(".", 1)[0]
    try:
        asset_uuid = uuid.UUID(stem)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Recurso multimedia no encontrado.") from exc

    asset = (
        await db.execute(select(PublishingMediaAsset).where(PublishingMediaAsset.id == asset_uuid))
    ).scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Recurso multimedia no encontrado.")

    raw_bytes = base64.b64decode(asset.data_b64)
    return Response(
        content=raw_bytes,
        media_type=asset.content_type or "image/jpeg",
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "X-Frame-Options": "DENY",
        },
    )
