"""Script generation, hook generation, AI ICE evaluation, and idea co-pilot tasks."""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Awaitable, Callable

from app.core.config import get_settings
from app.schemas.contracts import (
    ABPackagingVariant,
    ConversionGoal,
    DurationPreset,
    HookCandidate,
    TAMClassification,
    TwoColumnScriptBlock,
)
from app.services.domain_engines import (
    DURATION_SPECS,
    calculate_ice_and_hooks,
    compute_block_metrics,
    generate_parametric_script,
    get_cta_for_goal,
)

logger = logging.getLogger("ace.llm_router")

InvokeJsonFn = Callable[[str, str, dict[str, Any] | None], Awaitable[tuple[dict[str, Any] | None, str]]]


async def generate_structured_script_task(
    invoke_json: InvokeJsonFn,
    *,
    topic: str,
    preset: DurationPreset,
    goal: ConversionGoal,
    wpm_rate: int = 140,
    creator_profile: dict[str, Any] | None = None,
) -> tuple[list[TwoColumnScriptBlock], list[ABPackagingVariant], str, str]:
    """Generate two-column AV script using Skills + active LLM, falling back cleanly."""
    spec = DURATION_SPECS[preset]
    profile = creator_profile or get_settings().load_creator_profile_file()
    cta_text = get_cta_for_goal(profile, goal)

    prompt = (
        f"Genera un guión técnico audiovisual a dos columnas para el tema: '{topic}'.\n"
        f"Parámetros obligatorios:\n"
        f"- Formato de duración: {spec['label']} (rango total de palabras: {spec['word_range'][0]} a {spec['word_range'][1]} palabras).\n"
        f"- Intervalo de cambio de plano: cada {spec['cut_interval_sec'][0]}–{spec['cut_interval_sec'][1]}s.\n"
        f"- Meta de conversión: {goal.value}.\n"
        f"- CTA de cierre obligatorio: {cta_text}\n\n"
        f"Devuelve EXCLUSIVAMENTE JSON con esta estructura:\n"
        '{"blocks": [{"block_id": "blk-1", "section_label": "Gancho (0-3s)", "timecode": "00:00 - 00:05", '
        '"visual_direction": "...", "b_roll_cue": "...", "on_screen_text": "...", '
        '"audio_voiceover": "...", "sfx_cue": "...", "music_cue": "...", "pattern_interrupt_sec": 2.5}], '
        '"ab_variants": [{"variant_label": "A", "title": "...", "thumbnail_concept": "...", "thumbnail_dimensions": "1280x720", "hypothesis": "..."}, '
        '{"variant_label": "B", "title": "...", "thumbnail_concept": "...", "thumbnail_dimensions": "1280x720", "hypothesis": "..."}]}'
    )

    parsed, provider_used = await invoke_json("director_scriptwriter", prompt, profile)
    if parsed and isinstance(parsed.get("blocks"), list) and len(parsed["blocks"]) >= 2:
        try:
            blocks: list[TwoColumnScriptBlock] = []
            for idx, b in enumerate(parsed["blocks"], start=1):
                blocks.append(
                    TwoColumnScriptBlock(
                        block_id=str(b.get("block_id") or f"blk-{idx}"),
                        section_label=str(b.get("section_label") or f"Bloque {idx}"),
                        timecode=str(b.get("timecode") or "00:00 - 00:10"),
                        visual_direction=str(b.get("visual_direction") or "Plano medio a cámara"),
                        b_roll_cue=str(b.get("b_roll_cue") or "B-roll de apoyo"),
                        on_screen_text=str(b.get("on_screen_text") or topic[:40]),
                        audio_voiceover=str(b.get("audio_voiceover") or ""),
                        sfx_cue=str(b.get("sfx_cue") or "Whoosh"),
                        music_cue=str(b.get("music_cue") or "Lo-fi rítmico"),
                        pattern_interrupt_sec=float(b.get("pattern_interrupt_sec") or 3.0),
                    )
                )
            ab_variants = [
                ABPackagingVariant(
                    variant_label=str(v.get("variant_label") or "A"),
                    title=str(v.get("title") or topic[:58]),
                    thumbnail_concept=str(v.get("thumbnail_concept") or "Primer plano + texto clave"),
                    thumbnail_dimensions=str(v.get("thumbnail_dimensions") or "1280x720"),
                    hypothesis=str(v.get("hypothesis") or "Test de curiosidad vs beneficio directo."),
                )
                for v in (parsed.get("ab_variants") or [])[:2]
            ]
            computed, _, _, _ = compute_block_metrics(blocks, wpm_rate, preset)
            if not ab_variants:
                _, ab_variants, _ = generate_parametric_script(topic, preset, goal, wpm_rate)
            return computed, ab_variants, cta_text, provider_used
        except Exception as exc:
            logger.warning("Failed parsing LLM script JSON, using deterministic fallback: %s", exc)

    det_blocks, det_ab, det_cta = generate_parametric_script(topic, preset, goal, wpm_rate)
    return det_blocks, det_ab, det_cta, "deterministic"


async def generate_hooks_with_skill_task(
    invoke_json: InvokeJsonFn,
    *,
    active_provider: str,
    concept_title: str,
    impact: float,
    confidence: float,
    ease: float,
    tam_classification: TAMClassification = TAMClassification.CORE_80,
    creator_profile: dict[str, Any] | None = None,
) -> tuple[Any, str]:
    """Score ICE deterministically and optionally enrich hooks via active Skill LLM."""
    base = calculate_ice_and_hooks(concept_title, impact, confidence, ease, tam_classification)
    if active_provider == "deterministic":
        return base, "deterministic"

    prompt = (
        f"Propón 5 ganchos virales (0-3 segundos) en español de España, específicos y sin clichés, para el concepto: '{concept_title}'.\n"
        "Incluye exactamente estas 5 categorías: Contrarian, Curiosidad, Dolor/Pérdida, Historia Personal, Lista Accionable.\n"
        'Devuelve JSON: {"hooks": [{"category": "Contrarian", "hook_text": "...", '
        '"pattern_interrupt": "...", "estimated_hold_rate": 72.5}]}'
    )
    parsed, provider_used = await invoke_json("researcher_strategist", prompt, creator_profile)
    if parsed and isinstance(parsed.get("hooks"), list) and len(parsed["hooks"]) >= 1:
        try:
            base.hook_candidates = [
                HookCandidate(
                    category=str(h.get("category") or "Gancho IA"),
                    hook_text=str(h.get("hook_text") or concept_title),
                    pattern_interrupt=str(h.get("pattern_interrupt") or "Zoom 115% + SFX"),
                    estimated_hold_rate=float(h.get("estimated_hold_rate") or 70.0),
                )
                for h in parsed["hooks"][:5]
            ]
            return base, provider_used
        except Exception as exc:
            logger.debug("Failed parsing hook candidates JSON, falling back: %s", exc)
    return base, "deterministic"


async def evaluate_idea_with_ai_task(
    invoke_json: InvokeJsonFn,
    *,
    active_provider: str,
    concept_title: str,
    context_notes: str | None = None,
    creator_profile: dict[str, Any] | None = None,
    target_platforms: list[str] | None = None,
) -> tuple[dict[str, Any], str]:
    """Evaluate an idea using AI and loaded Creator / Researcher skills."""
    platforms = target_platforms or ["YouTube", "Instagram", "TikTok", "LinkedIn", "X"]
    niche = (creator_profile or {}).get("niche", "Automatización, IA y Negocios Digitales")
    icp = (creator_profile or {}).get("ideal_customer_profile", "Emprendedores, Creadores y Profesionales")
    notes_text = context_notes or "Sin notas adicionales."

    prompt = (
        f"Como director de estrategia de contenido y viralidad con metodología ICE (Impacto, Confianza, Facilidad):\n"
        f"Evalúa objetivamente la siguiente idea de video/publicación:\n\n"
        f"TÍTULO/CONCEPTO: '{concept_title}'\n"
        f"CONTEXTO/NOTAS O MATERIAL BRUTO: '{notes_text}'\n"
        f"NICHO DEL CREADOR: '{niche}'\n"
        f"AUDIENCIA OBJETIVO (ICP): '{icp}'\n"
        f"PLATAFORMAS OBJETIVO: {', '.join(platforms)}\n\n"
        f"Devuelve un JSON estrictamente estructurado con:\n"
        f"- 'impact': float entre 1.0 y 10.0 (potencial de alcance, retención y conversión)\n"
        f"- 'confidence': float entre 1.0 y 10.0 (certeza de interés y validación del dolor de la audiencia)\n"
        f"- 'ease': float entre 1.0 y 10.0 (simplicidad de producción, b-roll y edición)\n"
        f"- 'tam_classification': 'CORE_80' (si fideliza a su nicho) o 'EXPANSION_20' (si atrae nuevas audiencias masivas)\n"
        f"- 'rationale': explicación concisa de 2-3 frases en español justificando la valoración\n"
        f"- 'suggested_platforms': lista de plataformas idóneas para este formato\n"
        f"- 'estimated_hold_rate': float entre 50.0 y 92.0 (tasa de retención proyectada en los primeros 3 seg)\n"
        f"- 'hook_candidates': lista de 3 ganchos [{{'category': '...', 'hook_text': '...', 'pattern_interrupt': '...', 'estimated_hold_rate': ...}}]"
    )

    if active_provider != "deterministic":
        parsed, provider_used = await invoke_json("researcher_strategist", prompt, creator_profile)
        if parsed and isinstance(parsed.get("impact"), (int, float)):
            try:
                impact = max(1.0, min(10.0, float(parsed["impact"])))
                confidence = max(1.0, min(10.0, float(parsed.get("confidence", 7.5))))
                ease = max(1.0, min(10.0, float(parsed.get("ease", 7.0))))
                ice = round((impact + confidence + ease) / 3.0, 1)
                tam = "EXPANSION_20" if str(parsed.get("tam_classification")).upper() == "EXPANSION_20" else "CORE_80"
                rationale = str(parsed.get("rationale") or f"Idea valorada con IA para el nicho {niche}.")
                suggested_plats = parsed.get("suggested_platforms") or platforms
                hold_rate = float(parsed.get("estimated_hold_rate") or 75.0)
                hooks = parsed.get("hook_candidates") or []

                return {
                    "impact": impact,
                    "confidence": confidence,
                    "ease": ease,
                    "ice_score": ice,
                    "tam_classification": tam,
                    "rationale": rationale,
                    "suggested_platforms": suggested_plats,
                    "hook_candidates": hooks,
                    "estimated_hold_rate": hold_rate,
                }, provider_used
            except Exception as exc:
                logger.warning("Error parsing LLM idea evaluation: %s", exc)

    words = len((notes_text + " " + concept_title).split())
    has_numbers = bool(re.search(r"\d+", concept_title))
    has_howto = any(w in concept_title.lower() for w in ["cómo", "como", "3 ", "5 ", "guía", "guia", "secreto", "error", "sistema", "truco", "paso"])

    base_impact = min(9.5, max(5.0, round((8.0 if has_howto or has_numbers else 7.2) + (0.8 if words > 30 else 0.0), 1)))
    base_confidence = min(9.2, max(5.0, round(7.5 + (1.0 if any(w in (concept_title + notes_text).lower() for w in ["ia", "automatiz", "herramienta", "código", "python", "creador", "negocio", "video"]) else 0.0), 1)))
    base_ease = min(9.0, max(5.0, round(7.8 + (0.6 if words > 80 else 0.0), 1)))

    ice_calc = round((base_impact + base_confidence + base_ease) / 3.0, 1)
    tam_calc = "EXPANSION_20" if (has_howto and has_numbers) else "CORE_80"

    hooks_det = [
        {
            "category": "Contraintuitivo",
            "hook_text": f"La mayoría de creadores hacen {concept_title.lower()} completamente al revés.",
            "pattern_interrupt": "Corte rápido + Sonido pop + Zoom 110%",
            "estimated_hold_rate": 78.5,
        },
        {
            "category": "Curiosidad Negativa",
            "hook_text": "Si sigues creando contenido sin aplicar esto, el algoritmo te va a invisibilizar.",
            "pattern_interrupt": "Efecto flash blanco + B-Roll advertencia",
            "estimated_hold_rate": 74.0,
        },
        {
            "category": "Prueba Rápida",
            "hook_text": f"En los próximos 45 segundos te muestro exactamente cómo ejecutar {concept_title.lower()}.",
            "pattern_interrupt": "Captura de pantalla rápida + Contador regresivo",
            "estimated_hold_rate": 82.0,
        },
    ]

    rationale_det = (
        f"Análisis IA: Idea de alto potencial con {words} palabras de contexto analizadas. "
        f"Alinea directamente con el perfil y dolor de tu nicho ({niche}), "
        f"con una retención inicial estimada del 78% en los primeros 3 segundos."
    )

    return {
        "impact": base_impact,
        "confidence": base_confidence,
        "ease": base_ease,
        "ice_score": ice_calc,
        "tam_classification": tam_calc,
        "rationale": rationale_det,
        "suggested_platforms": platforms,
        "hook_candidates": hooks_det,
        "estimated_hold_rate": 78.5,
    }, "deterministic"


async def chat_refine_idea_task(
    invoke_json: InvokeJsonFn,
    *,
    active_provider: str,
    messages: list[dict[str, str]],
    creator_profile: dict[str, Any] | None = None,
    current_title: str | None = None,
    current_context: str | None = None,
    target_platforms: list[str] | None = None,
    preferred_format: str = "TEXT_AND_VIDEO",
) -> dict[str, Any]:
    """Interactive content strategy chat co-pilot for refining ideas into polished publications."""
    platforms = target_platforms or ["LinkedIn", "X"]
    niche = (creator_profile or {}).get("niche", "Automatización, IA y Negocios Digitales")
    creator_name = (creator_profile or {}).get("name", "Creador")

    last_user_msg = ""
    for m in reversed(messages):
        if m.get("role") == "user":
            last_user_msg = m.get("content", "").strip()
            break

    if active_provider != "deterministic":
        prompt = (
            f"Eres el Director de Estrategia de Contenido y Viralidad de KigalContent para {creator_name} (Nicho: {niche}).\n"
            f"Tu rol es convertir ideas en bruto de creadores en publicaciones y guiones de alto impacto, 100% auténticos, "
            f"eliminando cualquier rastro de lenguaje genérico o corporativo ('anti-slop').\n"
            f"Plataformas preferidas: {', '.join(platforms)}\n"
            f"Historial de conversación:\n{json.dumps(messages, ensure_ascii=False)}\n\n"
            f"Contexto actual: Título='{current_title or ''}', Notas='{current_context or ''}', Formato='{preferred_format}'\n"
            f"Último mensaje del usuario: '{last_user_msg}'\n\n"
            f"Devuelve estrictamente un JSON con:\n"
            f"- 'reply': Tu respuesta conversacional al creador en markdown conciso (máx 3 párrafos).\n"
            f"- 'suggested_title': Título o titular definitivo sugerido.\n"
            f"- 'suggested_context_notes': Resumen enriquecido del briefing para redactar el post/guión.\n"
            f"- 'suggested_format': 'TEXT_ONLY', 'TEXT_AND_VIDEO', o 'VIDEO_ONLY'.\n"
            f"- 'suggested_platforms': lista de redes recomendadas.\n"
            f"- 'suggested_hooks': lista de 3 ganchos [{{'category': '...', 'hook_text': '...', 'pattern_interrupt': '...', 'estimated_hold_rate': ...}}].\n"
            f"- 'calculated_ice': float entre 1.0 y 10.0.\n"
            f"- 'tam_recommendation': 'CORE_80' o 'EXPANSION_20'.\n"
            f"- 'ready_to_create': boolean."
        )

        try:
            parsed, _ = await invoke_json("researcher_strategist", prompt, creator_profile)
            if parsed and isinstance(parsed.get("reply"), str) and len(parsed["reply"]) > 5:
                return {
                    "reply": parsed["reply"],
                    "suggested_title": parsed.get("suggested_title") or current_title or last_user_msg[:60],
                    "suggested_context_notes": parsed.get("suggested_context_notes") or current_context or last_user_msg,
                    "suggested_format": parsed.get("suggested_format") or preferred_format,
                    "suggested_platforms": parsed.get("suggested_platforms") or platforms,
                    "suggested_hooks": parsed.get("suggested_hooks") or [],
                    "calculated_ice": float(parsed.get("calculated_ice") or 8.5),
                    "tam_recommendation": parsed.get("tam_recommendation") or "CORE_80",
                    "ready_to_create": bool(parsed.get("ready_to_create", True)),
                }
        except Exception as exc:
            logger.warning("Error invoking LLM in chat_refine_idea: %s", exc)

    lower_msg = (last_user_msg + " " + (current_context or "")).lower()
    has_linkedin = "linkedin" in lower_msg
    wants_video = "video" in lower_msg and not any(
        k in lower_msg for k in ("sin video", "solo texto", "solo escrito", "publicacion escrita", "publicación escrita")
    )

    detected_format = "TEXT_AND_VIDEO" if wants_video else (preferred_format or "TEXT_ONLY")
    detected_platforms = ["LinkedIn"] if has_linkedin else list(platforms)
    if ("twitter" in lower_msg or " x " in f" {lower_msg} ") and "X" not in detected_platforms:
        detected_platforms.append("X")

    raw_clean = re.sub(
        r"^(?:la idea es\s+(?:comentar|explicar|hablar|contar)?\s*(?:c[oó]mo|que|sobre)?\s*|"
        r"(?:redactar|crear|escribir|hacer|quiero|necesito|prepara|genera)\s+(?:un\s+)?(?:post|publicaci[oó]n|video|hilo|guion)\s+(?:en|para|sobre)?\s*(?:linkedin|instagram|tiktok|youtube|x|twitter)?\s*(?:indicando|explicando|hablando|que|sobre)?\s*)",
        "",
        last_user_msg.strip(),
        flags=re.IGNORECASE,
    ).strip()

    first_sentence = re.split(r"(?<=[.!?])\s+|\n", raw_clean)[0].strip() if raw_clean else ""
    suggested_title = (
        (current_title or "").strip()
        or (first_sentence[:72].rstrip(" ,.;:") if first_sentence else "Nueva Publicación Estratégica")
    )
    if suggested_title and suggested_title[0].islower():
        suggested_title = suggested_title[0].upper() + suggested_title[1:]

    if current_context and last_user_msg and last_user_msg.strip() not in current_context:
        context_brief = f"{current_context.strip()}\n\n{last_user_msg.strip()}"
    else:
        context_brief = (current_context or "").strip() or last_user_msg.strip()

    reply_text = (
        f"💡 He analizado tu enfoque: **{suggested_title}**.\n\n"
        f"Para que destaque en **{', '.join(detected_platforms)}** en formato "
        f"**{('Solo Texto / Post Escrito' if detected_format == 'TEXT_ONLY' else 'Video + Post Escrito')}**, "
        f"mantendremos íntegra tu experiencia real y la estructuraremos en 4 tiempos:\n"
        f"1. **Gancho inicial (<135 caracteres):** Una primera línea que rompa la expectativa antes del botón *'...ver más'*.\n"
        f"2. **Contexto real de campo:** Lo que pensabas al principio frente a lo que descubriste en la práctica.\n"
        f"3. **Aprendizaje / Propuesta de valor:** El giro concreto que resuelve el dolor real de tu audiencia.\n"
        f"4. **Cierre conversacional (CTA):** Invitación directa y natural a comentar o escribir por DM sin sonar a venta fría."
    )
    hooks = [
        {
            "category": "Contraintuitivo",
            "hook_text": suggested_title[:130],
            "pattern_interrupt": "Contraste directo entre expectativa y realidad",
            "estimated_hold_rate": 83.5,
        },
        {
            "category": "Experiencia de Campo",
            "hook_text": f"Lo que descubrí en la práctica sobre {suggested_title.lower()[:85]} (y por qué cambia el enfoque).",
            "pattern_interrupt": "Historia real en primera persona",
            "estimated_hold_rate": 80.5,
        },
        {
            "category": "Dolor Real",
            "hook_text": f"El verdadero cuello de botella detrás de {suggested_title.lower()[:85]}.",
            "pattern_interrupt": "Diagnóstico directo al punto de dolor",
            "estimated_hold_rate": 78.5,
        },
    ]

    return {
        "reply": reply_text,
        "suggested_title": suggested_title,
        "suggested_context_notes": context_brief,
        "suggested_format": detected_format,
        "suggested_platforms": detected_platforms,
        "suggested_hooks": hooks,
        "calculated_ice": 8.7,
        "tam_recommendation": "CORE_80",
        "ready_to_create": True,
    }
