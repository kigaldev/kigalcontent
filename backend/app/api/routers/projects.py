"""Projects, FSM lifecycle, HITL governance & audit log router."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    create_filtered_social_drafts,
    get_creator_profile_row_or_default,
    get_default_workspace,
    record_audit,
)
from app.api.serializers import (
    build_script_response,
    serialize_project_summary,
    serialize_social_post,
)
from app.api.ws import broadcaster
from app.core.security import HITLSecurityManager
from app.db.session import get_db
from app.models.entities import (
    AuditLog,
    ContentProject,
    Idea,
    Script,
    SocialPost,
    VideoAsset,
)
from app.schemas.contracts import (
    AuditLogResponse,
    ConversionGoal,
    FSMState,
    FSMTransitionRequest,
    HITLTokenIssueRequest,
    HITLTokenIssueResponse,
    ProjectCreateRequest,
    ProjectPlatformsUpdateRequest,
    ProjectSummaryResponse,
)
from app.services.domain_engines import (
    TRANSITION_SECURITY_TIERS,
    VALID_FSM_TRANSITIONS,
    calculate_ice_and_hooks,
    compute_block_metrics,
    compute_deterministic_embedding,
    generate_parametric_script,
)
from app.services.skill_llm_router import get_llm_router

router = APIRouter()


@router.get("/projects", response_model=list[ProjectSummaryResponse])
async def list_projects(db: AsyncSession = Depends(get_db)) -> list[ProjectSummaryResponse]:
    rows = (await db.execute(select(ContentProject).order_by(desc(ContentProject.updated_at)))).scalars().all()
    return [serialize_project_summary(r) for r in rows]


@router.post("/projects/purge-test-data")
async def purge_test_data_endpoint(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    from app.services.seed import purge_test_dummy_records

    count = await purge_test_dummy_records(db)
    return {"status": "ok", "purged_projects": count}


@router.post("/projects", response_model=ProjectSummaryResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    body: ProjectCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> ProjectSummaryResponse:
    ws = await get_default_workspace(db)
    ice_res = calculate_ice_and_hooks(
        concept_title=body.working_title,
        impact=body.impact,
        confidence=body.confidence,
        ease=body.ease,
        tam_classification=body.tam_classification,
    )
    idea = Idea(
        workspace_id=ws.id,
        concept_title=body.working_title,
        source_origin=body.source_origin,
        impact_score=body.impact,
        confidence_score=body.confidence,
        ease_score=body.ease,
        ice_score=ice_res.ice_score,
        ice_multiplicative=ice_res.ice_multiplicative,
        tam_classification=body.tam_classification.value,
        triage_status=ice_res.status,
        context_notes=body.context_notes,
        target_platforms=body.target_platforms,
        semantic_embedding=compute_deterministic_embedding(body.working_title),
    )
    db.add(idea)
    await db.flush()

    initial_state = FSMState.RESEARCHED_TRIAGED if ice_res.threshold_met else FSMState.ARCHIVED
    asset_code = f"KC-{uuid.uuid4().hex[:5].upper()}"

    llm_provider_used = "deterministic"
    if body.auto_generate_script and ice_res.threshold_met:
        llm_router = get_llm_router()
        creator_row, profile_dict = await get_creator_profile_row_or_default(db)
        effective_profile = profile_dict if creator_row is not None else None
        topic_with_notes = (
            f"{body.working_title} ({body.context_notes[:240]})"
            if body.context_notes
            else body.working_title
        )
        hooks_res, _hooks_provider = await llm_router.generate_hooks_with_skill(
            concept_title=topic_with_notes,
            impact=body.impact,
            confidence=body.confidence,
            ease=body.ease,
            tam_classification=body.tam_classification,
            creator_profile=effective_profile,
        )
        ice_res.hook_candidates = hooks_res.hook_candidates
        blocks, ab_variants, cta_text = generate_parametric_script(
            topic=body.working_title,
            preset=body.target_duration,
            goal=body.conversion_goal,
        )
        if blocks and ice_res.hook_candidates:
            blocks[0].audio_voiceover = ice_res.hook_candidates[0].hook_text
        initial_state = FSMState.SCRIPTED_PACKAGED
    else:
        blocks, ab_variants, cta_text = generate_parametric_script(
            topic=body.working_title,
            preset=body.target_duration,
            goal=body.conversion_goal,
        )

    project = ContentProject(
        workspace_id=ws.id,
        idea_id=idea.id,
        asset_code=asset_code,
        working_title=body.working_title,
        target_duration=body.target_duration.value,
        conversion_goal=body.conversion_goal.value,
        current_state=initial_state.value,
        ice_score=ice_res.ice_score,
        tam_classification=body.tam_classification.value,
        context_notes=body.context_notes,
        source_origin=body.source_origin,
        target_platforms=body.target_platforms,
        content_format=body.content_format.value,
        ab_variants=[v.model_dump(mode="json") for v in ab_variants],
        state_history=[
            {"from": "INIT", "to": "CAPTURED", "agent": "OrchestratorAgent", "tier": 1},
            {"from": "CAPTURED", "to": initial_state.value, "agent": "DirectorScriptwriter", "tier": 1},
        ],
        temporal_workflow_id=f"wf-lifecycle-{asset_code.lower()}",
    )
    db.add(project)
    await db.flush()

    if body.auto_generate_script:
        computed_blocks, wc, est_sec, _ = compute_block_metrics(blocks, 140, body.target_duration)
        db.add(
            Script(
                project_id=project.id,
                script_version=1,
                duration_preset=body.target_duration.value,
                conversion_goal=body.conversion_goal.value,
                wpm_rate=140,
                two_column_blocks=[b.model_dump(mode="json") for b in computed_blocks],
                hook_variants=[h.model_dump(mode="json") for h in ice_res.hook_candidates],
                selected_hook_index=0,
                cta_text=cta_text,
                word_count=wc,
                estimated_duration_sec=est_sec,
            )
        )

        create_filtered_social_drafts(
            db,
            project_id=project.id,
            headline=body.working_title,
            goal=body.conversion_goal,
            target_platforms=body.target_platforms,
            context_notes=body.context_notes,
        )

    await record_audit(
        db=db,
        workspace_id=ws.id,
        project_id=project.id,
        action_type="CREATE_CONTENT_PROJECT",
        agent_or_user_id="OrchestratorAgent",
        security_tier=1,
        operation_status="SUCCESS",
        payload={"asset_code": asset_code, "ice_score": ice_res.ice_score, "state": initial_state.value},
    )
    await db.commit()
    await db.refresh(project)

    await broadcaster.broadcast(
        "PROJECT_CREATED",
        {"project_id": str(project.id), "asset_code": asset_code, "state": initial_state.value},
    )

    return serialize_project_summary(project)


@router.get("/projects/{project_id}")
async def get_project_detail(project_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    script = (
        await db.execute(
            select(Script).where(Script.project_id == project_id).order_by(desc(Script.script_version)).limit(1)
        )
    ).scalar_one_or_none()
    video = (
        await db.execute(
            select(VideoAsset).where(VideoAsset.project_id == project_id).order_by(desc(VideoAsset.created_at)).limit(1)
        )
    ).scalar_one_or_none()
    posts = (await db.execute(select(SocialPost).where(SocialPost.project_id == project_id))).scalars().all()

    return {
        "project": serialize_project_summary(project).model_dump(mode="json"),
        "script": build_script_response(script).model_dump(mode="json") if script else None,
        "video_asset": {
            "id": str(video.id),
            "raw_media_url": video.raw_media_url,
            "master_media_url": video.master_media_url,
            "thumbnail_a_url": video.thumbnail_a_url,
            "thumbnail_b_url": video.thumbnail_b_url,
            "silences_trimmed": video.silences_trimmed,
            "silence_segments_json": video.silence_segments_json,
            "measured_lufs": video.measured_lufs,
            "true_peak_dbfs": video.true_peak_dbfs,
            "transcription_json": video.transcription_json,
            "ass_subtitles": video.ass_subtitles,
            "qc_passed": video.qc_passed,
            "qc_report": video.qc_report,
        }
        if video
        else None,
        "social_posts": [serialize_social_post(p, project).model_dump(mode="json") for p in posts],
    }


@router.delete("/projects/{project_id}")
async def delete_project(project_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    asset_code = project.asset_code
    await db.delete(project)
    await db.commit()
    await broadcaster.broadcast("PROJECT_DELETED", {"project_id": str(project_id), "asset_code": asset_code})
    return {"deleted": True, "project_id": str(project_id), "asset_code": asset_code}


@router.post("/hitl/issue-token", response_model=HITLTokenIssueResponse)
async def issue_hitl_token(
    body: HITLTokenIssueRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> HITLTokenIssueResponse:
    ws = await get_default_workspace(db)
    sec_mgr = HITLSecurityManager()
    issued = sec_mgr.issue_hitl_token(
        project_id=body.project_id,
        tier=body.tier,
        action=body.action,
        actor=body.actor,
    )
    proj_uuid = None
    try:
        proj_uuid = uuid.UUID(body.project_id)
    except ValueError:
        pass

    await record_audit(
        db=db,
        workspace_id=ws.id,
        project_id=proj_uuid,
        action_type=f"ISSUE_HITL_TIER_{body.tier}_TOKEN",
        agent_or_user_id=body.actor,
        security_tier=body.tier,
        operation_status="SUCCESS",
        hitl_token_id=issued["token"],
        payload={"action": body.action, "expires_at": issued["expires_at"]},
        ip_source=request.client.host if request.client else "127.0.0.1",
    )
    await db.commit()

    await broadcaster.broadcast(
        "HITL_TOKEN_ISSUED",
        {"project_id": body.project_id, "tier": body.tier, "action": body.action},
    )
    return HITLTokenIssueResponse(**issued)


@router.post("/projects/{project_id}/transition", response_model=ProjectSummaryResponse)
async def transition_project_state(
    project_id: uuid.UUID,
    body: FSMTransitionRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ProjectSummaryResponse:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    current = FSMState(project.current_state)
    if current == body.target_state:
        return serialize_project_summary(project)
    allowed_next = VALID_FSM_TRANSITIONS.get(current, [])
    if body.target_state not in allowed_next:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid FSM transition: {current.value} -> {body.target_state.value}. Allowed: {[s.value for s in allowed_next]}",
        )

    required_tier = TRANSITION_SECURITY_TIERS.get((current, body.target_state), 1)
    ip_addr = request.client.host if request.client else "127.0.0.1"

    history = list(project.state_history or [])
    history.append(
        {
            "from": current.value,
            "to": body.target_state.value,
            "agent": body.agent_or_user,
            "tier": required_tier,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "reason": body.reason,
        }
    )
    project.current_state = body.target_state.value
    project.state_history = history

    await record_audit(
        db=db,
        workspace_id=project.workspace_id,
        project_id=project.id,
        action_type=f"TRANSITION_TO_{body.target_state.value}",
        agent_or_user_id=body.agent_or_user,
        security_tier=required_tier,
        operation_status="SUCCESS",
        hitl_token_id=body.hitl_token,
        payload={"from": current.value, "to": body.target_state.value},
        ip_source=ip_addr,
    )
    await db.commit()
    await db.refresh(project)

    await broadcaster.broadcast(
        "FSM_STATE_CHANGED",
        {
            "project_id": str(project.id),
            "asset_code": project.asset_code,
            "from": current.value,
            "to": project.current_state,
            "tier": required_tier,
        },
    )

    return serialize_project_summary(project)


@router.patch("/projects/{project_id}", response_model=ProjectSummaryResponse)
async def update_project_details(
    project_id: uuid.UUID,
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> ProjectSummaryResponse:
    """Update working_title and/or context_notes on a project (used for saving manual ideas)."""
    project = (
        await db.execute(select(ContentProject).where(ContentProject.id == project_id))
    ).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    raw_title = payload.get("working_title")
    if raw_title is not None:
        clean_title = str(raw_title).strip()
        if clean_title:
            project.working_title = clean_title[:255]

    if "context_notes" in payload:
        raw_notes = payload.get("context_notes")
        project.context_notes = str(raw_notes or "").strip()[:12000]

    project.updated_at = datetime.now(timezone.utc)

    if project.idea_id:
        idea = (
            await db.execute(select(Idea).where(Idea.id == project.idea_id))
        ).scalar_one_or_none()
        if idea is not None:
            idea.concept_title = project.working_title
            idea.context_notes = project.context_notes

    await db.commit()
    await db.refresh(project)
    return serialize_project_summary(project)


@router.patch("/projects/{project_id}/platforms", response_model=ProjectSummaryResponse)
async def update_project_platforms(
    project_id: uuid.UUID,
    body: ProjectPlatformsUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> ProjectSummaryResponse:
    """Persist target social platforms for a project and ensure drafts exist for enabled channels."""
    project = (await db.execute(select(ContentProject).where(ContentProject.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    allowed = {"YouTube", "Instagram", "TikTok", "LinkedIn", "X"}
    cleaned = [p for p in dict.fromkeys(body.target_platforms) if p in allowed]
    if not cleaned:
        raise HTTPException(status_code=400, detail="Selecciona al menos una plataforma válida.")

    project.target_platforms = cleaned
    existing_posts = (
        await db.execute(select(SocialPost).where(SocialPost.project_id == project.id))
    ).scalars().all()
    existing_channels = {p.channel for p in existing_posts}
    missing = [p for p in cleaned if p not in existing_channels and p != "X"]
    if missing:
        try:
            goal = ConversionGoal(project.conversion_goal)
        except ValueError:
            goal = ConversionGoal.EMAIL_LEAD_CAPTURE
        create_filtered_social_drafts(
            db,
            project_id=project.id,
            headline=project.working_title,
            goal=goal,
            target_platforms=missing,
            context_notes=project.context_notes,
        )

    await db.commit()
    await db.refresh(project)
    return serialize_project_summary(project)


@router.get("/audit-logs", response_model=list[AuditLogResponse])
async def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> list[AuditLogResponse]:
    rows = (await db.execute(select(AuditLog).order_by(desc(AuditLog.created_at)).limit(limit))).scalars().all()
    return [AuditLogResponse.model_validate(r) for r in rows]
