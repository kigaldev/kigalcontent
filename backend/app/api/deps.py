"""Shared FastAPI dependencies, DB helpers, credential upserts, and audit logging."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.crypto import encrypt_secret
from app.core.security import hash_token_for_audit
from app.models.entities import (
    AuditLog,
    CreatorProfile,
    SocialCredential,
    Workspace,
)
from app.schemas.contracts import ConversionGoal, CreatorProfileSchema


async def get_default_workspace(db: AsyncSession) -> Workspace:
    ws = (await db.execute(select(Workspace).limit(1))).scalar_one_or_none()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not initialized.")
    return ws


async def record_audit(
    db: AsyncSession,
    workspace_id: uuid.UUID,
    action_type: str,
    agent_or_user_id: str,
    security_tier: int,
    operation_status: str,
    project_id: uuid.UUID | None = None,
    hitl_token_id: str | None = None,
    payload: dict[str, Any] | None = None,
    ip_source: str | None = "127.0.0.1",
) -> AuditLog:
    safe_token_ref = hash_token_for_audit(hitl_token_id) if hitl_token_id else None
    entry = AuditLog(
        workspace_id=workspace_id,
        project_id=project_id,
        action_type=action_type,
        agent_or_user_id=agent_or_user_id,
        security_tier=security_tier,
        operation_status=operation_status,
        hitl_token_id=safe_token_ref,
        payload=payload or {},
        ip_source=ip_source,
    )
    db.add(entry)
    await db.flush()
    return entry


async def get_creator_profile_row_or_default(db: AsyncSession) -> tuple[CreatorProfile | None, dict[str, Any]]:
    """Return `(CreatorProfile | None, profile_dict)` without calling route handlers."""
    from app.api.serializers import serialize_creator_profile

    row = (await db.execute(select(CreatorProfile).limit(1))).scalar_one_or_none()
    if row is not None:
        schema = serialize_creator_profile(row)
        return row, schema.model_dump(mode="json")
    raw = get_settings().load_creator_profile_file()
    schema = CreatorProfileSchema(**raw)
    return None, schema.model_dump(mode="json")


async def upsert_social_credential(
    db: AsyncSession,
    channel: str,
    *,
    access_token: str | None = None,
    person_urn: str | None = None,
    account_name: str | None = None,
    encrypt: bool = True,
) -> SocialCredential:
    """Create or update a SocialCredential row, encrypting access_token at rest when enabled."""
    key = channel.strip().lower()
    row = (
        await db.execute(select(SocialCredential).where(SocialCredential.channel == key))
    ).scalar_one_or_none()

    stored_token: str | None = None
    if access_token is not None:
        clean_tok = access_token.strip()
        stored_token = encrypt_secret(clean_tok) if (encrypt and clean_tok) else clean_tok

    if row is None:
        row = SocialCredential(
            channel=key,
            access_token=stored_token or "",
            person_urn=person_urn.strip() if person_urn else None,
            account_name=account_name.strip() if account_name else None,
        )
        db.add(row)
    else:
        if stored_token is not None and stored_token != "":
            row.access_token = stored_token
        elif access_token == "":
            row.access_token = ""
        if person_urn is not None:
            row.person_urn = person_urn.strip() or row.person_urn
        if account_name is not None:
            row.account_name = account_name.strip() or row.account_name
    return row


def create_filtered_social_drafts(
    db: AsyncSession,
    *,
    project_id: uuid.UUID,
    headline: str,
    goal: ConversionGoal,
    target_platforms: list[str] | None,
    context_notes: str | None = None,
) -> None:
    """Create initial SocialPost drafts only for the project's selected target platforms."""
    from app.models.entities import SocialPost
    from app.schemas.contracts import SocialChannel
    from app.services.social_connectors import SocialCopyCraftEngine, validate_preflight

    copy_engine = SocialCopyCraftEngine()
    all_drafts = copy_engine.generate_all_channels(
        headline=headline,
        core_value=f"Implementación paso a paso de {headline}",
        debate_question="¿Qué métrica pesa más en tu canal hoy?",
        thesis_points=["Aplica sistemas medibles", "Elimina pausas muertas >400ms"],
        chapters=[{"time": "00:00", "title": "Gancho"}, {"time": "00:25", "title": "Marco"}],
        goal=goal,
        context_notes=context_notes,
    )
    selected = {p.strip().lower() for p in (target_platforms or []) if p and p.strip()}
    filtered = [d for d in all_drafts if d["channel"].lower() in selected] if selected else all_drafts
    if not filtered:
        filtered = all_drafts

    for post_dict in filtered:
        ch = SocialChannel(post_dict["channel"])
        pf = validate_preflight(ch, post_dict)
        db.add(
            SocialPost(
                project_id=project_id,
                channel=post_dict["channel"],
                title=post_dict.get("title"),
                post_body=post_dict["post_body"],
                first_comment=post_dict.get("first_comment"),
                hashtags=post_dict.get("hashtags", []),
                metadata_payload=post_dict.get("metadata_payload", {}),
                preflight_warnings=pf.warnings + pf.blocking_errors,
                preflight_passed=pf.passed,
                publish_status="READY_FOR_HITL",
            )
        )
