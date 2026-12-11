"""Two-Column Script Studio router."""

from __future__ import annotations

import uuid
from typing import Any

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
    ScriptAIPolishRequest,
    ScriptGenerateRequest,
    ScriptResponse,
    ScriptUpdateRequest,
    TwoColumnScriptBlock,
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
    if body.hook_variants is not None:
        script.hook_variants = [h.model_dump(mode="json") for h in body.hook_variants]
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


@router.post("/scripts/{script_id}/ai-polish")
async def ai_polish_script_endpoint(
    script_id: uuid.UUID,
    body: ScriptAIPolishRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Generate or edit master script blocks and opening hooks with AI (Gemini -> Ollama fallback) using idea/n8n context and user instructions."""
    script = (await db.execute(select(Script).where(Script.id == script_id))).scalar_one_or_none()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found.")

    project = (await db.execute(select(ContentProject).where(ContentProject.id == script.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    preset = body.duration_preset or DurationPreset(script.duration_preset)
    goal = body.conversion_goal or ConversionGoal(script.conversion_goal)
    title = (body.working_title or project.working_title).strip()
    notes = (body.context_notes if body.context_notes is not None else (project.context_notes or "")).strip()
    instructions = body.instructions.strip()

    llm_router = get_llm_router()
    await llm_router.sync_from_db(db)
    creator_row, profile_dict = await get_creator_profile_row_or_default(db)
    effective_profile = profile_dict if creator_row is not None else None

    current_summary = ""
    if body.current_blocks:
        current_summary = "\n".join(
            f"- {b.section_label}: {b.audio_voiceover[:160]}" for b in body.current_blocks[:6]
        )

    prompt = (
        f"Eres el guionista principal del creador. Reescribe y pule el Guión Maestro audiovisual (2 columnas) y 3 Ganchos de Apertura (0-3s) en español de España natural, directo y sin clichés.\n\n"
        f"TÍTULO / IDEA: {title}\n"
        f"CONTEXTO / NOTAS DE ENTRADA (n8n / investigación): {notes or 'Sin notas adicionales.'}\n"
        f"FORMATO: {preset.value} · OBJETIVO: {goal.value} · VELOCIDAD: {body.wpm_rate} WPM\n"
        f"INSTRUCCIONES ESPECÍFICAS DEL USUARIO: {instructions or 'Pule los ganchos y bloques para que sean concretos, humanos, específicos del tema y listos para grabar.'}\n"
    )
    if current_summary:
        prompt += f"\nBORRADOR ACTUAL (úsalos solo si aportan estructura; elimina cualquier plantilla genérica):\n{current_summary}\n"

    prompt += (
        '\nDevuelve EXCLUSIVAMENTE JSON válido con esta estructura:\n'
        '{"hooks": ['
        '{"category": "Contraintuitivo", "hook_text": "...", "pattern_interrupt": "...", "estimated_hold_rate": 76.0}, '
        '{"category": "Curiosidad", "hook_text": "...", "pattern_interrupt": "...", "estimated_hold_rate": 73.5}, '
        '{"category": "Caso / Dato Real", "hook_text": "...", "pattern_interrupt": "...", "estimated_hold_rate": 71.0}], '
        '"blocks": [{"block_id": "blk-1", "section_label": "Gancho Verbal (0-3s)", "timecode": "00:00 - 00:05", '
        '"visual_direction": "...", "b_roll_cue": "...", "on_screen_text": "TEXTO CORTO", '
        '"audio_voiceover": "...", "sfx_cue": "...", "music_cue": "...", "pattern_interrupt_sec": 2.5}]}'
    )

    parsed, provider_used = await llm_router._invoke_json("director_scriptwriter", prompt, effective_profile)
    if parsed and isinstance(parsed.get("blocks"), list) and len(parsed["blocks"]) >= 2:
        new_blocks = [
            TwoColumnScriptBlock(
                block_id=str(b.get("block_id") or f"blk-{i}"),
                section_label=str(b.get("section_label") or f"Bloque {i}"),
                timecode=str(b.get("timecode") or "00:00 - 00:10"),
                visual_direction=str(b.get("visual_direction") or "Plano medio a cámara"),
                b_roll_cue=str(b.get("b_roll_cue") or ""),
                on_screen_text=str(b.get("on_screen_text") or title[:36]),
                audio_voiceover=str(b.get("audio_voiceover") or ""),
                sfx_cue=str(b.get("sfx_cue") or ""),
                music_cue=str(b.get("music_cue") or ""),
                pattern_interrupt_sec=float(b.get("pattern_interrupt_sec") or 3.0),
            )
            for i, b in enumerate(parsed["blocks"], start=1)
        ]
        computed_blocks, wc, est_sec, _ = compute_block_metrics(new_blocks, body.wpm_rate, preset)
        raw_hooks = parsed.get("hooks") if isinstance(parsed.get("hooks"), list) else []
        new_hooks = [
            HookCandidate(
                category=str(h.get("category") or "Gancho IA"),
                hook_text=str(h.get("hook_text") or title),
                pattern_interrupt=str(h.get("pattern_interrupt") or "Zoom 112% + corte limpio"),
                estimated_hold_rate=float(h.get("estimated_hold_rate") or 72.0),
            )
            for h in raw_hooks[:5]
            if isinstance(h, dict) and str(h.get("hook_text") or "").strip()
        ]

        script.two_column_blocks = [b.model_dump(mode="json") for b in computed_blocks]
        if new_hooks:
            script.hook_variants = [h.model_dump(mode="json") for h in new_hooks]
            script.selected_hook_index = 0
        script.word_count = wc
        script.estimated_duration_sec = est_sec
        await db.commit()
        await db.refresh(script)
        return {
            "script": build_script_response(script),
            "engine": provider_used,
            "used_ai_llm": provider_used != "deterministic",
        }

    return {
        "script": build_script_response(script),
        "engine": provider_used,
        "used_ai_llm": False,
    }
