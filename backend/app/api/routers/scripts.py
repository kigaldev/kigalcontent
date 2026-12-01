"""Two-Column Script Studio router."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_creator_profile_row_or_default
from app.api.serializers import build_script_response
from app.db.session import get_db
from app.models.entities import ContentProject, Script
from app.schemas.contracts import (
    ConversionGoal,
    DurationPreset,
    HookCandidate,
    ScriptGenerateRequest,
    ScriptResponse,
    ScriptUpdateRequest,
)
from app.services.domain_engines import compute_block_metrics, generate_parametric_script
from app.services.skill_llm_router import get_llm_router

router = APIRouter()


@router.post("/scripts/generate", response_model=ScriptResponse)
async def generate_script_endpoint(
    body: ScriptGenerateRequest,
    db: AsyncSession = Depends(get_db),
) -> ScriptResponse:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    latest_ver = (
        await db.execute(
            select(Script.script_version)
            .where(Script.project_id == project.id)
            .order_by(desc(Script.script_version))
            .limit(1)
        )
    ).scalar_one_or_none() or 0

    topic = body.topic_override or project.working_title
    llm_router = get_llm_router()
    creator_row, profile_dict = await get_creator_profile_row_or_default(db)
    effective_profile = profile_dict if creator_row is not None else None

    if body.custom_blocks:
        computed_blocks, wc, est_sec, _ = compute_block_metrics(
            body.custom_blocks, body.wpm_rate, body.duration_preset
        )
        _, ab_variants, cta_text = generate_parametric_script(
            topic=topic,
            preset=body.duration_preset,
            goal=body.conversion_goal,
            wpm_rate=body.wpm_rate,
        )
    else:
        computed_blocks, ab_variants, cta_text, _provider = await llm_router.generate_structured_script(
            topic=topic,
            preset=body.duration_preset,
            goal=body.conversion_goal,
            wpm_rate=body.wpm_rate,
            creator_profile=effective_profile,
        )
        _, wc, est_sec, _ = compute_block_metrics(computed_blocks, body.wpm_rate, body.duration_preset)

    primary_hook_block = computed_blocks[0] if computed_blocks else None
    hook_candidates: list[HookCandidate] = []
    if primary_hook_block and primary_hook_block.audio_voiceover:
        hook_candidates.append(
            HookCandidate(
                category="Principal (Guión)",
                hook_text=primary_hook_block.audio_voiceover.strip(),
                pattern_interrupt=(
                    primary_hook_block.visual_direction.strip()
                    or "Zoom-in rápido en cámara + titular en pantalla"
                ),
                estimated_hold_rate=74.5,
            )
        )
    for idx, ab in enumerate(ab_variants[:3]):
        if len(hook_candidates) >= 3:
            break
        hook_candidates.append(
            HookCandidate(
                category=f"Ángulo {ab.variant_label or chr(65 + idx)}",
                hook_text=ab.title.strip(),
                pattern_interrupt=ab.thumbnail_concept.strip() or "Corte visual de alto contraste en 0:02",
                estimated_hold_rate=round(71.0 - idx * 1.8, 1),
            )
        )
    if not hook_candidates:
        ice_info, _ = await llm_router.generate_hooks_with_skill(
            topic, 8.5, 8.0, 8.0, creator_profile=effective_profile
        )
        hook_candidates = list(ice_info.hook_candidates)

    project.target_duration = body.duration_preset.value
    project.conversion_goal = body.conversion_goal.value
    project.ab_variants = [v.model_dump(mode="json") for v in ab_variants]

    script = Script(
        project_id=project.id,
        script_version=latest_ver + 1,
        duration_preset=body.duration_preset.value,
        conversion_goal=body.conversion_goal.value,
        wpm_rate=body.wpm_rate,
        two_column_blocks=[b.model_dump(mode="json") for b in computed_blocks],
        hook_variants=[h.model_dump(mode="json") for h in hook_candidates],
        selected_hook_index=0,
        cta_text=cta_text,
        word_count=wc,
        estimated_duration_sec=est_sec,
    )
    db.add(script)
    await db.commit()
    await db.refresh(script)
    return build_script_response(script)


@router.put("/scripts/{script_id}", response_model=ScriptResponse)
async def update_script_endpoint(
    script_id: uuid.UUID,
    body: ScriptUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> ScriptResponse:
    script = (await db.execute(select(Script).where(Script.id == script_id))).scalar_one_or_none()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found.")

    preset = body.duration_preset or DurationPreset(script.duration_preset)
    goal = body.conversion_goal or ConversionGoal(script.conversion_goal)
    computed_blocks, wc, est_sec, _ = compute_block_metrics(body.two_column_blocks, body.wpm_rate, preset)

    script.duration_preset = preset.value
    script.conversion_goal = goal.value
    script.wpm_rate = body.wpm_rate
    script.two_column_blocks = [b.model_dump(mode="json") for b in computed_blocks]
    script.selected_hook_index = body.selected_hook_index
    script.word_count = wc
    script.estimated_duration_sec = est_sec

    project = (await db.execute(select(ContentProject).where(ContentProject.id == script.project_id))).scalar_one_or_none()
    if project:
        project.target_duration = preset.value
        project.conversion_goal = goal.value
        if body.ab_variants is not None:
            project.ab_variants = [v.model_dump(mode="json") for v in body.ab_variants]

    await db.commit()
    await db.refresh(script)
    return build_script_response(script)
