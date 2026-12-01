"""Ideas, ICE Scorer, Conversational Strategist & Hook Vault router."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    create_filtered_social_drafts,
    get_creator_profile_row_or_default,
    get_default_workspace,
    record_audit,
)
from app.api.serializers import parse_hook_candidates
from app.api.ws import broadcaster
from app.db.session import get_db
from app.models.entities import ContentProject, HookVaultEntry, Idea, Script, SocialPost
from app.schemas.contracts import (
    ContentFormat,
    FSMState,
    HookCandidate,
    ICEScoreRequest,
    ICEScoreResponse,
    IdeaAIEvaluationRequest,
    IdeaAIEvaluationResponse,
    IdeaChatRefineRequest,
    IdeaChatRefineResponse,
    RadarMatutinoIngestRequest,
    RadarMatutinoIngestResponse,
    SocialChannel,
    TAMClassification,
)
from app.services.domain_engines import (
    calculate_ice_and_hooks,
    compute_block_metrics,
    compute_deterministic_embedding,
    generate_parametric_script,
)
from app.services.skill_llm_router import get_llm_router
from app.services.social_connectors import SocialCopyCraftEngine, validate_preflight

router = APIRouter()


@router.get("/ideas")
async def list_ideas(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (await db.execute(select(Idea).order_by(desc(Idea.created_at)))).scalars().all()
    return [
        {
            "id": str(r.id),
            "concept_title": r.concept_title,
            "source_origin": r.source_origin,
            "impact": r.impact_score,
            "confidence": r.confidence_score,
            "ease": r.ease_score,
            "ice_score": r.ice_score,
            "ice_multiplicative": r.ice_multiplicative,
            "tam_classification": r.tam_classification,
            "triage_status": r.triage_status,
            "context_notes": r.context_notes,
            "target_platforms": r.target_platforms or ["YouTube", "Instagram", "TikTok", "LinkedIn", "X"],
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/ideas/score-ice", response_model=ICEScoreResponse)
async def score_idea_ice(
    body: ICEScoreRequest,
    db: AsyncSession = Depends(get_db),
) -> ICEScoreResponse:
    ws = await get_default_workspace(db)
    result = calculate_ice_and_hooks(
        concept_title=body.concept_title,
        impact=body.impact,
        confidence=body.confidence,
        ease=body.ease,
        tam_classification=body.tam_classification,
    )
    idea = Idea(
        workspace_id=ws.id,
        concept_title=body.concept_title,
        source_origin=body.source_origin,
        impact_score=body.impact,
        confidence_score=body.confidence,
        ease_score=body.ease,
        ice_score=result.ice_score,
        ice_multiplicative=result.ice_multiplicative,
        tam_classification=body.tam_classification.value,
        triage_status=result.status,
        context_notes=body.context_notes,
        target_platforms=body.target_platforms,
        research_dossier={"hooks": [h.model_dump(mode="json") for h in result.hook_candidates]},
        semantic_embedding=compute_deterministic_embedding(body.concept_title),
    )
    db.add(idea)
    await db.flush()

    for hook in result.hook_candidates[:3]:
        db.add(
            HookVaultEntry(
                workspace_id=ws.id,
                hook_text=hook.hook_text,
                hook_type=hook.category,
                verdict="SOLID" if result.threshold_met else "TEST",
                # An estimate is not an observation: stays null until real post metrics exist.
                observed_hold_rate=None,
                semantic_vector=compute_deterministic_embedding(hook.hook_text),
            )
        )

    await record_audit(
        db=db,
        workspace_id=ws.id,
        action_type="ICE_SCORE_EVALUATION",
        agent_or_user_id="ResearcherStrategist",
        security_tier=1,
        operation_status="SUCCESS",
        payload={"ice_score": result.ice_score, "status": result.status},
    )
    await db.commit()
    result.idea_id = idea.id
    result.context_notes = body.context_notes
    result.target_platforms = body.target_platforms
    return result


@router.post("/ideas/ai-evaluate", response_model=IdeaAIEvaluationResponse)
async def ai_evaluate_idea(
    body: IdeaAIEvaluationRequest,
    db: AsyncSession = Depends(get_db),
) -> IdeaAIEvaluationResponse:
    ws = await get_default_workspace(db)
    _, profile_dict = await get_creator_profile_row_or_default(db)

    router_llm = get_llm_router()
    eval_result, provider_used = await router_llm.evaluate_idea_with_ai(
        concept_title=body.concept_title,
        context_notes=body.context_notes,
        creator_profile=profile_dict,
        target_platforms=body.target_platforms,
    )

    hook_models = parse_hook_candidates(eval_result.get("hook_candidates", []), body.concept_title)

    await record_audit(
        db=db,
        workspace_id=ws.id,
        action_type="AI_IDEA_EVALUATION",
        agent_or_user_id=f"SkillRouter-{provider_used}",
        security_tier=1,
        operation_status="SUCCESS",
        payload={
            "title": body.concept_title,
            "ice_score": eval_result["ice_score"],
            "provider": provider_used,
        },
    )
    await db.commit()

    return IdeaAIEvaluationResponse(
        impact=eval_result["impact"],
        confidence=eval_result["confidence"],
        ease=eval_result["ease"],
        ice_score=eval_result["ice_score"],
        tam_classification=TAMClassification(eval_result["tam_classification"]),
        rationale=eval_result["rationale"],
        suggested_platforms=eval_result.get("suggested_platforms", body.target_platforms),
        hook_candidates=hook_models,
        estimated_hold_rate=eval_result.get("estimated_hold_rate", 75.0),
    )


@router.post("/ideas/chat-refine", response_model=IdeaChatRefineResponse)
async def chat_refine_idea(
    body: IdeaChatRefineRequest,
    db: AsyncSession = Depends(get_db),
) -> IdeaChatRefineResponse:
    """
    Conversational strategist co-pilot for refining raw creator concepts into compelling publications.
    Supports bouncing ideas back and forth, determining if video is needed (TEXT_ONLY vs TEXT_AND_VIDEO),
    and formulating genuine, anti-slop copy.
    """
    _, profile_dict = await get_creator_profile_row_or_default(db)

    router_llm = get_llm_router()
    messages_payload = [m.model_dump() for m in body.messages]
    result = await router_llm.chat_refine_idea(
        messages=messages_payload,
        creator_profile=profile_dict,
        current_title=body.current_title,
        current_context=body.current_context,
        target_platforms=body.target_platforms,
        preferred_format=body.preferred_format.value,
    )

    hook_models = [
        HookCandidate(
            category=h.get("category", "Estrategia"),
            hook_text=h.get("hook_text", body.current_title or "Gancho sugerido"),
            pattern_interrupt=h.get("pattern_interrupt", "Corte limpio"),
            estimated_hold_rate=float(h.get("estimated_hold_rate", 75.0)),
        )
        for h in result.get("suggested_hooks", [])
        if isinstance(h, dict)
    ]

    return IdeaChatRefineResponse(
        reply=result["reply"],
        suggested_title=result.get("suggested_title"),
        suggested_context_notes=result.get("suggested_context_notes"),
        suggested_format=ContentFormat(result.get("suggested_format", ContentFormat.TEXT_AND_VIDEO.value)),
        suggested_platforms=result.get("suggested_platforms", body.target_platforms),
        suggested_hooks=hook_models,
        calculated_ice=result.get("calculated_ice"),
        tam_recommendation=TAMClassification(result.get("tam_recommendation", TAMClassification.CORE_80.value)),
        ready_to_create=bool(result.get("ready_to_create", True)),
    )


@router.post("/ideas/radar-matutino", response_model=RadarMatutinoIngestResponse)
async def ingest_radar_matutino_idea(
    body: RadarMatutinoIngestRequest,
    db: AsyncSession = Depends(get_db),
) -> RadarMatutinoIngestResponse:
    """
    Ingest material from Radar Matutino n8n automation or direct webhook.
    Automatically evaluates with AI, stores rich context, and creates project if ICE >= 7.0.
    """
    ws = await get_default_workspace(db)
    _, profile_dict = await get_creator_profile_row_or_default(db)

    router_llm = get_llm_router()
    eval_result, _ = await router_llm.evaluate_idea_with_ai(
        concept_title=body.concept_title,
        context_notes=body.context_notes,
        creator_profile=profile_dict,
        target_platforms=body.target_platforms,
    )

    impact = eval_result["impact"]
    confidence = eval_result["confidence"]
    ease = eval_result["ease"]
    ice_score = eval_result["ice_score"]
    tam_classification = eval_result["tam_classification"]
    threshold_met = ice_score >= 7.0

    idea = Idea(
        workspace_id=ws.id,
        concept_title=body.concept_title,
        source_origin=body.source_origin,
        impact_score=impact,
        confidence_score=confidence,
        ease_score=ease,
        ice_score=ice_score,
        ice_multiplicative=(impact * confidence * ease) / 100.0,
        tam_classification=tam_classification,
        triage_status="APPROVED_SCRIPT" if threshold_met else "UNPRIORITIZED",
        context_notes=body.context_notes,
        target_platforms=body.target_platforms,
        research_dossier={
            "source_url": body.source_url,
            "rationale": eval_result["rationale"],
            "hooks": eval_result.get("hook_candidates", []),
            "hold_rate": eval_result.get("estimated_hold_rate", 70.0),
        },
        semantic_embedding=compute_deterministic_embedding(body.concept_title),
    )
    db.add(idea)
    await db.flush()

    project_id = None
    asset_code = None

    if body.auto_create_project and threshold_met:
        asset_code = f"KC-{uuid.uuid4().hex[:5].upper()}"
        initial_state = FSMState.SCRIPTED_PACKAGED

        blocks, ab_variants, cta_text, _script_provider = await router_llm.generate_structured_script(
            topic=body.concept_title,
            preset=body.target_duration,
            goal=body.conversion_goal,
            wpm_rate=140,
            creator_profile=profile_dict,
        )

        project = ContentProject(
            workspace_id=ws.id,
            idea_id=idea.id,
            asset_code=asset_code,
            working_title=body.concept_title,
            target_duration=body.target_duration.value,
            conversion_goal=body.conversion_goal.value,
            current_state=initial_state.value,
            ice_score=ice_score,
            tam_classification=tam_classification,
            context_notes=body.context_notes,
            source_origin=body.source_origin,
            target_platforms=body.target_platforms,
            ab_variants=[v.model_dump(mode="json") for v in ab_variants],
            state_history=[
                {"from": "INIT", "to": "CAPTURED", "agent": "RadarMatutinoN8N", "tier": 1},
                {"from": "CAPTURED", "to": initial_state.value, "agent": "ResearcherStrategist", "tier": 1},
            ],
            temporal_workflow_id=f"wf-radar-{asset_code.lower()}",
        )
        db.add(project)
        await db.flush()
        project_id = project.id

        computed_blocks, wc, est_sec, _ = compute_block_metrics(blocks, 140, body.target_duration)
        db.add(
            Script(
                project_id=project.id,
                script_version=1,
                duration_preset=body.target_duration.value,
                conversion_goal=body.conversion_goal.value,
                wpm_rate=140,
                two_column_blocks=[b.model_dump(mode="json") for b in computed_blocks],
                hook_variants=[
                    {
                        "category": h.get("category", "General"),
                        "hook_text": h.get("hook_text", body.concept_title),
                        "pattern_interrupt": h.get("pattern_interrupt", "Zoom 115%"),
                        "estimated_hold_rate": float(h.get("estimated_hold_rate", 70.0)),
                    }
                    for h in eval_result.get("hook_candidates", [])
                ],
                selected_hook_index=0,
                cta_text=cta_text,
                word_count=wc,
                estimated_duration_sec=est_sec,
            )
        )
        create_filtered_social_drafts(
            db,
            project_id=project.id,
            headline=body.concept_title,
            goal=body.conversion_goal,
            target_platforms=body.target_platforms,
            context_notes=body.context_notes,
        )

    await record_audit(
        db=db,
        workspace_id=ws.id,
        action_type="RADAR_MATUTINO_INGEST",
        agent_or_user_id="n8n_radar_matutino",
        security_tier=1,
        operation_status="SUCCESS",
        payload={
            "title": body.concept_title,
            "source_origin": body.source_origin,
            "ice_score": ice_score,
            "threshold_met": threshold_met,
            "project_id": str(project_id) if project_id else None,
        },
    )
    await db.commit()

    await broadcaster.broadcast(
        "RADAR_MATUTINO_IDEA_RECEIVED",
        {
            "idea_id": str(idea.id),
            "concept_title": body.concept_title,
            "source_origin": body.source_origin,
            "ice_score": ice_score,
            "threshold_met": threshold_met,
            "project_id": str(project_id) if project_id else None,
            "asset_code": asset_code,
            "target_platforms": body.target_platforms,
            "context_notes": body.context_notes,
        },
    )

    hook_models = parse_hook_candidates(eval_result.get("hook_candidates", []), body.concept_title)

    return RadarMatutinoIngestResponse(
        status="INGESTED_AND_PROJECT_CREATED" if project_id else "INGESTED_AS_IDEA",
        concept_title=body.concept_title,
        source_origin=body.source_origin,
        ice_score=ice_score,
        threshold_met=threshold_met,
        project_id=project_id,
        asset_code=asset_code,
        idea_id=idea.id,
        target_platforms=body.target_platforms,
        context_notes=body.context_notes,
        evaluation=IdeaAIEvaluationResponse(
            impact=impact,
            confidence=confidence,
            ease=ease,
            ice_score=ice_score,
            tam_classification=TAMClassification(tam_classification),
            rationale=eval_result["rationale"],
            suggested_platforms=eval_result.get("suggested_platforms", body.target_platforms),
            hook_candidates=hook_models,
            estimated_hold_rate=eval_result.get("estimated_hold_rate", 75.0),
        ),
    )


@router.get("/hooks")
async def list_hook_vault(db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    rows = (await db.execute(select(HookVaultEntry).order_by(desc(HookVaultEntry.created_at)).limit(40))).scalars().all()
    return [
        {
            "id": str(r.id),
            "hook_text": r.hook_text,
            "hook_type": r.hook_type,
            "verdict": r.verdict,
            "observed_hold_rate": r.observed_hold_rate,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
