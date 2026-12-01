"""KigalChat & ManyChat DM automation router."""

from __future__ import annotations

import logging
import unicodedata
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import inspect as sa_inspect
from sqlalchemy import select
from sqlalchemy import text as sa_text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import record_audit
from app.api.serializers import serialize_creator_profile
from app.api.ws import broadcaster
from app.db.session import get_db
from app.models.entities import CreatorProfile
from app.schemas.contracts import (
    CreatorProfileSchema,
    KigalChatFunnelRow,
    KigalChatInteraction,
    KigalChatStatus,
    LeadMagnetItem,
    ManyChatTriggerRequest,
    ManyChatTriggerResponse,
    ManyChatTriggerRule,
)

router = APIRouter()
logger = logging.getLogger(__name__)

_KEYWORD_STRIP_MARKS = {"\u0300", "\u0301", "\u0302", "\u0308"}


def _normalize_keyword_text(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value)
    return "".join(ch for ch in decomposed if ch not in _KEYWORD_STRIP_MARKS).lower()


def _is_word_char(ch: str) -> bool:
    return unicodedata.category(ch)[0] in ("L", "M", "N")


def matches_keyword(text: str, keyword: str) -> bool:
    """Whole-word match: GUIA matches 'guía!!' and 'quiero la guia', never 'guias', 'GUIAR' or 'seguía'."""
    k = _normalize_keyword_text(keyword.strip())
    if not k:
        return False
    haystack = _normalize_keyword_text(text)
    start = haystack.find(k)
    while start != -1:
        end = start + len(k)
        before_ok = start == 0 or not _is_word_char(haystack[start - 1])
        after_ok = end == len(haystack) or not _is_word_char(haystack[end])
        if before_ok and after_ok:
            return True
        start = haystack.find(k, start + 1)
    return False


def _build_kigalchat_public_reply(
    username: str,
    keyword: str,
    lead_magnet_title: str,
    variant_seed: int = 0,
) -> str:
    handle = username if username.startswith("@") else f"@{username}"
    templates = [
        f"¡Enviado por DM {handle}! 📩 Revisa tus mensajes (o solicitudes) para abrir {lead_magnet_title}.",
        f"{handle} te acabo de mandar {lead_magnet_title} por privado ✨ Échale un ojo a tu bandeja.",
        f"¡Listo {handle}! 🚀 Ya tienes el acceso directo a {lead_magnet_title} en tu DM.",
        f"Recibido '{keyword}' {handle} 🙌 Te dejé {lead_magnet_title} en mensajes directos.",
        f"¡Hecho {handle}! 💡 Revisa tu bandeja de DM, ahí tienes {lead_magnet_title}.",
    ]
    return templates[variant_seed % len(templates)]


def _resolve_rule_lead_magnet(
    rule: ManyChatTriggerRule,
    profile: CreatorProfileSchema,
) -> tuple[LeadMagnetItem | None, str, str]:
    linked_lm = next((lm for lm in profile.lead_magnets if lm.id == rule.lead_magnet_id), None)
    if linked_lm:
        return linked_lm, linked_lm.title, linked_lm.delivery_url
    return None, "tu recurso", ""


def _pg_text_array(value: Any) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        return [k.strip('"') for k in value.strip("{}").split(",") if k]
    return [str(k) for k in value]


async def _bot_tables_present(db: AsyncSession) -> tuple[bool, bool]:
    def _check(sync_session: Any) -> tuple[bool, bool]:
        insp = sa_inspect(sync_session.connection())
        tables = set(insp.get_table_names())
        core = {"bot_accounts", "bot_rules", "bot_sent"} <= tables
        try:
            views = set(insp.get_view_names())
        except Exception as exc:
            logger.debug("Could not inspect SQL views: %s", exc)
            views = set()
        return core, "bot_embudo_7d" in views

    return await db.run_sync(_check)


@router.post("/manychat/trigger", response_model=ManyChatTriggerResponse)
@router.post("/manychat/webhook", response_model=ManyChatTriggerResponse)
async def execute_manychat_keyword_trigger(
    body: ManyChatTriggerRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ManyChatTriggerResponse:
    """Match an incoming keyword (KigalChat/ManyChat/DM/Comment) to a Lead Magnet and return public + DM replies."""
    row = (await db.execute(select(CreatorProfile).limit(1))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Creator profile not found.")

    profile = serialize_creator_profile(row)
    incoming_kw = body.keyword.strip().upper()
    comment_text = body.comment_text or body.keyword

    matched_rule: ManyChatTriggerRule | None = None
    for rule in profile.manychat_triggers:
        if not rule.active:
            continue
        if rule.platform not in ("all", body.platform.lower()):
            continue
        if matches_keyword(comment_text, rule.keyword):
            matched_rule = rule
            break

    if not matched_rule:
        return ManyChatTriggerResponse(
            matched=False,
            keyword=incoming_kw,
            platform=body.platform,
            lead_magnet=None,
            public_comment_reply="",
            dm_reply_text="",
            delivery_url="",
        )

    linked_lm, lm_title, delivery_url = _resolve_rule_lead_magnet(matched_rule, profile)
    template = matched_rule.dm_reply_template.strip() or (
        f"¡Hola {body.username}! Aquí tienes acceso directo a {lm_title}:"
    )
    dm_reply_text = f"{template} {delivery_url}".strip()
    public_comment_reply = _build_kigalchat_public_reply(
        username=body.username,
        keyword=matched_rule.keyword,
        lead_magnet_title=lm_title,
        variant_seed=matched_rule.triggers_count,
    )

    if body.dry_run:
        return ManyChatTriggerResponse(
            matched=True,
            keyword=matched_rule.keyword,
            platform=body.platform,
            lead_magnet=linked_lm,
            public_comment_reply=public_comment_reply,
            dm_reply_text=dm_reply_text,
            delivery_url=delivery_url,
            manychat_flow_id=matched_rule.manychat_flow_id,
            triggers_count=matched_rule.triggers_count,
        )

    matched_rule.triggers_count += 1
    current_catalog = dict(row.conversion_goals_catalog or {})
    current_catalog["_manychat_triggers"] = [t.model_dump(mode="json") for t in profile.manychat_triggers]
    row.conversion_goals_catalog = current_catalog

    await record_audit(
        db=db,
        workspace_id=row.workspace_id,
        action_type="MANYCHAT_KEYWORD_TRIGGERED",
        agent_or_user_id=f"ManyChat:{body.platform}",
        security_tier=1,
        operation_status="SUCCESS",
        payload={
            "keyword": matched_rule.keyword,
            "platform": body.platform,
            "username": body.username,
            "comment_text": body.comment_text or body.keyword,
            "public_comment_reply": public_comment_reply,
            "dm_reply_text": dm_reply_text,
            "lead_magnet_title": lm_title,
            "delivery_url": delivery_url,
            "status": "MATCHED",
        },
        ip_source=request.client.host if request.client else "127.0.0.1",
    )
    await db.commit()

    await broadcaster.broadcast(
        "MANYCHAT_KEYWORD_MATCHED",
        {
            "keyword": matched_rule.keyword,
            "platform": body.platform,
            "username": body.username,
            "lead_magnet": lm_title,
            "public_comment_reply": public_comment_reply,
        },
    )

    return ManyChatTriggerResponse(
        matched=True,
        keyword=matched_rule.keyword,
        platform=body.platform,
        lead_magnet=linked_lm,
        public_comment_reply=public_comment_reply,
        dm_reply_text=dm_reply_text,
        delivery_url=delivery_url,
        manychat_flow_id=matched_rule.manychat_flow_id,
        triggers_count=matched_rule.triggers_count,
    )


@router.get("/kigalchat/interactions", response_model=list[KigalChatInteraction])
async def list_kigalchat_interactions(
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
) -> list[KigalChatInteraction]:
    core, _ = await _bot_tables_present(db)
    if not core:
        return []
    limit = max(1, min(limit, 500))
    rows = (
        await db.execute(
            sa_text(
                "SELECT s.id, s.account_id, s.username, s.rule_id, s.kind, s.created_at, "
                "r.name AS rule_name, r.keywords AS keywords, a.username AS account_username "
                "FROM bot_sent s "
                "LEFT JOIN bot_rules r ON r.id = s.rule_id "
                "LEFT JOIN bot_accounts a ON a.account_id = s.account_id "
                "ORDER BY s.created_at DESC LIMIT :limit"
            ),
            {"limit": limit},
        )
    ).mappings().all()

    interactions: list[KigalChatInteraction] = []
    for r in rows:
        created = r["created_at"]
        username = (r["username"] or "").strip()
        interactions.append(
            KigalChatInteraction(
                id=f"bot-{r['id']}",
                timestamp=created.isoformat() if hasattr(created, "isoformat") else str(created or ""),
                platform="instagram",
                username=f"@{username.lstrip('@')}" if username else "",
                comment_text="",
                matched_keyword=", ".join(_pg_text_array(r["keywords"])),
                public_comment_reply="",
                dm_reply_text="",
                lead_magnet_title=str(r["rule_name"] or ""),
                delivery_url="",
                status="SENT",
                kind=str(r["kind"] or ""),
                account_username=r["account_username"],
                rule_id=r["rule_id"],
            )
        )
    return interactions


@router.get("/kigalchat/status", response_model=KigalChatStatus)
async def kigalchat_status(db: AsyncSession = Depends(get_db)) -> KigalChatStatus:
    core, has_view = await _bot_tables_present(db)
    if not core:
        return KigalChatStatus(
            bot_connected=False,
            detail="Las tablas del bot (bot_*) no existen en esta base de datos.",
        )
    accounts = (await db.execute(sa_text("SELECT count(*) FROM bot_accounts WHERE enabled"))).scalar_one()
    active_rules = (
        await db.execute(
            sa_text(
                "SELECT count(*) FROM bot_rules r JOIN bot_accounts a ON a.account_id = r.account_id "
                "WHERE r.enabled AND a.enabled"
            )
        )
    ).scalar_one()
    funnel: list[KigalChatFunnelRow] = []
    if has_view:
        rows = (
            await db.execute(
                sa_text(
                    "SELECT rule_id, account_id, name, keywords, enabled, botones, enlaces, conversion_pct "
                    "FROM bot_embudo_7d"
                )
            )
        ).mappings().all()
        for r in rows:
            keywords = _pg_text_array(r["keywords"])
            funnel.append(
                KigalChatFunnelRow(
                    rule_id=r["rule_id"],
                    account_id=str(r["account_id"]),
                    name=str(r["name"]),
                    keyword=keywords[0] if keywords else None,
                    keywords=keywords,
                    enabled=r["enabled"],
                    prompts_sent=int(r["botones"] or 0),
                    rewards_sent=int(r["enlaces"] or 0),
                    conversion_pct=float(r["conversion_pct"]) if r["conversion_pct"] is not None else None,
                )
            )
    return KigalChatStatus(
        bot_connected=True,
        accounts=int(accounts or 0),
        active_rules=int(active_rules or 0),
        funnel_7d=funnel,
        detail="" if has_view else "Falta la vista bot_embudo_7d.",
    )
