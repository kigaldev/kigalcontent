"""Visual Art Director & Carousel Prompt Engine backed by loaded Skills + DESIGN.md."""

from __future__ import annotations

import re
from typing import Any, Awaitable, Callable

from app.services.llm.skill_loader import DEFAULT_VISUAL_NEGATIVE_PROMPT, VISUAL_DIRECTOR_SKILLS

InvokeJsonFn = Callable[[str, str, dict[str, Any] | None], Awaitable[tuple[dict[str, Any] | None, str]]]


def detect_explicit_slide_count(title: str, user_idea: str | None = None) -> int | None:
    """Detect explicit slide count from title/idea like '(Carrusel 8 slides)' or '(6 preguntas)'."""
    combined = f"{title or ''} {user_idea or ''}".strip()
    if not combined:
        return None
    patterns = (
        r"\(\s*(?:carrusel\s*(?:de\s*)?)?(\d{1,2})\s*(?:slides?|diapositivas?|p[aá]ginas?|preguntas?|pasos?|claves?|errores?|puntos?)\s*\)",
        r"\bcarrusel\s+(?:de\s+)?(\d{1,2})\s*(?:slides?|diapositivas?|p[aá]ginas?)?\b",
        r"\b(\d{1,2})\s*(?:slides?|diapositivas?)\b",
    )
    for pat in patterns:
        m = re.search(pat, combined, flags=re.IGNORECASE)
        if m:
            try:
                return max(3, min(10, int(m.group(1))))
            except ValueError:
                continue
    return None


def resolve_visual_framing(visual_type: str, channel: str) -> tuple[str, str]:
    """Return (english_framing_phrase, ratio_code) based on visual_type and channel."""
    vt = (visual_type or "CAROUSEL").upper()
    ch = (channel or "Instagram").strip().lower()
    if "16_9" in vt or "16:9" in vt or (vt == "THUMBNAIL" and ch == "youtube") or ch == "youtube":
        return "16:9 widescreen cinematic framing", "16:9"
    if "9_16" in vt or "9:16" in vt or vt in ("REEL", "STORY", "REEL_COVER") or ch == "tiktok":
        return "9:16 vertical full-bleed framing", "9:16"
    return "4:5 vertical portrait editorial framing", "4:5"


def clean_slide_title_text(raw: str) -> str:
    cleaned = re.sub(
        r"\(\s*(?:carrusel\s*(?:de\s*)?)?\d{1,2}\s*(?:slides?|diapositivas?|p[aá]ginas?|preguntas?|pasos?|claves?|errores?|puntos?)\s*\)",
        "",
        raw or "",
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"^[•\-\*→\d\.\)\s]+", "", cleaned).strip()
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_carousel_points(
    title: str,
    body: str,
    user_idea: str | None,
    target_slides: int,
) -> tuple[str, list[tuple[str, str]], str]:
    """Extract (cover_headline, middle_points[(headline, subtext)], cta_text) from post content."""
    clean_title = clean_slide_title_text(title) or "Claves estratégicas que cambian tu ejecución"
    raw_lines: list[str] = []
    for block in re.split(r"\n+", (body or "").strip()):
        line = block.strip()
        if not line or line.startswith("#"):
            continue
        line = re.sub(r"(?:\s+#\w+){2,}\s*$", "", line).strip()
        if len(line) >= 12:
            raw_lines.append(line)

    cta_line = ""
    cta_keywords = ("dm", "comenta", "escríbeme", "escribeme", "mensaje", "guarda", "sígueme", "sigueme", "comparte", "link", "enlace")
    if raw_lines and any(k in raw_lines[-1].lower() for k in cta_keywords):
        cta_line = raw_lines.pop(-1)

    needed_middle = max(1, target_slides - 2)
    candidate_points: list[str] = []
    for line in raw_lines:
        cleaned = re.sub(r"^[💭🔎⚡💡👉🔥✅📌•\-\*→]+\s*", "", line).strip()
        if not cleaned:
            continue
        if cleaned.lower().rstrip(" 👇.") == clean_title.lower().rstrip(" 👇."):
            continue
        title_words = {w for w in re.findall(r"[a-záéíóúñ]{4,}", clean_title.lower())}
        line_words = {w for w in re.findall(r"[a-záéíóúñ]{4,}", cleaned.lower())}
        if title_words and len(title_words & line_words) >= max(2, int(len(title_words) * 0.65)) and len(cleaned) < 120:
            continue

        if ":" in cleaned:
            after_colon = cleaned.split(":", 1)[1].strip().rstrip(".")
            comma_items = [
                c.strip()
                for c in re.split(r",\s+|\s+y\s+(?=(?:con\s+)?qu[eé]|cu[aá]n|c[oó]mo|si\s|a\s+nombre|d[oó]nde)", after_colon, flags=re.IGNORECASE)
                if len(c.strip()) >= 14
            ]
            if len(comma_items) >= 3:
                for item_txt in comma_items:
                    candidate_points.append(item_txt[0].upper() + item_txt[1:])
                continue

        if len(raw_lines) < needed_middle and len(cleaned) > 130:
            candidate_points.extend(s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) >= 18)
        else:
            candidate_points.append(cleaned)

    if user_idea and user_idea.strip() and len(candidate_points) < needed_middle:
        for s in re.split(r"(?<=[.!?])\s+|\n+", user_idea.strip()):
            st = s.strip()
            if len(st) >= 15 and st not in candidate_points:
                candidate_points.append(st)

    unique_points: list[str] = []
    seen_norm: set[str] = set()
    for pt in candidate_points:
        norm = re.sub(r"\W+", "", pt.lower())[:48]
        if norm and norm not in seen_norm:
            seen_norm.add(norm)
            unique_points.append(pt)

    angle_templates = [
        (f"El cuello de botella oculto en {clean_title[:38].lower()}", "Dónde se pierde realmente el tiempo y el margen operativo cada semana."),
        ("Diagnóstico real frente a intuición", "Lo que ocurre en la práctica diaria cuando escalas sin estructura repetible."),
        ("La palanca que desbloquea el sistema", "Automatizar y estandarizar el flujo crítico antes de añadir más volumen."),
        ("Contraste: proceso manual vs sistema limpio", "Menos fricción administrativa y más foco en decisiones de alto impacto."),
        ("Cómo implementarlo paso a paso", "Empieza por la tarea más repetitiva y mide horas recuperadas desde el día 1."),
        ("Error frecuente que frena resultados", "Intentar abarcar diez herramientas a la vez en lugar de consolidar un flujo único."),
        ("Métrica clave de validación", "Evalúa impacto real en retención, respuesta y conversión cualificada."),
        ("Resultado compuesto a 30 días", "Un sistema bien diseñado trabaja de forma predecible sin quemar al equipo."),
    ]

    middle_pairs: list[tuple[str, str]] = []
    for idx in range(needed_middle):
        if idx < len(unique_points):
            pt = unique_points[idx]
            parts = re.split(r"[:—–\-]\s+|\.\s+", pt, maxsplit=1)
            if len(parts) == 2 and 10 <= len(parts[0]) <= 68:
                hl = clean_slide_title_text(parts[0])[:68]
                sub = parts[1].strip()[:140]
            else:
                words = clean_slide_title_text(pt).split()
                hl = " ".join(words[:8])[:64] + ("…" if len(words) > 8 else "")
                sub = pt[:140]
            middle_pairs.append((hl, sub))
        else:
            middle_pairs.append(angle_templates[(idx - len(unique_points)) % len(angle_templates)])

    if not cta_line:
        kw_match = re.search(r"[\"«']([A-ZÁÉÍÓÚÑ0-9]{3,16})[\"»']", body or "")
        if kw_match:
            kw = kw_match.group(1)
            cta_line = f"Comenta «{kw}» o escríbeme por DM y te envío el recurso paso a paso."
        else:
            cta_line = "Guarda este carrusel y escríbeme por DM si quieres aplicarlo en tu negocio."

    return clean_title[:72], middle_pairs, cta_line[:140]


def visual_scene_for_concept(
    concept_text: str,
    slide_idx: int,
    role: str,
    user_idea: str | None = None,
) -> tuple[str, str, str]:
    """Map Spanish concept + slide role + index to (focal_subject_en, lighting_en, composition_en)."""
    low = f"{concept_text} {user_idea or ''}".lower()

    domain_subject = ""
    if any(k in low for k in ("whatsapp", "mensaje", "dm", "inbox", "chat", "coment")):
        domain_subject = "translucent smoked-glass message cards converging into a single precision fiber-optic channel"
    elif any(k in low for k in ("hora", "tiempo", "agenda", "reloj", "seman", "saturad")):
        domain_subject = "an architectural brushed-titanium chronometer mechanism releasing a clean luminous cyan light beam"
    elif any(k in low for k in ("fontaner", "electricist", "servicio", "oficio", "taller", "instalador", "pyme")):
        domain_subject = "precision anodized industrial tools arranged in minimalist symmetry beside a sleek dark glass tablet console"
    elif any(k in low for k in ("agente", "ia", "llm", "ollama", "automatiz", "n8n", "flujo", "workflow", "sistema")):
        domain_subject = "interconnected obsidian geometric nodes linked by crisp cyan laser conduits and a warm amber core cube"
    elif any(k in low for k in ("cliente", "venta", "lead", "embudo", "factur", "presupuest", "ingres")):
        domain_subject = "an architectural stepped obsidian prism filtering scattered warm sparks into a focused cyan beam"
    elif any(k in low for k in ("video", "reel", "guion", "camara", "cámara", "contenido", "hook", "gancho")):
        domain_subject = "a cinema prime anamorphic lens barrel catching electric cyan and warm amber studio reflections"
    elif any(k in low for k in ("dato", "métrica", "metrica", "analítica", "analitica", "ctr", "retenci")):
        domain_subject = "sculptural dark-glass ascending bars with one standout glowing amber-cyan monolithic peak"

    scene_archetypes = [
        (
            "a dramatic monolithic obsidian sculpture cracked open to reveal a precision glowing cyan crystalline core",
            "high-contrast chiaroscuro rim lighting with electric cyan #22D3EE edge glow and subtle warm amber #F59E0B practical key light",
            "heroic centered low-angle composition, 50mm f/1.8 prime lens, shallow depth of field, generous clean dark negative space in upper third",
        ),
        (
            "a minimalist dark slate studio tabletop contrasting tangled matte cables on the left transforming into a single crisp glowing cyan optic line on the right",
            "directional split studio lighting, cool cyan #22D3EE fill against deep obsidian #070B14 shadows with warm amber specular highlights",
            "editorial overhead 45-degree isometric composition, 35mm rectilinear lens, razor-sharp focus, clean geometric balance",
        ),
        (
            "precision interlocking matte-black brass and smoked-glass gears aligning around a luminous cyan axis",
            "crisp volumetric side lighting with cyan #22D3EE and warm amber #F59E0B rim accents on brushed metal textures",
            "macro architectural close-up, 85mm f/2.0 lens, shallow bokeh background in deep #070B14 obsidian",
        ),
        (
            "an optical crystal prism resting on black basalt, refracting chaotic light into a single disciplined electric cyan trajectory",
            "dramatic studio spotlight cutting through dark obsidian #070B14 atmosphere with subtle amber #F59E0B caustics",
            "rule-of-thirds editorial still life, crisp reflections, ultra-clean minimalist framing",
        ),
        (
            "a sleek architectural switch and tactile metal dial clicked into locked position with an amber-cyan indicator glow",
            "moody product-photography rim lighting, obsidian #070B14 studio backdrop, soft cyan #22D3EE halo",
            "tight eye-level industrial design shot, 60mm macro lens, crisp micro-contrast",
        ),
        (
            "three levitating smoked-glass slabs stacked in ascending architectural harmony, illuminated from beneath by cyan light",
            "clean edge-lit studio illumination in #070B14 obsidian space with warm amber #F59E0B accent reflections",
            "three-quarter architectural perspective, balanced negative space, editorial magazine aesthetic",
        ),
        (
            "a precision compass needle in brushed gunmetal locking onto true north with a glowing cyan and warm amber ring",
            "focused top-down dramatic key light with subtle cyan #22D3EE rim highlights on dark obsidian slate",
            "minimalist geometric close-up, crisp shadows, luxury editorial art direction",
        ),
        (
            "a clean architectural bridge of luminous cyan glass spanning across a dark obsidian chasm toward a warm amber beacon",
            "cinematic atmospheric rim light, deep #070B14 shadows, balanced cyan #22D3EE and amber #F59E0B glow",
            "symmetrical wide editorial perspective with calm negative space",
        ),
    ]

    if role == "HOOK_COVER":
        base_subj, light, comp = scene_archetypes[0]
        focal = f"{domain_subject} framed as {base_subj}" if domain_subject else base_subj
        return focal, light, comp
    if role == "CTA":
        focal = (
            "a minimalist matte-obsidian portal doorway and luminous cyan-amber key emblem inviting action on a sleek studio pedestal"
            if not domain_subject
            else f"a sleek matte-obsidian studio pedestal presenting a glowing cyan-amber key beside {domain_subject}"
        )
        light = "warm inviting amber #F59E0B key glow paired with crisp electric cyan #22D3EE rim light against deep #070B14 obsidian"
        comp = "clean centered iconic closing shot, 50mm prime lens, generous calm dark margin for visual closure"
        return focal, light, comp

    arch_subj, light, comp = scene_archetypes[(slide_idx % (len(scene_archetypes) - 1)) + 1]
    focal = (
        f"{domain_subject}, styled with {arch_subj}"
        if domain_subject and slide_idx == 2
        else (arch_subj if slide_idx % 2 == 1 or not domain_subject else f"{arch_subj} echoing {domain_subject}")
    )
    return focal, light, comp


def build_provider_visual_prompt_text(
    *,
    headline: str,
    subtext: str = "",
    channel: str = "Instagram",
    visual_type: str = "CAROUSEL",
    provider: str = "z_image",
    role: str = "SINGLE",
    slide_number: int = 1,
    total_slides: int = 1,
    user_idea: str | None = None,
) -> str:
    """Build a provider-tailored visual prompt (zero HTTP calls, deterministic high craft)."""
    prov = (provider or "z_image").strip().lower()
    framing_en, ratio_code = resolve_visual_framing(visual_type, channel)
    focal_en, lighting_en, comp_en = visual_scene_for_concept(
        f"{headline} {subtext}", slide_number, role, user_idea=user_idea
    )
    idea_hint = ""
    if user_idea and user_idea.strip():
        clean_idea = re.sub(r"\s+", " ", user_idea.strip())[:140]
        idea_hint = f" Inspired by visual concept: {clean_idea}."

    if prov == "z_image":
        return (
            f"Editorial high-craft studio art photography for {channel} ({role.lower().replace('_', ' ')}), "
            f"featuring {focal_en}.{idea_hint} "
            f"{lighting_en}. {comp_en}, {framing_en} ({ratio_code}). "
            "Color palette: deep obsidian #070B14 background, electric cyan #22D3EE accents, subtle warm amber #F59E0B contrast. "
            "Ultra-crisp materials, tactile editorial realism, pure visual composition, "
            "no text overlays, no words, no letters, no watermarks, no gibberish letters."
        )

    slide_badge = (
        f"Slide {slide_number}/{total_slides} ({role})"
        if total_slides > 1
        else f"{visual_type.upper()} for {channel}"
    )
    short_hl = clean_slide_title_text(headline)[:68]
    short_sub = re.sub(r"\s+", " ", (subtext or "").strip())[:120]
    sub_clause = f" Supporting concise point: '{short_sub}'." if short_sub else ""
    return (
        f"Editorial minimalist {visual_type.lower()} design for {channel} ({slide_badge}), {framing_en} ({ratio_code}). "
        f"Dark obsidian #070B14 studio canvas with electric cyan #22D3EE and warm amber #F59E0B Swiss-grid accents. "
        f"Crisp Spanish headline badge: '{short_hl}'.{sub_clause} "
        f"Central visual metaphor: {focal_en}.{idea_hint} "
        "High-contrast clean visual hierarchy, generous margins, zero clutter, no watermarks, no gibberish text."
    )


def enforce_zimage_clean_prompt(prompt_text: str, framing_en: str) -> str:
    """Ensure Z-Image-Turbo prompts never ask for embedded paragraphs and always carry anti-gibberish guards."""
    cleaned = (prompt_text or "").strip()
    lower = cleaned.lower()
    guards: list[str] = []
    if "#070b14" not in lower and "obsidian" not in lower:
        guards.append("deep obsidian #070B14 studio palette with electric cyan #22D3EE and warm amber #F59E0B accents")
    if framing_en.split()[0] not in lower:
        guards.append(framing_en)
    if "no text" not in lower and "no words" not in lower:
        guards.append("no text overlays, no watermarks, no gibberish letters")
    if guards:
        cleaned = f"{cleaned.rstrip('. ')}. {', '.join(guards)}."
    return cleaned


async def prepare_visual_prompts_task(
    invoke_json: InvokeJsonFn,
    *,
    title: str,
    body: str,
    channel: str = "Instagram",
    visual_type: str = "CAROUSEL",
    provider: str = "z_image",
    mode: str = "single",
    user_idea: str | None = None,
    slide_count: int = 6,
    creator_profile: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Prepare single or multi-slide carousel visual prompts using `visual_prompt_director` Skill."""
    eff_mode = "carousel_plan" if (mode or "").strip().lower() == "carousel_plan" else "single"
    prov = (provider or "z_image").strip().lower()
    ch = (channel or "Instagram").strip() or "Instagram"
    vt = (visual_type or ("CAROUSEL" if eff_mode == "carousel_plan" else "INFOGRAPHIC")).strip().upper()
    framing_en, ratio_code = resolve_visual_framing(vt, ch)

    detected_slides = detect_explicit_slide_count(title, user_idea)
    target_slides = (
        (detected_slides if detected_slides is not None else max(3, min(10, int(slide_count or 6))))
        if eff_mode == "carousel_plan"
        else 1
    )

    cover_hl, middle_points, cta_text = extract_carousel_points(
        title=title,
        body=body,
        user_idea=user_idea,
        target_slides=max(3, target_slides) if eff_mode == "carousel_plan" else 3,
    )

    def _default_slide_objective(role_code: str, slide_num: int) -> str:
        if role_code == "HOOK_COVER":
            return "Portada: captar la atención en 1 segundo y lograr que deslicen"
        if role_code == "CTA":
            return "Cierre: conseguir que comenten o te escriban por mensaje privado"
        if role_code == "PROOF":
            return "Prueba / Resumen: reforzar confianza antes del cierre"
        return f"Idea #{max(1, slide_num - 1)}: explicar un punto clave de forma directa y fácil"

    det_slides: list[dict[str, Any]] = []
    if eff_mode == "single":
        first_sub = middle_points[0][1] if middle_points else (body or "").strip()[:130]
        single_prompt = build_provider_visual_prompt_text(
            headline=cover_hl,
            subtext=first_sub,
            channel=ch,
            visual_type=vt,
            provider=prov,
            role="HOOK_COVER",
            slide_number=1,
            total_slides=1,
            user_idea=user_idea,
        )
        det_slides.append(
            {
                "slide_number": 1,
                "role": "HOOK_COVER",
                "objective": "Captar la atención en el feed y acompañar la idea principal del post",
                "headline": cover_hl,
                "subtext": first_sub,
                "prompt": single_prompt,
            }
        )
    else:
        det_slides.append(
            {
                "slide_number": 1,
                "role": "HOOK_COVER",
                "objective": _default_slide_objective("HOOK_COVER", 1),
                "headline": cover_hl,
                "subtext": "Desliza para ver cada punto paso a paso →",
                "prompt": build_provider_visual_prompt_text(
                    headline=cover_hl,
                    subtext="Portada magnética de alto contraste",
                    channel=ch,
                    visual_type=vt,
                    provider=prov,
                    role="HOOK_COVER",
                    slide_number=1,
                    total_slides=target_slides,
                    user_idea=user_idea,
                ),
            }
        )
        for idx, (m_hl, m_sub) in enumerate(middle_points[: target_slides - 2], start=2):
            role_label = "PROOF" if (idx == target_slides - 1 and target_slides >= 5) else "VALUE"
            det_slides.append(
                {
                    "slide_number": idx,
                    "role": role_label,
                    "objective": _default_slide_objective(role_label, idx),
                    "headline": m_hl,
                    "subtext": m_sub,
                    "prompt": build_provider_visual_prompt_text(
                        headline=m_hl,
                        subtext=m_sub,
                        channel=ch,
                        visual_type=vt,
                        provider=prov,
                        role=role_label,
                        slide_number=idx,
                        total_slides=target_slides,
                        user_idea=user_idea,
                    ),
                }
            )
        cta_hl = "Siguiente paso: aplícalo hoy"
        kw_m = re.search(r"(?:escr[íi]beme|comenta)\s+([A-ZÁÉÍÓÚÑ0-9]{3,18})", f"{cta_text} {body or ''}", flags=re.IGNORECASE)
        if not kw_m:
            kw_m = re.search(r"[\"«']([A-ZÁÉÍÓÚÑ0-9]{3,16})[\"»']", f"{cta_text} {body or ''}")
        if kw_m:
            cta_hl = f"Escríbeme «{kw_m.group(1).upper()}» por privado"
        elif "dm" in cta_text.lower() or "privado" in cta_text.lower():
            cta_hl = "Escríbeme por privado y te lo paso"
        det_slides.append(
            {
                "slide_number": target_slides,
                "role": "CTA",
                "objective": _default_slide_objective("CTA", target_slides),
                "headline": cta_hl,
                "subtext": cta_text,
                "prompt": build_provider_visual_prompt_text(
                    headline=cta_hl,
                    subtext=cta_text,
                    channel=ch,
                    visual_type=vt,
                    provider=prov,
                    role="CTA",
                    slide_number=target_slides,
                    total_slides=target_slides,
                    user_idea=user_idea,
                ),
            }
        )

    provider_instructions = (
        "Motor destino: `z_image` (Z-Image-Turbo difusión local). Redacta TODOS los campos `prompt` en INGLÉS rico en dirección de arte "
        "(sujeto focal metafórico concreto, objetos físicos, iluminación de estudio chiaroscuro, cámara/lente, paleta obsidiana #070B14 + cian #22D3EE + ámbar cálido #F59E0B, "
        f"encuadre {ratio_code} `{framing_en}`), PROHIBIENDO texto incrustado (`no text overlays, no watermarks, no gibberish letters`)."
        if prov == "z_image"
        else f"Motor destino: `{prov}` (generación editorial multimodal con soporte tipográfico). Redacta prompts de diseño editorial / infografía limpia con jerarquía visual clara, badge de titular corto en español, estética estudio obsidiana #070B14 + cian #22D3EE + ámbar #F59E0B y composición {ratio_code} (`{framing_en}`)."
    )

    llm_user_prompt = (
        f"Actúa como `visual_prompt_director` para una pieza visual en {ch} (tipo: {vt}, modo: {eff_mode}, total slides: {target_slides}).\n"
        f"{provider_instructions}\n\n"
        f"TÍTULO DEL POST: {title or cover_hl}\n"
        f"CUERPO DEL POST:\n{(body or '').strip()[:2800]}\n"
        f"IDEA VISUAL DEL CREADOR (opcional): {user_idea or 'Ninguna especificada; propón la mejor metáfora visual editorial.'}\n\n"
        f"Reglas obligatorias:\n"
        f"- Si modo es `carousel_plan`, genera exactamente {target_slides} slides: Slide 1 (`HOOK_COVER`), Slides 2..{max(2, target_slides - 1)} (`VALUE` o `PROOF`, un concepto distinto del post por slide, NUNCA repitas el mismo prompt genérico entre slides) y Slide {target_slides} (`CTA` alineado al cierre/DM).\n"
        "- Si modo es `single`, genera 1 slide en `slides` y pon su prompt como `prompt` principal.\n"
        "Devuelve EXCLUSIVAMENTE JSON válido con esta estructura exacta:\n"
        '{"prompt": "...", "negative_prompt": "blurry, deformed, watermark, gibberish text, cluttered, neon slop, stock photo cliché", '
        '"headline_suggestion": "...", "visual_notes": "...", '
        '"slides": [{"slide_number": 1, "role": "HOOK_COVER", "objective": "Objetivo claro en español sencillo", "headline": "Título corto visible en la slide", "subtext": "Frase breve de apoyo visible en la slide", "prompt": "..."}]}'
    )

    parsed, provider_used = await invoke_json(
        "visual_prompt_director",
        llm_user_prompt,
        creator_profile,
    )

    slides_out: list[dict[str, Any]] = det_slides
    headline_suggestion = cover_hl
    visual_notes = (
        f"Dirección de arte optimizada para {ch} ({ratio_code}) en motor "
        f"{'Z-Image-Turbo (difusión limpia sin texto incrustado para superponer titular nítido)' if prov == 'z_image' else prov}: "
        "paleta obsidiana #070B14 + cian #22D3EE + ámbar #F59E0B"
        + (f" · Plan narrativo de {target_slides} slides (Hook → Valor/Prueba → CTA)." if eff_mode == "carousel_plan" else ".")
    )
    negative_prompt = DEFAULT_VISUAL_NEGATIVE_PROMPT

    if parsed and isinstance(parsed, dict):
        raw_slides = parsed.get("slides")
        if isinstance(raw_slides, list) and len(raw_slides) >= (target_slides if eff_mode == "carousel_plan" else 1):
            built_llm_slides: list[dict[str, Any]] = []
            seen_prompts: set[str] = set()
            for idx in range(target_slides):
                item = raw_slides[idx] if idx < len(raw_slides) and isinstance(raw_slides[idx], dict) else {}
                fallback_item = det_slides[idx]
                expected_role = (
                    "HOOK_COVER"
                    if idx == 0
                    else ("CTA" if eff_mode == "carousel_plan" and idx == target_slides - 1 else str(item.get("role") or fallback_item["role"]))
                )
                s_hl = str(item.get("headline") or fallback_item["headline"]).strip()[:80]
                s_sub = str(item.get("subtext") or item.get("subheadline") or fallback_item["subtext"]).strip()[:160]
                s_prompt = str(item.get("prompt") or "").strip()
                norm_p = re.sub(r"\W+", "", s_prompt.lower())
                if len(s_prompt) < 35 or norm_p in seen_prompts:
                    s_prompt = fallback_item["prompt"]
                    norm_p = re.sub(r"\W+", "", s_prompt.lower())
                if prov == "z_image":
                    s_prompt = enforce_zimage_clean_prompt(s_prompt, framing_en)
                seen_prompts.add(norm_p)
                s_obj = str(item.get("objective") or fallback_item.get("objective") or "").strip()[:140]
                built_llm_slides.append(
                    {
                        "slide_number": idx + 1,
                        "role": expected_role,
                        "objective": s_obj,
                        "headline": s_hl,
                        "subtext": s_sub,
                        "prompt": s_prompt,
                    }
                )
            slides_out = built_llm_slides
        elif eff_mode == "single" and isinstance(parsed.get("prompt"), str) and len(str(parsed["prompt"]).strip()) >= 35:
            p_single = str(parsed["prompt"]).strip()
            if prov == "z_image":
                p_single = enforce_zimage_clean_prompt(p_single, framing_en)
            slides_out = [
                {
                    "slide_number": 1,
                    "role": "HOOK_COVER",
                    "headline": str(parsed.get("headline_suggestion") or cover_hl).strip()[:80],
                    "subtext": det_slides[0]["subtext"],
                    "prompt": p_single,
                }
            ]

        if isinstance(parsed.get("headline_suggestion"), str) and parsed["headline_suggestion"].strip():
            headline_suggestion = parsed["headline_suggestion"].strip()[:80]
        elif slides_out:
            headline_suggestion = slides_out[0]["headline"]

        if isinstance(parsed.get("visual_notes"), str) and parsed["visual_notes"].strip():
            visual_notes = parsed["visual_notes"].strip()[:400]

        if isinstance(parsed.get("negative_prompt"), str) and parsed["negative_prompt"].strip():
            negative_prompt = parsed["negative_prompt"].strip()[:300]

    primary_prompt = slides_out[0]["prompt"] if slides_out else det_slides[0]["prompt"]

    return {
        "ok": True,
        "mode": eff_mode,
        "prompt": primary_prompt,
        "negative_prompt": negative_prompt,
        "headline_suggestion": headline_suggestion,
        "visual_notes": visual_notes,
        "skills_applied": list(VISUAL_DIRECTOR_SKILLS),
        "engine_used": provider_used,
        "slides": slides_out,
    }
