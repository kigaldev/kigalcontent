"""Omnichannel 8-Step Blog-First AI Campaign Kit Generator (Gemini -> Ollama -> Deterministic fallback)."""

from __future__ import annotations

from datetime import date, datetime, timezone
import html
import re
from typing import Any
import unicodedata

RESERVED_BLOG_SLUGS = {
    "guia-claude-para-negocios",
    "checklist-automatizacion",
}

SITE_PROFILES: dict[str, dict[str, Any]] = {
    "kikegallego": {
        "site_id": "kikegallego",
        "domain": "kikegallego.com",
        "brand_name": "Kike Gallego",
        "public_base": "https://kikegallego.com/guias",
        "focus": "Estrategia empresarial, criterio directivo, dirección tecnológica y competitividad en pymes.",
        "voice_angle": "Enfoque directivo y de negocio: decisiones de inversión, márgenes, equipo y competitividad real sin tecnicismos vacíos.",
        "default_service": "/analisis-ejecutivo",
        "default_case": "/casos",
        "cta_title": "Da el siguiente paso con criterio directivo",
        "cta_label": "Solicitar Análisis Ejecutivo en kikegallego.com →",
        "cta_url": "https://kikegallego.com/analisis-ejecutivo",
        "service_markers": (
            "/analisis-ejecutivo",
            "/mapa-estrategico",
            "/direccion-tecnologica",
            "/consejero-de-cabecera",
            "/formacion",
            "/contacto",
            "kikegallego.com",
        ),
    },
    "kigaldev": {
        "site_id": "kigaldev",
        "domain": "kigaldev.com",
        "brand_name": "Kigaldev",
        "public_base": "https://kigaldev.com/recursos",
        "focus": "Implementación técnica, automatización de operaciones, desarrollo con IA y conversión web.",
        "voice_angle": "Enfoque práctico de implementación: flujos concretos, conexiones limpias entre herramientas, tiempos y retorno medible.",
        "default_service": "/servicios/automatizacion-operaciones",
        "default_case": "/casos",
        "cta_title": "¿Quieres implantar esto en tu empresa?",
        "cta_label": "Ver servicio de Automatización e IA en kigaldev.com →",
        "cta_url": "https://kigaldev.com/servicios/automatizacion-operaciones",
        "service_markers": (
            "/servicios",
            "/recursos/checklist-automatizacion",
            "/presupuesto",
            "/contacto",
            "kigaldev.com",
        ),
    },
}

_DANGLING_ES_WORDS = {
    "a",
    "al",
    "como",
    "con",
    "cuando",
    "de",
    "del",
    "desde",
    "e",
    "el",
    "en",
    "entre",
    "es",
    "hacia",
    "hasta",
    "la",
    "las",
    "lo",
    "los",
    "o",
    "para",
    "por",
    "que",
    "se",
    "si",
    "sin",
    "sobre",
    "son",
    "su",
    "sus",
    "u",
    "un",
    "una",
    "unas",
    "unos",
    "y",
}

_AI_SLOP_RULES: list[tuple[str, str, str]] = [
    (r"\ben el din[aá]mico mundo actual,?\s*", "en el dinámico mundo actual", "Hoy"),
    (r"\ben el mundo actual,?\s*", "en el mundo actual", "Hoy"),
    (r"\ben la era digital,?\s*", "en la era digital", "Ahora"),
    (r"\ben un entorno cada vez m[aá]s competitivo,?\s*", "en un entorno cada vez más competitivo", "En el día a día del negocio"),
    (r"\bsin lugar a dudas,?\s*", "sin lugar a dudas", ""),
    (r"\bcabe destacar que\s*", "cabe destacar que", ""),
    (r"\bes importante destacar que\s*", "es importante destacar que", ""),
    (r"\bes fundamental que\s*", "es fundamental que", "conviene que "),
    (r"\bes crucial que\s*", "es crucial que", "importa que "),
    (r"\bdescubramos\s+", "descubramos", "Veamos "),
    (r"\bsum[eé]rgete en\s+", "sumérgete en", "Revisa "),
    (r"\bdesbloquea(?:r)? el potencial\b", "desbloquea el potencial", "aprovecha el margen real"),
    (r"\blleva tu (?:empresa|negocio|marca|proyecto) al siguiente nivel\b", "lleva tu negocio al siguiente nivel", "mejora tu operativa diaria"),
    (r"\bsoluciones innovadoras\b", "soluciones innovadoras", "sistemas prácticos"),
    (r"\btransformaci[oó]n digital integral\b", "transformación digital integral", "orden operativo"),
    (r"\becosistema digital\b", "ecosistema digital", "conjunto de herramientas"),
    (r"\bgame[- ]changer\b", "game changer", "cambio práctico"),
    (r"\bno te quedes atr[aá]s\b", "no te quedes atrás", "empieza por un flujo medible"),
    (r"\bnavegar el panorama actual\b", "navegar el panorama actual", "ordenar prioridades"),
    (r"\bpotencia tu (?:empresa|negocio|productividad)\b", "potencia tu negocio", "ordena tu operativa"),
    (r"\brevoluciona tu (?:empresa|negocio|forma de trabajar)\b", "revoluciona tu negocio", "simplifica tu operativa"),
    (r"\ben conclusi[oó]n,?\s*", "en conclusión", "En definitiva, "),
    (r"\badem[aá]s,\s*cabe se[ñn]alar que\s*", "además, cabe señalar que", ""),
    (r"\bes importante tener en cuenta que\s*", "es importante tener en cuenta que", ""),
    (r"\ben [uú]ltima instancia,?\s*", "en última instancia", "al final, "),
    (r"\ben un mundo donde\s*", "en un mundo donde", "cuando "),
]

ANTI_SLOP_VOICE_RULES = (
    "VOZ HUMANA OBLIGATORIA (KIKE GALLEGO · CERO AI SLOP):\n"
    "- Español de España natural, claro y con criterio propio: habla como un consultor que conoce las tripas reales de una pyme.\n"
    "- Alterna frases cortas con ideas concretas (tiempos, costes, cuellos de botella, responsables).\n"
    "- TERMINANTEMENTE PROHIBIDO usar clichés de IA: 'en el dinámico mundo actual', 'en la era digital', "
    "'revoluciona tu negocio', 'lleva tu empresa al siguiente nivel', 'sin lugar a dudas', 'cabe destacar', "
    "'es fundamental', 'es crucial', 'descubramos', 'desbloquea el potencial', 'soluciones innovadoras', "
    "'transformación digital integral', 'game changer', 'no te quedes atrás', 'en conclusión'.\n"
    "- Prohibido cortar frases a medias o dejar preposiciones colgadas al final. Cierra siempre cada bloque.\n"
    "- Si el titular original es largo, sintetiza el tema en 4-6 palabras naturales dentro de ganchos y preguntas; nunca lo pegues a calzador.\n"
)


def detect_ai_slop(text: str) -> list[str]:
    """Detect common Spanish AI-slop clichés in generated or edited copy."""
    src = (text or "").strip()
    if not src:
        return []
    found: list[str] = []
    for pattern, label, _ in _AI_SLOP_RULES:
        if re.search(pattern, src, flags=re.IGNORECASE):
            if label not in found:
                found.append(label)
    return found


def _smart_trim(text: str, max_chars: int, *, ellipsis: bool = False) -> str:
    """Trim text cleanly at a sentence or whole-word boundary without dangling Spanish prepositions."""
    clean = re.sub(r"[ \t]+", " ", (text or "").replace("\r\n", "\n")).strip()
    if not clean or max_chars <= 0:
        return ""
    if len(clean) <= max_chars:
        return clean

    budget = max_chars - 1 if ellipsis and max_chars > 4 else max_chars
    window = clean[: budget + 1]

    # 1. Prefer complete sentence boundary in the upper half of the budget
    sentence_ends = [m.end() for m in re.finditer(r"[.!?…](?=\s|$)", window)]
    min_acceptable = max(18, int(budget * 0.55))
    valid_sentences = [pos for pos in sentence_ends if min_acceptable <= pos <= budget]
    if valid_sentences:
        return clean[: valid_sentences[-1]].strip()

    # 2. Fall back to whole-word boundary
    candidate = clean[:budget]
    if budget < len(clean) and not clean[budget].isspace():
        if " " in candidate:
            candidate = candidate.rsplit(" ", 1)[0]

    candidate = candidate.rstrip(" ,;:-—([{\"'")

    # 3. Strip dangling connector words so we never end with "...en empresas de"
    words = candidate.split(" ")
    while len(words) > 2 and words[-1].lower().strip(".,;:¿¡!?") in _DANGLING_ES_WORDS:
        words.pop()
    candidate = " ".join(words).rstrip(" ,;:-—([{\"'")

    if not candidate:
        candidate = clean[:budget].rstrip()
    if ellipsis and not candidate.endswith((".", "!", "?", "…")):
        candidate = f"{candidate}…"
    return candidate[:max_chars].strip()


def _short_topic_phrase(title: str, max_chars: int = 52) -> str:
    """Produce a concise, natural topic phrase from a potentially long headline."""
    raw = re.sub(r"\s+", " ", (title or "").strip())
    if not raw:
        return "este cambio operativo"
    if len(raw) <= max_chars:
        return raw.rstrip(".:; ")
    head = re.split(r"\s*[:—–-]\s+", raw, maxsplit=1)[0].strip()
    candidate = head if 12 <= len(head) <= max_chars else raw
    return _smart_trim(candidate, max_chars, ellipsis=False).rstrip(".:;, ")


def _repair_truncated_ending(text: str) -> str:
    """Repair text cut off mid-word or on a dangling word unless it ends in a URL or punctuation."""
    stripped = (text or "").strip()
    if not stripped or len(stripped) < 40:
        return stripped
    last_line = stripped.splitlines()[-1].strip()
    if re.search(r"https?://\S+$", last_line) or re.search(r"#[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_]+$", last_line):
        return stripped
    if stripped.endswith((".", "!", "?", "…", '"', "»", ")", "👇", "📌", "→")):
        return stripped
    last_word = re.sub(r"^[^\wáéíóúÁÉÍÓÚñÑ]+|[^\wáéíóúÁÉÍÓÚñÑ]+$", "", stripped.split()[-1].lower())
    if last_word in _DANGLING_ES_WORDS:
        sentence_ends = [m.end() for m in re.finditer(r"[.!?](?=\s|$)", stripped)]
        if sentence_ends and sentence_ends[-1] >= int(len(stripped) * 0.6):
            return stripped[: sentence_ends[-1]].strip()
        words = stripped.split(" ")
        while len(words) > 3 and words[-1].lower().strip(".,;:") in _DANGLING_ES_WORDS:
            words.pop()
        return " ".join(words).rstrip(" ,;:-—") + "."
    return stripped


def _humanize_spanish_text(text: str, *, strip_markdown: bool = False) -> str:
    """Clean AI-slop phrases, fix spacing/emoji clutter, and strip raw markdown on social channels."""
    out = (text or "").replace("\r\n", "\n").strip()
    if not out:
        return ""

    for pattern, _, replacement in _AI_SLOP_RULES:
        out = re.sub(pattern, replacement, out, flags=re.IGNORECASE)

    # Collapse excessive em-dashes and repeated marketing emojis
    out = re.sub(r"\s+—\s+", ", ", out)
    out = re.sub(r"[🚀✨🔥💡📌⚡]{2,}", lambda m: m.group(0)[0], out)
    # Humanizer rule: replace inline em-dashes (—) with natural commas while preserving markdown/list lines
    out = re.sub(r"(?<=\w)\s+—\s+(?=\w)", ", ", out)
    out = re.sub(r"—", ", ", out)

    if strip_markdown:
        out = re.sub(r"^#{1,6}\s+(.+)$", r"\1", out, flags=re.MULTILINE)
        out = re.sub(r"\*\*(.+?)\*\*", r"\1", out)
        out = re.sub(r"__(.+?)__", r"\1", out)
        out = re.sub(r"`([^`]+)`", r"\1", out)
        out = re.sub(r"^\s*[-*]\s+", "• ", out, flags=re.MULTILINE)

    # Tidy punctuation spacing after replacements
    out = re.sub(r"^[,\s]+", "", out)
    out = re.sub(r"\n{3,}", "\n\n", out)
    out = re.sub(r"[ \t]{2,}", " ", out)
    out = re.sub(r"\s+([.,;!?])", r"\1", out)
    return _repair_truncated_ending(out).strip()


def recommend_target_site(title: str, context_notes: str = "") -> tuple[str, str]:
    """Classify article topic as strategic executive (kikegallego.com) vs tech/AI implementation (kigaldev.com)."""
    haystack = f"{title} {context_notes}".lower()
    strategic_terms = (
        "empresas españolas",
        "grandes compañías",
        "pyme",
        "pymes",
        "estrateg",
        "dirección",
        "directivo",
        "gerente",
        "ceo",
        "cto",
        "madurez",
        "competitividad",
        "adopción",
        "brecha",
        "mercado",
        "consejero",
        "formación",
        "presupuesto",
        "rentabilidad",
        "estudio",
        "informe",
        "%",
    )
    tech_terms = (
        "automatiz",
        "onboarding",
        "n8n",
        "make.com",
        "webhook",
        "api",
        "código",
        "codigo",
        "software",
        "cro",
        "landing",
        "claude",
        "openai",
        "gemini",
        "ollama",
        "qwen",
        "workflow",
        "arquitectura",
        "fastapi",
        "next.js",
        "herramienta",
    )
    strat_score = sum(2 for term in strategic_terms if term in haystack)
    tech_score = sum(2 for term in tech_terms if term in haystack)
    if "inteligencia artificial" in haystack or re.search(r"\bia\b", haystack):
        tech_score += 1

    if strat_score > tech_score:
        return (
            "kikegallego",
            "Tema estratégico / de mercado empresarial → recomendado para kikegallego.com.",
        )
    return (
        "kigaldev",
        "Tema técnico / de automatización e IA aplicada → recomendado para kigaldev.com.",
    )


def slugify_blog(text: str) -> str:
    """Create a clean URL-safe ASCII slug avoiding reserved static Next.js routes."""
    norm = unicodedata.normalize("NFKD", (text or "").strip())
    ascii_txt = norm.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_txt).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)[:80].strip("-")
    if not slug:
        slug = "articulo-estrategico"
    if slug in RESERVED_BLOG_SLUGS:
        slug = f"{slug}-guia"
    return slug


def compute_seo_aeo_score(article: dict[str, Any]) -> dict[str, Any]:
    """Compute a beginner-friendly traffic-light SEO/GEO/AEO score for a blog article."""
    title = str(article.get("title") or "").strip()
    seo_title = str(article.get("seo_title") or "").strip()
    desc = str(article.get("description") or "").strip()
    answer = str(article.get("answer_first") or "").strip()
    keyword = str(article.get("keyword") or "").strip()
    body = str(article.get("body_markdown") or "").strip()
    faqs = article.get("faq_items") if isinstance(article.get("faq_items"), list) else []

    body_words = len(body.split())
    answer_words = len(answer.split())
    h2_count = len(re.findall(r"^##\s+", body, flags=re.MULTILINE))
    kw_in_title = bool(keyword and keyword.lower() in (title + " " + seo_title).lower())
    body_lower = body.lower()
    all_cta_markers = SITE_PROFILES["kikegallego"]["service_markers"] + SITE_PROFILES["kigaldev"]["service_markers"]
    has_service_cta = any(marker in body_lower for marker in all_cta_markers)
    has_faq_in_body = "preguntas frecuentes" in body_lower or "### ¿" in body_lower
    slop_matches = detect_ai_slop(f"{answer}\n{body}")

    checks = {
        "seo_title_ok": 10 <= len(seo_title) <= 65,
        "description_ok": 40 <= len(desc) <= 165,
        "answer_first_ok": 25 <= answer_words <= 75,
        "keyword_ok": bool(keyword) and (kw_in_title or keyword.lower() in body_lower),
        "min_words_ok": body_words >= 500,
        "structure_ok": h2_count >= 3 and body_words >= 500,
        "cta_ok": has_service_cta,
        "faq_ok": len(faqs) >= 2 and has_faq_in_body,
        "anti_slop_ok": len(slop_matches) == 0,
    }
    passed = sum(1 for v in checks.values() if v)
    score = round((passed / len(checks)) * 100)
    return {
        "score": score,
        "word_count": body_words,
        "answer_words": answer_words,
        "h2_count": h2_count,
        "faq_count": len(faqs),
        "slop_matches": slop_matches,
        "checks": checks,
    }


def _default_faqs_for_article(working_title: str, site_key: str) -> list[dict[str, str]]:
    topic_short = _short_topic_phrase(working_title, 54).lower()
    if site_key == "kikegallego":
        return [
            {
                "question": f"¿Por qué cambia tanto el resultado en {topic_short} según el tamaño de empresa?",
                "answer": "Las grandes compañías suelen contar con equipo técnico propio, mientras que una pyme necesita elegir uno o dos procesos con retorno rápido antes de abrir proyectos complejos.",
            },
            {
                "question": "¿Qué conviene decidir antes de contratar herramientas o proveedores?",
                "answer": "Definir qué cuello de botella operativo quieres resolver primero y fijar métricas claras (horas ahorradas, errores evitados o margen) en un Análisis Ejecutivo inicial.",
            },
            {
                "question": "¿En cuánto tiempo ve resultados reales una pyme?",
                "answer": "Cuando el alcance está bien acotado desde dirección, los primeros flujos entran en producción entre 2 y 4 semanas sin frenar la actividad diaria.",
            },
        ]
    return [
        {
            "question": f"¿Cuánto cuesta en tiempo implantar un sistema para {topic_short}?",
            "answer": "Un flujo bien acotado queda diseñado, probado y funcionando en producción entre 7 y 15 días laborables.",
        },
        {
            "question": "¿Hace falta cambiar el software que ya usa el equipo?",
            "answer": "No. Se conecta por API o webhooks sobre el CRM, el correo, hojas de cálculo o ERP que ya utilizáis cada día.",
        },
        {
            "question": "¿Cómo se evitan errores automáticos o respuestas imprecisas de la IA?",
            "answer": "Separando las reglas fijas de la capa de redacción y manteniendo revisión humana en los envíos sensibles con clientes.",
        },
    ]


def _ensure_article_completeness(
    art: dict[str, Any],
    *,
    working_title: str,
    context_notes: str,
    icp: str,
    site_key: str,
    site_reason: str,
) -> dict[str, Any]:
    """Guarantee >= 500 words, embedded service CTA link, human voice, and FAQs inside body_markdown."""
    profile = SITE_PROFILES.get(site_key, SITE_PROFILES["kigaldev"])
    short_topic = _short_topic_phrase(working_title, 56)

    art["title"] = _smart_trim(str(art.get("title") or working_title), 120)
    art["seo_title"] = _smart_trim(str(art.get("seo_title") or working_title), 60)
    art["description"] = _humanize_spanish_text(
        _smart_trim(str(art.get("description") or ""), 155)
    )
    art["answer_first"] = _humanize_spanish_text(str(art.get("answer_first") or ""))
    art["keyword"] = _smart_trim(str(art.get("keyword") or working_title.lower()), 48)

    body = _humanize_spanish_text(str(art.get("body_markdown") or "").strip())
    faqs = [
        {
            "question": _humanize_spanish_text(str(f.get("question") or "").strip()),
            "answer": _humanize_spanish_text(str(f.get("answer") or "").strip()),
        }
        for f in (art.get("faq_items") or [])
        if isinstance(f, dict) and str(f.get("question") or "").strip() and str(f.get("answer") or "").strip()
    ]
    if len(faqs) < 3:
        existing_q = {f["question"].lower() for f in faqs}
        for fallback_q in _default_faqs_for_article(working_title, site_key):
            if fallback_q["question"].lower() not in existing_q:
                faqs.append(fallback_q)
            if len(faqs) >= 3:
                break

    servicio = str(art.get("servicio_relacionado") or "").strip()
    valid_prefixes = profile["service_markers"]
    if not servicio or not any(servicio.startswith(p) for p in valid_prefixes if p.startswith("/")):
        servicio = profile["default_service"]

    base_domain = f"https://{profile['domain']}"
    cta_url = str(art.get("cta_url") or f"{base_domain}{servicio}").strip()
    cta_title = str(art.get("cta_title") or profile["cta_title"]).strip()
    cta_label = str(art.get("cta_label") or profile["cta_label"]).strip()

    # Expand body cleanly if below 480 words so deterministic or brief LLM runs always meet 500+
    if len(body.split()) < 480:
        clean_notes = _smart_trim(context_notes.strip(), 240)
        notes_line = f"Partiendo del contexto real (**{clean_notes}**), " if clean_notes else ""
        expansion_sections = [
            (
                f"## Qué está pasando realmente con {short_topic.lower()}\n\n"
                f"{notes_line}"
                f"cuando revisamos la operativa de {icp.lower()}, el freno casi nunca es que falte software en el mercado. "
                f"El atasco aparece al copiar herramientas de moda sin haber ordenado antes prioridades de negocio, responsables y datos mínimos de control.\n\n"
                f"Las grandes corporaciones pueden permitirse meses de pruebas con equipos dedicados; una pyme necesita convertir cada inversión en horas recuperadas, menos fallos repetidos y respuesta comercial más rápida desde el primer mes."
            ),
            (
                "## Los 3 errores que más margen queman al empezar\n\n"
                "- **Empezar por la herramienta y no por el cuello de botella:** pagar licencias o bots sueltos antes de medir qué tarea se come horas de equipo cada semana.\n"
                "- **Dejar procesos críticos sin dueño ni criterio:** automatizar envíos o respuestas sin validación previa termina generando desconfianza interna.\n"
                "- **No medir el punto de partida:** si nadie apunta cuánto tiempo se pierde hoy en seguimiento manual, tampoco podrá demostrar el retorno a los 30 días."
            ),
            (
                "## Hoja de ruta práctica en 4 fases para implantarlo bien\n\n"
                "1. **Diagnóstico con foco en margen (Días 1–3):** localiza los dos flujos con mayor volumen repetitivo y menor riesgo técnico.\n"
                "2. **Entrada única de datos (Días 4–7):** unifica formularios, avisos y estado de cada cliente para evitar hilos duplicados en correo y WhatsApp.\n"
                "3. **Piloto con revisión humana (Días 8–12):** deja que el sistema prepare borradores y resúmenes, pero conserva la última palabra donde tratas con clientes.\n"
                "4. **Medición al día 30:** revisa horas liberadas, tiempo de respuesta y adopción real del equipo antes de pasar al siguiente proceso."
            ),
            (
                "## Qué indicadores mirar al cerrar el primer mes\n\n"
                "Para comprobar si el cambio aporta valor de verdad, vigila tres números sencillos: horas semanales recuperadas, tiempo medio entre que entra una consulta y sale la primera respuesta, y porcentaje de trabajo que ya no vuelve a hojas sueltas."
            ),
        ]
        body = f"{body}\n\n" + "\n\n".join(expansion_sections) if body else "\n\n".join(expansion_sections)

    body_lower = body.lower()
    has_cta_link = any(marker in body_lower for marker in profile["service_markers"])
    if not has_cta_link:
        cta_block = (
            f"\n\n---\n\n"
            f"## {cta_title}\n\n"
            f"Si quieres aterrizar esto en tu empresa con una hoja de ruta realista y sin pruebas a ciegas, "
            f"revisamos tu operativa actual y definimos el primer paso medible.\n\n"
            f"**[{cta_label}]({cta_url})** · También puedes **[escribirnos directamente](/contacto)**."
        )
        faq_match = re.search(r"\n+##\s+Preguntas frecuentes\b", body, flags=re.IGNORECASE)
        if faq_match:
            idx = faq_match.start()
            body = body[:idx].rstrip() + cta_block + "\n\n" + body[idx:].lstrip()
        else:
            body = body.rstrip() + cta_block

    if "preguntas frecuentes" not in body.lower():
        faq_md_lines = ["\n\n---\n\n## Preguntas frecuentes\n"]
        for item in faqs:
            faq_md_lines.append(f"### {item['question']}\n\n{item['answer']}\n")
        body = body.rstrip() + "\n".join(faq_md_lines)

    art["target_site"] = profile["site_id"]
    art["target_site_reason"] = site_reason
    art["servicio_relacionado"] = servicio
    art["caso_relacionado"] = profile["default_case"]
    art["cta_title"] = cta_title
    art["cta_label"] = cta_label
    art["cta_url"] = cta_url
    art["faq_items"] = faqs
    art["body_markdown"] = body.strip()
    art["seo_score"] = compute_seo_aeo_score(art)
    return art


def render_email_html(
    *,
    subject: str,
    preview_text: str,
    body_markdown: str,
    cta_label: str,
    article_url: str,
    author_name: str = "Kike Gallego",
) -> str:
    """Render a clean, responsive, XSS-safe HTML email from plain text / lightweight markdown."""
    safe_subject = html.escape(subject or "Nuevo artículo en el blog")
    safe_preview = html.escape(preview_text or "")
    safe_cta_label = html.escape(cta_label or "Leer el artículo completo →")
    safe_url = html.escape(article_url or "https://kigaldev.com/recursos", quote=True)
    safe_author = html.escape(author_name or "Kike Gallego")

    blocks: list[str] = []
    for raw_para in (body_markdown or "").split("\n\n"):
        para = raw_para.strip()
        if not para:
            continue
        lines = [line.strip() for line in para.splitlines() if line.strip()]
        if all(line.startswith(("- ", "• ", "* ")) for line in lines):
            items = "".join(
                f"<li style='margin:6px 0;color:#1e293b;'>{html.escape(re.sub(r'^[-•*]\s+', '', line))}</li>"
                for line in lines
            )
            blocks.append(f"<ul style='padding-left:20px;margin:14px 0;'>{items}</ul>")
        else:
            escaped = "<br/>".join(html.escape(line) for line in lines)
            blocks.append(f"<p style='margin:14px 0;line-height:1.65;color:#1e293b;'>{escaped}</p>")

    content_html = "\n".join(blocks)
    return (
        "<!doctype html><html lang='es'><head><meta charset='utf-8'/>"
        f"<title>{safe_subject}</title></head>"
        "<body style='margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;'>"
        f"<div style='display:none;max-height:0;overflow:hidden;'>{safe_preview}</div>"
        "<div style='max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;"
        "border-radius:14px;padding:28px;'>"
        f"<h2 style='margin:0 0 16px;color:#0f172a;font-size:21px;line-height:1.3;'>{safe_subject}</h2>"
        f"{content_html}"
        "<div style='margin:26px 0 18px;'>"
        f"<a href='{safe_url}' style='display:inline-block;background:#0284c7;color:#ffffff;"
        "text-decoration:none;font-weight:700;padding:13px 22px;border-radius:10px;'>"
        f"{safe_cta_label}</a></div>"
        "<hr style='border:none;border-top:1px solid #e2e8f0;margin:24px 0 14px;'/>"
        f"<p style='margin:0;font-size:13px;color:#64748b;'>Un saludo,<br/><strong>{safe_author}</strong></p>"
        "</div></body></html>"
    )


def _clamp_gmb_text(text: str, article_url: str, max_chars: int = 1450) -> str:
    """Enforce Google Business Profile 1500-char limit cleanly at sentence boundaries."""
    clean = _humanize_spanish_text(text or "", strip_markdown=True)
    suffix = f"\n\nLee la guía completa aquí: {article_url}" if article_url and article_url not in clean else ""
    budget = max(120, max_chars - len(suffix))
    if len(clean) > budget:
        clean = _smart_trim(clean, budget, ellipsis=False)
    result = f"{clean}{suffix}".strip()
    if len(result) > 1500:
        over = len(result) - 1500
        clean = _smart_trim(clean, max(80, len(clean) - over - 2), ellipsis=False)
        result = f"{clean}{suffix}".strip()
    return result[:1500]


def _clamp_tweet(txt: str, max_len: int = 280) -> str:
    """Clamp a single tweet at whole-word/sentence boundaries without cutting words."""
    clean = _humanize_spanish_text(txt or "", strip_markdown=True)
    if len(clean) <= max_len:
        return clean
    # Preserve trailing URL on last line if present
    url_match = re.search(r"(https?://\S+)$", clean)
    if url_match and len(url_match.group(1)) < max_len - 40:
        url = url_match.group(1)
        head = clean[: url_match.start()].strip()
        avail = max(30, max_len - len(url) - 1)
        trimmed_head = _smart_trim(head, avail, ellipsis=False)
        return f"{trimmed_head}\n{url}".strip()[:max_len]
    return _smart_trim(clean, max_len, ellipsis=False)


def _extract_key_points(body: str, h2s: list[str], short_topic: str) -> list[str]:
    """Extract real concrete bullet/paragraph takeaways from Step 1 body_markdown."""
    points: list[str] = []
    for raw_line in (body or "").splitlines():
        line = raw_line.strip()
        if line.startswith(("- ", "• ", "* ", "1. ", "2. ", "3. ", "4. ")):
            cleaned = _humanize_spanish_text(line, strip_markdown=True).lstrip("•1234567890. ").strip()
            if 28 <= len(cleaned) <= 220 and "http" not in cleaned.lower():
                points.append(_smart_trim(cleaned, 155, ellipsis=False))
        if len(points) >= 5:
            break
    for h2 in h2s:
        clean_h2 = _smart_trim(h2, 65, ellipsis=False)
        if clean_h2 and "preguntas frecuentes" not in clean_h2.lower() and len(points) < 5:
            points.append(clean_h2)
    defaults = [
        f"Empieza por el cuello de botella real en {short_topic.lower()}, no por comprar licencias sueltas.",
        "Unifica la entrada de datos en un único punto para eliminar hilos repetidos.",
        "Deja la ejecución repetitiva al sistema y reserva la revisión humana para lo importante.",
        "Mide horas recuperadas y velocidad de respuesta a los 30 días.",
    ]
    for d in defaults:
        if len(points) >= 5:
            break
        points.append(d)
    return points[:5]


def _article_context_digest(
    working_title: str,
    context_notes: str,
    article_payload: dict[str, Any] | None,
    article_url: str,
    target_site: str | None = None,
) -> dict[str, Any]:
    art = article_payload or {}
    title = str(art.get("title") or working_title or "Artículo estratégico").strip()
    raw_answer = str(art.get("answer_first") or art.get("description") or context_notes or title).strip()
    answer = _humanize_spanish_text(_smart_trim(raw_answer, 420), strip_markdown=True)
    body = str(art.get("body_markdown") or context_notes or "").strip()
    keyword = _smart_trim(str(art.get("keyword") or title), 48)
    h2s = [h.strip() for h in re.findall(r"^##\s+(.+)$", body, flags=re.MULTILINE) if "preguntas frecuentes" not in h.lower()]
    short_topic = _short_topic_phrase(title, 54)

    resolved_site = target_site if target_site in SITE_PROFILES else str(art.get("target_site") or "")
    if resolved_site not in SITE_PROFILES:
        if "kikegallego.com" in (article_url or "").lower():
            resolved_site = "kikegallego"
        elif "kigaldev.com" in (article_url or "").lower():
            resolved_site = "kigaldev"
        else:
            resolved_site, _ = recommend_target_site(title, context_notes)
    site_cfg = SITE_PROFILES[resolved_site]
    effective_url = (article_url or f"{site_cfg['public_base']}/{slugify_blog(title)}").strip()

    return {
        "title": title,
        "short_topic": short_topic,
        "answer": answer or title,
        "body_excerpt": _smart_trim(body, 2600),
        "keyword": keyword,
        "h2_items": h2s[:6],
        "h2_list": " | ".join(h2s[:5]) if h2s else short_topic,
        "key_points": _extract_key_points(body, h2s, short_topic),
        "url": effective_url,
        "target_site": resolved_site,
        "site_domain": site_cfg["domain"],
        "site_brand": site_cfg["brand_name"],
        "site_voice_angle": site_cfg["voice_angle"],
        "site_cta_label": str(art.get("cta_label") or site_cfg["cta_label"]),
        "site_cta_url": str(art.get("cta_url") or site_cfg["cta_url"]),
    }


def _clean_tags(raw: Any, fallback: list[str], limit: int = 5) -> list[str]:
    if not isinstance(raw, list):
        return fallback[:limit]
    out: list[str] = []
    for item in raw:
        token = re.sub(r"[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ_]", "", str(item or "").lstrip("#").strip())
        if 2 <= len(token) <= 28:
            tag = f"#{token}"
            if tag.lower() not in {x.lower() for x in out}:
                out.append(tag)
        if len(out) >= limit:
            break
    return out or fallback[:limit]


async def generate_campaign_step_task(
    router: Any,
    *,
    step: str,
    working_title: str,
    context_notes: str = "",
    article_payload: dict[str, Any] | None = None,
    article_url: str = "",
    creator_profile: dict[str, Any] | None = None,
    instructions: str = "",
    reel_count: int = 3,
    story_count: int = 4,
    slide_count: int = 7,
    twitter_mode: str = "thread",
    thread_count: int = 3,
    target_site: str | None = None,
) -> tuple[Any, str, bool]:
    """Generate one step of the 8-step omnichannel campaign kit via Gemini/Ollama or deterministic fallback."""
    profile = creator_profile or {}
    author_name = str(profile.get("name") or "Kike Gallego")
    niche = str(profile.get("niche") or "Digitalización, automatización e IA aplicada a pymes")
    icp = str(profile.get("ideal_customer_profile") or "Dueños y gerentes de pymes")
    digest = _article_context_digest(
        working_title,
        context_notes,
        article_payload,
        article_url,
        target_site=target_site,
    )
    extra_instr = f"\nINSTRUCCIONES DEL USUARIO: {instructions.strip()}\n" if instructions.strip() else ""
    site_context = (
        f"WEB ACTIVA: {digest['site_domain']} ({digest['site_brand']})\n"
        f"ENFOQUE DE MARCA: {digest['site_voice_angle']}\n"
    )

    if step == "article":
        rec_site, rec_reason = recommend_target_site(working_title, context_notes)
        chosen_site = target_site if target_site in SITE_PROFILES else rec_site
        site_cfg = SITE_PROFILES[chosen_site]
        site_reason = (
            rec_reason
            if chosen_site == rec_site
            else f"Web seleccionada manualmente: {site_cfg['domain']}."
        )
        prompt = (
            f"Redacta un artículo completo en español de España para el blog de {site_cfg['domain']} ({site_cfg['focus']})\n"
            f"Optimizado para SEO clásico, GEO (Google AI Overviews) y AEO (ChatGPT/Perplexity).\n"
            f"{ANTI_SLOP_VOICE_RULES}"
            f"IDEA BASE: {working_title}\n"
            f"CONTEXTO / NOTAS: {context_notes or 'Sin notas adicionales.'}\n"
            f"NICHO: {niche} · ICP: {icp}\n"
            f"REQUISITOS OBLIGATORIOS:\n"
            f"1. Extensión mínima real de 700 a 1.050 palabras en `body_markdown` (prohibido resumir o cortar frases).\n"
            f"2. Estructura clara con mínimo 3-4 encabezados `##` (H2), viñetas accionables y pasos reales.\n"
            f"3. Incluye dentro de `body_markdown` un bloque CTA enlazando al servicio principal: [{site_cfg['cta_label']}]({site_cfg['cta_url']}).\n"
            f"4. Incluye al final de `body_markdown` la sección `## Preguntas frecuentes` con las mismas 3 preguntas (`### Pregunta` + respuesta) de `faq_items`.\n"
            f"{extra_instr}"
            "Devuelve EXCLUSIVAMENTE JSON válido con:\n"
            '{"title": "H1 claro y directo", "seo_title": "<=60 chars", "slug": "kebab-case-sin-tildes", '
            '"description": "Meta description <=155 chars", '
            '"answer_first": "Párrafo directo de 40-60 palabras respondiendo qué es y el impacto real", '
            f'"keyword": "keyword principal", "servicio_relacionado": "{site_cfg["default_service"]}", '
            f'"caso_relacionado": "{site_cfg["default_case"]}", '
            '"body_markdown": "Artículo completo >=700 palabras con ## H2, listas, bloque CTA al servicio y sección ## Preguntas frecuentes", '
            '"faq_items": [{"question": "...", "answer": "..."}], '
            '"cover_image_prompt": "Prompt editorial minimalista en inglés para portada 16:9 sin texto"}'
        )
        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=4096
        )
        if parsed and str(parsed.get("body_markdown") or "").strip():
            title = str(parsed.get("title") or working_title).strip()
            slug = slugify_blog(str(parsed.get("slug") or title))
            art = {
                "title": title,
                "seo_title": _smart_trim(str(parsed.get("seo_title") or title), 60),
                "slug": slug,
                "description": _smart_trim(str(parsed.get("description") or digest["answer"]), 155),
                "answer_first": str(parsed.get("answer_first") or "").strip(),
                "keyword": _smart_trim(str(parsed.get("keyword") or title), 45),
                "date": date.today().isoformat(),
                "servicio_relacionado": str(parsed.get("servicio_relacionado") or site_cfg["default_service"]),
                "caso_relacionado": str(parsed.get("caso_relacionado") or site_cfg["default_case"]),
                "body_markdown": str(parsed.get("body_markdown") or "").strip(),
                "faq_items": parsed.get("faq_items") if isinstance(parsed.get("faq_items"), list) else [],
                "cover_image_prompt": str(
                    parsed.get("cover_image_prompt")
                    or f"Clean editorial minimalist studio photography representing {title}, warm neutral slate and cobalt accent, crisp natural light, no text"
                ),
                "cover_image_url": (article_payload or {}).get("cover_image_url", ""),
            }
            art = _ensure_article_completeness(
                art,
                working_title=working_title,
                context_notes=context_notes,
                icp=icp,
                site_key=chosen_site,
                site_reason=site_reason,
            )
            return art, provider, provider != "deterministic"

        slug = slugify_blog(working_title)
        short_t = _short_topic_phrase(working_title, 54)
        art = {
            "title": working_title,
            "seo_title": _smart_trim(working_title, 58),
            "slug": slug,
            "description": _smart_trim(
                f"Guía práctica sobre {short_t.lower()}: errores frecuentes, criterios reales y plan paso a paso en tu empresa.",
                155,
            ),
            "answer_first": (
                f"{short_t} marca una diferencia operativa clara entre las empresas que sistematizan decisiones "
                f"y las que siguen resolviendo procesos a mano. En {site_cfg['brand_name']} ayudamos a {_smart_trim(icp.lower(), 60)} "
                f"a convertirlo en ahorro real de horas desde el primer mes."
            ),
            "keyword": _smart_trim(short_t.lower(), 48),
            "date": date.today().isoformat(),
            "servicio_relacionado": site_cfg["default_service"],
            "caso_relacionado": site_cfg["default_case"],
            "body_markdown": (
                f"El debate sobre **{short_t}** ya no va de modas tecnológicas, sino de margen, velocidad y criterio operativo.\n\n"
                f"Cuando una empresa supera sus primeros clientes estables, cualquier tarea que depende de memoria manual o hilos sueltos termina frenando al equipo y encareciendo la entrega."
            ),
            "faq_items": _default_faqs_for_article(working_title, chosen_site),
            "cover_image_prompt": f"Editorial minimalist tech workspace illustrating {working_title}, slate blue and warm paper tones, no text",
            "cover_image_url": (article_payload or {}).get("cover_image_url", ""),
        }
        art = _ensure_article_completeness(
            art,
            working_title=working_title,
            context_notes=context_notes,
            icp=icp,
            site_key=chosen_site,
            site_reason=site_reason,
        )
        return art, "deterministic", False

    if step == "linkedin":
        prompt = (
            f"Adapta este artículo del blog a un post de LinkedIn de lectura rápida para {icp}, con enlace al artículo.\n"
            f"{ANTI_SLOP_VOICE_RULES}"
            f"{site_context}"
            f"REGLAS LINKEDIN:\n"
            f"- `hook`: frase completa <=135 caracteres antes del '...ver más' (con dato o fricción real, SIN cortar a medias).\n"
            f"- `post_body`: párrafos cortos de 1-2 líneas y viñetas `• `. SIN `**` ni `#` ni enlaces rotos. Debe cerrar con CTA y el enlace {digest['url']}.\n"
            f"ARTÍCULO: {digest['title']}\nURL DEL ARTÍCULO: {digest['url']}\n"
            f"IDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\nEXTRACTO: {digest['body_excerpt'][:1500]}\n"
            f"{extra_instr}"
            'Devuelve JSON válido: {"hook": "<=135 chars gancho completo", '
            '"post_body": "cuerpo limpio en viñetas cortas con CTA hacia la web", '
            '"first_comment": "comentario complementario con enlace al artículo", '
            '"include_link_in_body": true, "hashtags": ["#Pymes", "#Automatizacion"]}'
        )
        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=2400
        )
        if parsed and str(parsed.get("post_body") or "").strip():
            hook = _smart_trim(
                _humanize_spanish_text(str(parsed.get("hook") or digest["short_topic"]), strip_markdown=True),
                135,
            )
            body = _humanize_spanish_text(str(parsed.get("post_body") or ""), strip_markdown=True)
            include_link = bool(parsed.get("include_link_in_body", True))
            if include_link and digest["url"] not in body:
                body = f"{body}\n\n🔗 Lee el artículo completo aquí: {digest['url']}"
            first_c = _humanize_spanish_text(
                str(parsed.get("first_comment") or f"📌 Guía completa y pasos prácticos aquí: {digest['url']}"),
                strip_markdown=True,
            )
            tags = _clean_tags(parsed.get("hashtags"), ["#Pymes", "#Automatizacion", "#Estrategia"], limit=5)
            return {
                "hook": hook,
                "post_body": body,
                "first_comment": first_c,
                "include_link_in_body": include_link,
                "article_url": digest["url"],
                "hashtags": tags,
            }, provider, provider != "deterministic"

        pts = digest["key_points"]
        hook = _smart_trim(f"{digest['short_topic']}: dónde se atascan casi todas las pymes (y cómo ordenarlo)", 135)
        body = (
            f"{digest['answer']}\n\n"
            f"Al bajar esto a operativa real vemos tres claves que marcan la diferencia:\n"
            f"• {pts[0]}\n"
            f"• {pts[1]}\n"
            f"• {pts[2]}\n\n"
            f"He resumido la guía completa en {digest['site_domain']} sin humo ni teoría vacía.\n\n"
            f"🔗 Léela entera aquí: {digest['url']}"
        )
        return {
            "hook": hook,
            "post_body": _humanize_spanish_text(body, strip_markdown=True),
            "first_comment": f"📌 Enlace directo al artículo en {digest['site_domain']}: {digest['url']}",
            "include_link_in_body": True,
            "article_url": digest["url"],
            "hashtags": ["#Pymes", "#Estrategia" if digest["target_site"] == "kikegallego" else "#Automatizacion", "#Operaciones"],
        }, "deterministic", False

    if step == "reels":
        prompt = (
            f"A partir de este artículo del blog, crea exactamente {reel_count} guiones distintos para vídeo corto (Instagram Reels, TikTok y YouTube Shorts).\n"
            f"{ANTI_SLOP_VOICE_RULES}"
            f"{site_context}"
            f"REGLAS DE GUIÓN:\n"
            f"- Ángulos obligatorios: Reel 1 Problema real, Reel 2 Método en 3 pasos, Reel 3 Error común o caso práctico.\n"
            f"- Cada Reel DEBE tener 4 bloques completos (Gancho 0-3s, Problema real, Clave práctica, Cierre y CTA), con `audio_voiceover` escrito como español hablado natural para leer en teleprompter (frases completas, sin cortes).\n"
            f"- `youtube_shorts_title` máximo 60 caracteres completos (nunca cortes palabras).\n"
            f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\nEXTRACTO: {digest['body_excerpt'][:1600]}\n"
            f"{extra_instr}"
            'Devuelve JSON válido: {"reels": [{"reel_id": "reel-1", "angle_title": "...", "hook_0_3s": "...", "duration_target_sec": 45, '
            '"blocks": [{"block_id": "b1", "section_label": "Gancho (0-3s)", "timecode": "00:00 - 00:04", "audio_voiceover": "...", "on_screen_text": "TEXTO CORTO", "visual_direction": "..."}], '
            '"instagram_caption": "...", "tiktok_caption": "...", "youtube_shorts_title": "<=60c", "youtube_shorts_description": "..."}]}'
        )
        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=4096
        )
        if parsed and isinstance(parsed.get("reels"), list) and len(parsed["reels"]) >= 2:
            reels: list[dict[str, Any]] = []
            for idx, r in enumerate(parsed["reels"][:reel_count], start=1):
                if not isinstance(r, dict):
                    continue
                raw_blocks = r.get("blocks") if isinstance(r.get("blocks"), list) else []
                clean_blocks = []
                for b_idx, blk in enumerate(raw_blocks, start=1):
                    if not isinstance(blk, dict):
                        continue
                    clean_blocks.append(
                        {
                            "block_id": str(blk.get("block_id") or f"r{idx}-{b_idx}"),
                            "section_label": str(blk.get("section_label") or f"Bloque {b_idx}").strip(),
                            "timecode": str(blk.get("timecode") or "00:00 - 00:10").strip(),
                            "audio_voiceover": _humanize_spanish_text(str(blk.get("audio_voiceover") or ""), strip_markdown=True),
                            "on_screen_text": _smart_trim(str(blk.get("on_screen_text") or ""), 45),
                            "visual_direction": str(blk.get("visual_direction") or "Plano directo a cámara.").strip(),
                        }
                    )
                hook_txt = _humanize_spanish_text(str(r.get("hook_0_3s") or digest["short_topic"]), strip_markdown=True)
                if len(clean_blocks) < 3:
                    clean_blocks = [
                        {
                            "block_id": f"r{idx}-1",
                            "section_label": "Gancho (0-3s)",
                            "timecode": "00:00 - 00:04",
                            "audio_voiceover": hook_txt,
                            "on_screen_text": "EL FOCO REAL",
                            "visual_direction": "Primer plano directo a cámara.",
                        },
                        {
                            "block_id": f"r{idx}-2",
                            "section_label": "Clave práctica",
                            "timecode": "00:04 - 00:28",
                            "audio_voiceover": digest["answer"],
                            "on_screen_text": "PASO A PASO",
                            "visual_direction": "Plano medio con esquema claro en pantalla.",
                        },
                        {
                            "block_id": f"r{idx}-3",
                            "section_label": "Cierre y CTA",
                            "timecode": "00:28 - 00:42",
                            "audio_voiceover": f"Tienes la guía completa en {digest['site_domain']}. Guárdate este vídeo.",
                            "on_screen_text": "GUÍA EN LA WEB",
                            "visual_direction": "Zoom sutil final.",
                        },
                    ]
                yt_title = _smart_trim(
                    _humanize_spanish_text(str(r.get("youtube_shorts_title") or r.get("angle_title") or digest["short_topic"]), strip_markdown=True),
                    60,
                )
                reels.append(
                    {
                        "reel_id": str(r.get("reel_id") or f"reel-{idx}"),
                        "angle_title": _smart_trim(str(r.get("angle_title") or f"Reel {idx}"), 70),
                        "hook_0_3s": _smart_trim(hook_txt, 140),
                        "duration_target_sec": int(r.get("duration_target_sec") or 45),
                        "blocks": clean_blocks,
                        "instagram_caption": _humanize_spanish_text(str(r.get("instagram_caption") or digest["answer"]), strip_markdown=True),
                        "tiktok_caption": _humanize_spanish_text(str(r.get("tiktok_caption") or hook_txt), strip_markdown=True),
                        "youtube_shorts_title": yt_title,
                        "youtube_shorts_description": _humanize_spanish_text(
                            str(r.get("youtube_shorts_description") or f"{digest['answer']}\n\nArtículo completo: {digest['url']}"),
                            strip_markdown=True,
                        ),
                        "raw_media_url": "",
                        "master_media_url": "",
                        "qc_status": "PENDING",
                    }
                )
            if reels:
                return reels, provider, provider != "deterministic"

        short_t = digest["short_topic"]
        pts = digest["key_points"]
        angles = [
            (
                "Reel 1 · El error que frena tu margen",
                f"El problema con {short_t.lower()} casi nunca es falta de software: es empezar sin haber ordenado el proceso.",
                pts[0],
                40,
            ),
            (
                "Reel 2 · Cómo estructurarlo en 3 pasos",
                f"Si quieres aplicar {short_t.lower()} sin volver loco a tu equipo, quédate con este orden de 3 pasos.",
                pts[1],
                48,
            ),
            (
                "Reel 3 · Lo que cambia al medirlo en 30 días",
                f"Cuando dejas de hacer {short_t.lower()} a mano, el cambio no está en la herramienta, sino en las horas que recuperas.",
                pts[2],
                45,
            ),
        ][:reel_count]
        fallback_reels = []
        for idx, (angle_title, hook, mid_point, dur) in enumerate(angles, start=1):
            fallback_reels.append(
                {
                    "reel_id": f"reel-{idx}",
                    "angle_title": angle_title,
                    "hook_0_3s": hook,
                    "duration_target_sec": dur,
                    "blocks": [
                        {
                            "block_id": f"r{idx}-1",
                            "section_label": "Gancho (0-3s)",
                            "timecode": "00:00 - 00:04",
                            "audio_voiceover": hook,
                            "on_screen_text": "EL ERROR MÁS CARO",
                            "visual_direction": "Primer plano directo a cámara con corte seco.",
                        },
                        {
                            "block_id": f"r{idx}-2",
                            "section_label": "El problema real",
                            "timecode": "00:04 - 00:16",
                            "audio_voiceover": _smart_trim(digest["answer"], 180),
                            "on_screen_text": "LO QUE SE ATASCA",
                            "visual_direction": "Plano medio señalando puntos clave o captura real.",
                        },
                        {
                            "block_id": f"r{idx}-3",
                            "section_label": "Qué cambiar primero",
                            "timecode": "00:16 - 00:32",
                            "audio_voiceover": f"{mid_point} Primero ordena la entrada única, automatiza los avisos repetitivos y mide el ahorro semanal.",
                            "on_screen_text": "3 PASOS CLAROS",
                            "visual_direction": "B-roll mostrando esquema sencillo en pantalla.",
                        },
                        {
                            "block_id": f"r{idx}-4",
                            "section_label": "Cierre y CTA",
                            "timecode": "00:32 - 00:42",
                            "audio_voiceover": f"Tienes la guía completa paso a paso en {digest['site_domain']}. Guárdate este vídeo para revisarlo con tu equipo.",
                            "on_screen_text": "GUÍA EN LA WEB",
                            "visual_direction": "Zoom sutil + indicación visual hacia descripción/bio.",
                        },
                    ],
                    "instagram_caption": f"{hook}\n\nTienes el desglose completo en el nuevo artículo de {digest['site_domain']}.\n\n#Pymes #Automatizacion #Operaciones",
                    "tiktok_caption": f"{hook} #pymes #automatizacion #negocios",
                    "youtube_shorts_title": _smart_trim(angle_title, 58),
                    "youtube_shorts_description": f"{hook}\n\nArtículo completo: {digest['url']}",
                    "raw_media_url": "",
                    "master_media_url": "",
                    "qc_status": "PENDING",
                }
            )
        return fallback_reels, "deterministic", False

    if step == "carousel":
        prompt = (
            f"Extrae las ideas más potentes de este artículo y crea un carrusel de exactamente {slide_count} slides para Instagram Feed.\n"
            f"{ANTI_SLOP_VOICE_RULES}"
            f"{site_context}"
            f"REGLAS CARRUSEL:\n"
            f"- Slide 1 (`COVER`): titular directo <=8 palabras que frene el scroll + subtítulo corto.\n"
            f"- Slides 2..{slide_count - 1} (`VALUE`): 1 idea concreta del artículo por tarjeta (`headline` completo <=55 chars, `body` <=28 palabras sin cortes).\n"
            f"- Última Slide (`CTA`): cierre invitando a guardar y leer el artículo en {digest['url']}.\n"
            f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\nEXTRACTO: {digest['body_excerpt'][:1700]}\n"
            f"{extra_instr}"
            'Devuelve JSON válido: {"slides": [{"slide_number": 1, "role": "COVER|VALUE|CTA", "headline": "<=8 palabras", "body": "<=28 palabras"}], '
            '"caption": "caption cercano y limpio para Instagram Feed", "hashtags": ["#Pymes", "#Automatizacion"]}'
        )
        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=2800
        )
        if parsed and isinstance(parsed.get("slides"), list) and len(parsed["slides"]) >= 4:
            slides = []
            raw_list = [s for s in parsed["slides"][:10] if isinstance(s, dict)]
            for i, s in enumerate(raw_list, start=1):
                default_role = "COVER" if i == 1 else ("CTA" if i == len(raw_list) else "VALUE")
                slides.append(
                    {
                        "slide_number": i,
                        "role": str(s.get("role") or default_role),
                        "headline": _smart_trim(
                            _humanize_spanish_text(str(s.get("headline") or digest["short_topic"]), strip_markdown=True),
                            62,
                        ),
                        "body": _smart_trim(
                            _humanize_spanish_text(str(s.get("body") or ""), strip_markdown=True),
                            185,
                        ),
                    }
                )
            if slides:
                return {
                    "slides": slides,
                    "caption": _humanize_spanish_text(
                        str(parsed.get("caption") or f"Resumen visual sobre {digest['short_topic']}."),
                        strip_markdown=True,
                    ),
                    "hashtags": _clean_tags(parsed.get("hashtags"), ["#Pymes", "#Automatizacion", "#Productividad", "#Negocios"], limit=6),
                    "article_url": digest["url"],
                }, provider, provider != "deterministic"

        h2_items = digest["h2_items"]
        pts = digest["key_points"]
        slides = [
            {"slide_number": 1, "role": "COVER", "headline": _smart_trim(digest["short_topic"], 54), "body": "Las claves reales del artículo que puedes aplicar esta semana →"},
            {"slide_number": 2, "role": "VALUE", "headline": _smart_trim(h2_items[0] if len(h2_items) > 0 else "1. El cuello de botella real", 52), "body": _smart_trim(digest["answer"], 165)},
            {"slide_number": 3, "role": "VALUE", "headline": _smart_trim(h2_items[1] if len(h2_items) > 1 else "2. Qué falla al empezar", 52), "body": _smart_trim(pts[0], 165)},
            {"slide_number": 4, "role": "VALUE", "headline": _smart_trim(h2_items[2] if len(h2_items) > 2 else "3. Sistema paso a paso", 52), "body": _smart_trim(pts[1], 165)},
            {"slide_number": 5, "role": "VALUE", "headline": "4. Revisión humana clave", "body": _smart_trim(pts[2], 165)},
            {"slide_number": 6, "role": "VALUE", "headline": "5. Qué medir al día 30", "body": _smart_trim(pts[3], 165)},
            {"slide_number": 7, "role": "CTA", "headline": "¿Quieres la guía completa?", "body": f"Guarda este carrusel y lee todos los ejemplos en {digest['url']}"},
        ][:slide_count]
        for idx, sl in enumerate(slides, start=1):
            sl["slide_number"] = idx
        slides[-1]["role"] = "CTA"
        return {
            "slides": slides,
            "caption": _humanize_spanish_text(
                f"{digest['short_topic']}\n\nDesliza para ver los puntos clave que acabamos de publicar en {digest['site_domain']}.\n\nGuárdalo para comentarlo con tu equipo.",
                strip_markdown=True,
            ),
            "hashtags": ["#Pymes", "#Estrategia" if digest["target_site"] == "kikegallego" else "#Automatizacion", "#Productividad", "#Negocios"],
            "article_url": digest["url"],
        }, "deterministic", False

    if step == "email":
        prompt = (
            f"Genera un email resumen cercano (de persona a persona) para enviar a nuestra lista, invitando a leer el artículo completo en {digest['url']}.\n"
            f"{ANTI_SLOP_VOICE_RULES}"
            f"{site_context}"
            f"REGLAS EMAIL:\n"
            f"- `subject_options`: 3 asuntos naturales <=55 caracteres COMPLETOS (sin clickbait ni palabras cortadas).\n"
            f"- `preview_text`: <=90 caracteres completos.\n"
            f"- `body_markdown`: entre 140 y 220 palabras, explicando por qué importa hoy y 3 aprendizajes del artículo, cerrando antes del botón CTA.\n"
            f"ARTÍCULO: {digest['title']}\nURL DEL ARTÍCULO: {digest['url']}\n"
            f"IDEA CENTRAL: {digest['answer']}\nEXTRACTO: {digest['body_excerpt'][:1500]}\n"
            f"{extra_instr}"
            'Devuelve JSON válido: {"subject_options": ["Asunto 1", "Asunto 2", "Asunto 3"], '
            '"preview_text": "<=90 chars", "body_markdown": "cuerpo 140-220 palabras sin el botón CTA", '
            '"cta_label": "Leer el artículo completo →"}'
        )
        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=2800
        )
        if parsed and str(parsed.get("body_markdown") or "").strip():
            subjects = [
                _smart_trim(_humanize_spanish_text(str(s), strip_markdown=True), 55)
                for s in (parsed.get("subject_options") or [])
                if str(s).strip()
            ][:3]
            if not subjects:
                subjects = [_smart_trim(f"Nueva guía: {digest['short_topic']}", 55)]
            preview = _smart_trim(
                _humanize_spanish_text(str(parsed.get("preview_text") or digest["answer"]), strip_markdown=True),
                90,
            )
            body_md = _humanize_spanish_text(str(parsed.get("body_markdown") or ""), strip_markdown=True)
            cta_label = str(parsed.get("cta_label") or "Leer el artículo completo →").strip()
            return {
                "subject_options": subjects,
                "selected_subject": subjects[0],
                "preview_text": preview,
                "body_markdown": body_md,
                "cta_label": cta_label,
                "cta_url": digest["url"],
                "html_preview": render_email_html(
                    subject=subjects[0],
                    preview_text=preview,
                    body_markdown=body_md,
                    cta_label=cta_label,
                    article_url=digest["url"],
                    author_name=author_name,
                ),
            }, provider, provider != "deterministic"

        short_t = digest["short_topic"]
        pts = digest["key_points"]
        subjects = [
            _smart_trim(f"Nueva guía: {short_t}", 55),
            _smart_trim(f"Cómo enfocar {short_t.lower()}", 55),
            "Lo que frena tu operativa (y cómo ordenarlo)",
        ]
        preview = _smart_trim(f"Ideas prácticas en {digest['site_domain']}: {short_t}.", 90)
        body_md = _humanize_spanish_text(
            f"Hola,\n\nAcabo de subir una nueva guía a {digest['site_domain']} sobre {short_t.lower()}.\n\n"
            f"{digest['answer']}\n\n"
            f"En el artículo repasamos al detalle:\n"
            f"• {pts[0]}\n"
            f"• {pts[1]}\n"
            f"• {pts[2]}\n\n"
            f"Si quieres ver los ejemplos completos y los pasos para aplicarlo en tu equipo sin complicarte, lo tienes aquí:",
            strip_markdown=True,
        )
        cta_label = "Leer el artículo completo →"
        return {
            "subject_options": subjects,
            "selected_subject": subjects[0],
            "preview_text": preview,
            "body_markdown": body_md,
            "cta_label": cta_label,
            "cta_url": digest["url"],
            "html_preview": render_email_html(
                subject=subjects[0],
                preview_text=preview,
                body_markdown=body_md,
                cta_label=cta_label,
                article_url=digest["url"],
                author_name=author_name,
            ),
        }, "deterministic", False

    if step == "stories":
        prompt = (
            f"Crea una secuencia de exactamente {story_count} Stories para Instagram basadas en este artículo.\n"
            f"{ANTI_SLOP_VOICE_RULES}"
            f"{site_context}"
            "REGLA OBLIGATORIA:\n"
            "- La Story 1 DEBE ser encuesta (`story_type='POLL'`) con `poll_question` natural y corta (<=65 chars completos) y 2-3 opciones fáciles.\n"
            "- Las Stories intermedias (`VALUE`) dan ideas concretas en texto visual corto (<=170 chars completos).\n"
            f"- La última Story (número {story_count}) DEBE tener `story_type='CTA_LINK'` con `link_url='{digest['url']}'`.\n"
            f"ARTÍCULO: {digest['title']}\nURL: {digest['url']}\nIDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\n"
            f"{extra_instr}"
            'Devuelve JSON válido: {"stories": [{"story_number": 1, "story_type": "POLL|VALUE|CTA_LINK", "headline": "...", '
            '"on_screen_text": "...", "visual_hint": "...", "poll_question": "...", "poll_options": ["...", "..."], '
            '"link_sticker_label": "Leer guía completa", "link_url": "..."}]}'
        )
        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=2800
        )
        if parsed and isinstance(parsed.get("stories"), list) and len(parsed["stories"]) >= 3:
            stories: list[dict[str, Any]] = []
            raw_list = [s for s in parsed["stories"][:story_count] if isinstance(s, dict)]
            for idx, st in enumerate(raw_list, start=1):
                is_first = idx == 1
                is_last = idx == len(raw_list)
                s_type = "POLL" if is_first else ("CTA_LINK" if is_last else "VALUE")
                stories.append(
                    {
                        "story_number": idx,
                        "story_type": s_type,
                        "headline": _smart_trim(str(st.get("headline") or f"Story {idx}"), 45),
                        "on_screen_text": _smart_trim(
                            _humanize_spanish_text(str(st.get("on_screen_text") or digest["short_topic"]), strip_markdown=True),
                            175,
                        ),
                        "visual_hint": str(st.get("visual_hint") or "Foto vertical de tu escritorio o pantalla limpia."),
                        "poll_question": _smart_trim(
                            _humanize_spanish_text(str(st.get("poll_question") or f"¿Cómo lleváis {digest['short_topic'].lower()}?"), strip_markdown=True),
                            70,
                        )
                        if is_first
                        else "",
                        "poll_options": [
                            _smart_trim(str(o), 32)
                            for o in (st.get("poll_options") or ["Todo manual 😅", "A medias", "Sistematizado ⚡"])[:3]
                            if str(o).strip()
                        ]
                        if is_first
                        else [],
                        "link_sticker_label": str(st.get("link_sticker_label") or "Leer artículo completo") if is_last else "",
                        "link_url": digest["url"] if is_last else "",
                    }
                )
            if stories:
                return stories, provider, provider != "deterministic"

        short_t = digest["short_topic"]
        pts = digest["key_points"]
        fallback_stories = [
            {
                "story_number": 1,
                "story_type": "POLL",
                "headline": "Encuesta rápida",
                "on_screen_text": f"Pregunta rápida sobre {short_t.lower()}:",
                "visual_hint": "Selfie corto o escritorio con fondo limpio y sticker de Encuesta centrado.",
                "poll_question": _smart_trim(f"¿Cómo lleváis hoy {short_t.lower()}?", 68),
                "poll_options": ["Todo manual 😅", "A medias", "Ya automatizado ⚡"],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 2,
                "story_type": "VALUE",
                "headline": "Lo que suele fallar",
                "on_screen_text": _smart_trim(pts[0], 165),
                "visual_hint": "Foto de libreta, pizarra o captura señalando el punto clave.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 3,
                "story_type": "VALUE",
                "headline": "Qué funciona mejor",
                "on_screen_text": _smart_trim(digest["answer"], 170),
                "visual_hint": "Vídeo corto de 6 segundos mostrando el esquema del artículo.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 4,
                "story_type": "VALUE",
                "headline": "Paso concreto",
                "on_screen_text": _smart_trim(pts[1], 165),
                "visual_hint": "Captura del blog o ejemplo real con texto grande encima.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 5,
                "story_type": "CTA_LINK",
                "headline": "Guía completa en la web",
                "on_screen_text": f"Acabo de publicar la guía completa en {digest['site_domain']}. Toca el enlace 👇",
                "visual_hint": "Captura de la portada del artículo + flecha señalando el sticker de Enlace.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "Leer artículo completo",
                "link_url": digest["url"],
            },
        ]
        # Keep Story 1 = POLL, middle = VALUE, last = CTA_LINK for any requested story_count (3..5)
        clamped_count = max(3, min(5, int(story_count or 4)))
        selected = [fallback_stories[0]] + fallback_stories[1 : clamped_count - 1] + [fallback_stories[-1]]
        for idx, item in enumerate(selected, start=1):
            item["story_number"] = idx
        return selected, "deterministic", False

    if step == "twitter":
        mode = "single" if twitter_mode == "single" else "thread"
        t_count = 1 if mode == "single" else max(2, min(3, int(thread_count or 3)))
        url = digest["url"]

        if mode == "single":
            prompt = (
                f"Redacta 1 TWEET SIMPLE potente para X (Twitter) en español basado en este artículo.\n"
                f"{ANTI_SLOP_VOICE_RULES}"
                f"{site_context}"
                f"RESTRICCIÓN CRÍTICA: máximo 275 caracteres en total incluyendo el enlace {url} y 1-2 hashtags. Frases completas.\n"
                f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nURL: {url}\n"
                f"{extra_instr}"
                'Devuelve JSON válido: {"tweets": ["texto del tweet único <= 275 caracteres con enlace"], "hashtags": ["#IA", "#Pymes"]}'
            )
        else:
            prompt = (
                f"Redacta un HILO de EXACTAMENTE {t_count} tweets para X (Twitter) en español basado en este artículo.\n"
                f"{ANTI_SLOP_VOICE_RULES}"
                f"{site_context}"
                f"REGLAS ESTRICTAS:\n"
                f"- Cada tweet debe tener MÁXIMO 275 caracteres y terminar con ideas completas (prohibido cortar palabras).\n"
                f"- Tweet 1/{t_count}: gancho directo + tesis práctica (termina con 🧵 1/{t_count}).\n"
                + (
                    f"- Tweet 2/{t_count}: error común o paso concreto sacado del artículo (2/{t_count}).\n"
                    if t_count == 3
                    else ""
                )
                + f"- Último tweet ({t_count}/{t_count}): cierre accionable + enlace directo {url} + 1-2 hashtags.\n"
                f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nPUNTOS: {' | '.join(digest['key_points'][:3])}\nURL: {url}\n"
                f"{extra_instr}"
                'Devuelve JSON válido: {"tweets": ["tweet 1", "tweet 2"...], "hashtags": ["#IA", "#Pymes"]}'
            )

        parsed, provider = await router._invoke_json(
            "blog_omnichannel_director", prompt, profile, max_tokens=2200
        )
        if parsed and isinstance(parsed.get("tweets"), list):
            raw_tweets = [str(t or "").strip() for t in parsed["tweets"] if str(t or "").strip()][:t_count]
            if raw_tweets:
                clamped = [_clamp_tweet(t, 280) for t in raw_tweets]
                if url and url not in clamped[-1]:
                    avail = max(40, 276 - len(url))
                    clamped[-1] = f"{_smart_trim(clamped[-1], avail)}\n{url}"[:280]
                return {
                    "mode": mode,
                    "thread_count": len(clamped),
                    "tweets": clamped,
                    "article_url": url,
                    "hashtags": _clean_tags(parsed.get("hashtags"), ["#IA", "#Pymes"], limit=3),
                }, provider, provider != "deterministic"

        short_t = digest["short_topic"]
        pts = digest["key_points"]
        if mode == "single":
            avail_text = max(80, 272 - len(url))
            headline_part = _smart_trim(f"{short_t}: {pts[0]}", avail_text)
            fallback_tweets = [_clamp_tweet(f"{headline_part}\n\n🔗 {url}", 280)]
        elif t_count == 2:
            t1 = _clamp_tweet(
                f"{_smart_trim(short_t, 95)}.\n\n"
                f"El atasco casi nunca está en la herramienta, sino en el proceso previo.\n\nLo resumo en 2 tuits 🧵 1/2",
                280,
            )
            avail_t2 = max(60, 272 - len(url))
            body_t2 = _smart_trim(digest["answer"], min(155, avail_t2))
            t2 = _clamp_tweet(f"2/2 {body_t2}\n\nGuía completa aquí 👇\n{url}", 280)
            fallback_tweets = [t1, t2]
        else:
            t1 = _clamp_tweet(
                f"{_smart_trim(short_t, 95)}.\n\n"
                f"Cuando falla la implantación en una pyme, suele ser por el mismo motivo.\n\nTe lo cuento en 3 tuits 🧵 1/3",
                280,
            )
            t2 = _clamp_tweet(
                f"2/3 Tres ajustes que funcionan:\n• {_smart_trim(pts[0], 68)}\n• {_smart_trim(pts[1], 68)}\n• {_smart_trim(pts[2], 68)}",
                280,
            )
            t3 = _clamp_tweet(
                f"3/3 He dejado el paso a paso completo, errores y métricas en {digest['site_domain']} 👇\n{url}\n\n#Pymes #IA",
                280,
            )
            fallback_tweets = [t1, t2, t3]

        return {
            "mode": mode,
            "thread_count": len(fallback_tweets),
            "tweets": fallback_tweets,
            "article_url": url,
            "hashtags": ["#IA", "#Pymes"],
        }, "deterministic", False

    # Step 7: Google My Business (<= 1450 chars & < 1500 words)
    prompt = (
        f"Redacta una publicación de Novedades para Google My Business (Google Business Profile) basada en este artículo.\n"
        f"{ANTI_SLOP_VOICE_RULES}"
        f"{site_context}"
        f"RESTRICCIÓN CRÍTICA: entre 550 y 1.380 caracteres completos (siempre < 1.500 caracteres y < 1.500 palabras para que Google no lo corte), tono cercano de negocio y SEO local.\n"
        f"ARTÍCULO: {digest['title']}\nURL: {digest['url']}\nIDEA CENTRAL: {digest['answer']}\nPUNTOS: {' | '.join(digest['key_points'][:3])}\n"
        f"{extra_instr}"
        'Devuelve JSON válido: {"summary_text": "...", "cta_type": "LEARN_MORE"}'
    )
    parsed, provider = await router._invoke_json(
        "blog_omnichannel_director", prompt, profile, max_tokens=2200
    )
    if parsed and str(parsed.get("summary_text") or "").strip():
        summary = _clamp_gmb_text(str(parsed.get("summary_text")), digest["url"], max_chars=1450)
        return {
            "summary_text": summary,
            "cta_type": str(parsed.get("cta_type") or "LEARN_MORE"),
            "article_url": digest["url"],
            "char_count": len(summary),
            "word_count": len(summary.split()),
        }, provider, provider != "deterministic"

    pts = digest["key_points"]
    fallback_gmb = _clamp_gmb_text(
        f"📌 Nueva guía en {digest['site_domain']}: {digest['short_topic']}\n\n"
        f"{digest['answer']}\n\n"
        f"Qué encontrarás en esta guía:\n"
        f"• {pts[0]}\n"
        f"• {pts[1]}\n"
        f"• {pts[2]}\n\n"
        f"Pensado para pymes y equipos que buscan resultados medibles sin complicar su operativa diaria.",
        digest["url"],
        max_chars=1450,
    )
    return {
        "summary_text": fallback_gmb,
        "cta_type": "LEARN_MORE",
        "article_url": digest["url"],
        "char_count": len(fallback_gmb),
        "word_count": len(fallback_gmb.split()),
    }, "deterministic", False


async def study_campaign_idea_task(
    router: Any,
    *,
    working_title: str,
    context_notes: str = "",
    creator_profile: dict[str, Any] | None = None,
    target_site: str | None = None,
) -> tuple[dict[str, Any], str, bool]:
    """Analyze a raw idea and return a structured omnichannel strategic dossier for Codex / Claude Code."""
    profile = creator_profile or {}
    niche = str(profile.get("niche") or "Digitalización, automatización e IA aplicada a pymes")
    icp = str(profile.get("ideal_customer_profile") or "Dueños y gerentes de pymes")

    rec_site, rec_reason = recommend_target_site(working_title, context_notes)
    is_both = target_site == "both"
    chosen_site = "both" if is_both else (target_site if target_site in SITE_PROFILES else rec_site)
    primary_profile_key = "kigaldev" if is_both else chosen_site
    site_cfg = SITE_PROFILES[primary_profile_key]
    kike_cfg = SITE_PROFILES["kikegallego"]
    kdev_cfg = SITE_PROFILES["kigaldev"]

    if is_both:
        site_reason = (
            "Publicación dual: artículo estratégico en kikegallego.com + guía técnica de implementación "
            "en kigaldev.com con enlaces cruzados sin canibalización SEO."
        )
        site_focus_desc = (
            f"AMBAS WEBS:\n"
            f"- {kike_cfg['domain']}: {kike_cfg['focus']}\n"
            f"- {kdev_cfg['domain']}: {kdev_cfg['focus']}"
        )
    else:
        site_focus_desc = f"{site_cfg['domain']} ({site_cfg['focus']})"
        site_reason = (
            rec_reason
            if chosen_site == rec_site
            else f"Web seleccionada manualmente: {site_cfg['domain']}."
        )

    valid_services = list(site_cfg["service_markers"])
    default_service = str(site_cfg["default_service"])
    slug = slugify_blog(working_title)
    short_topic = _short_topic_phrase(working_title, 54)

    dual_json_hint = (
        ',\n  "dual_angles": {"kikegallego": "enfoque ejecutivo y rentabilidad para kikegallego.com", '
        '"kigaldev": "enfoque técnico, flujos y arquitectura para kigaldev.com"}'
        if is_both
        else ""
    )

    prompt = (
        f"Eres el Director Estratégico de Contenidos y Prompt Engineering de KigalContent.\n"
        f"Analiza esta idea para alimentar 8 prompts especializados (Blog Web, LinkedIn, Reels, Carrusel IG, Email, Stories IG, Google Maps y X).\n"
        f"{ANTI_SLOP_VOICE_RULES}"
        f"WEB DESTINO: {site_focus_desc}\n"
        f"IDEA: {working_title}\n"
        f"CONTEXTO / FUENTES: {context_notes[:3500] or 'Sin notas adicionales.'}\n"
        f"NICHO: {niche} · ICP: {icp}\n"
        f"SERVICIO POR DEFECTO: {default_service} (opciones: {', '.join(valid_services[:5])})\n\n"
        "Devuelve EXCLUSIVAMENTE JSON válido con:\n"
        "{\n"
        '  "thesis": "1-2 frases con la tesis central concreta y sin clichés de IA",\n'
        '  "keyword": "keyword SEO principal exacta (3-6 palabras)",\n'
        '  "aeo_question": "pregunta natural exacta que haría un gerente a ChatGPT o Google",\n'
        '  "audience_pain_points": ["dolor operativo 1", "dolor operativo 2", "dolor operativo 3"],\n'
        '  "key_takeaways": ["clave accionable 1", "clave accionable 2", "clave accionable 3", "clave accionable 4"],\n'
        '  "reel_angles": ["Ángulo 1 (Problema/Gancho)", "Ángulo 2 (Sistema paso a paso)", "Ángulo 3 (Error común o caso con números)"],\n'
        '  "recommended_channels": ["article", "linkedin", "reels", "carousel", "email", "stories", "gmb", "twitter"],\n'
        f'  "servicio_relacionado": "{default_service}"{dual_json_hint}\n'
        "}"
    )

    parsed, provider = await router._invoke_json(
        "blog_omnichannel_director", prompt, profile, max_tokens=2000
    )

    valid_channel_ids = {"article", "linkedin", "reels", "carousel", "email", "stories", "gmb", "twitter"}
    now_iso = datetime.now(timezone.utc).isoformat()

    def _clean_list(raw: Any, fallback: list[str], limit: int) -> list[str]:
        if isinstance(raw, list):
            items = [_humanize_spanish_text(str(x or ""), strip_markdown=True) for x in raw]
            items = [x for x in items if x]
            if items:
                return items[:limit]
        return fallback[:limit]

    fallback_dual_angles = {
        "kikegallego": (
            f"Enfoque directivo para kikegallego.com: criterio de inversión, impacto en margen, gobierno del equipo "
            f"y decisión ejecutiva en torno a {short_topic.lower()}."
        ),
        "kigaldev": (
            f"Enfoque técnico para kigaldev.com: arquitectura operativa, flujo paso a paso, herramientas y métricas "
            f"de ejecución práctica sobre {short_topic.lower()}."
        ),
    }

    target_domain_label = "kikegallego.com + kigaldev.com" if is_both else site_cfg["domain"]
    fallback_pains = [
        f"Procesos manuales en torno a {short_topic.lower()} que consumen horas del equipo cada semana.",
        "Falta de criterio claro para distinguir entre probar herramientas sueltas y montar un flujo medible.",
        "Incertidumbre sobre retorno, plazos de implantación y qué paso dar primero sin frenar la operativa.",
    ]
    fallback_takeaways = [
        f"Audita dónde se pierde tiempo o margen hoy antes de tocar nada sobre {short_topic.lower()}.",
        "Empieza por un único proceso con responsable claro y métrica antes/después en 2 semanas.",
        "Documenta entradas, excepciones y salida para que no dependa de una sola persona.",
        f"Conecta la pieza editorial con un siguiente paso claro hacia {target_domain_label}.",
    ]
    fallback_reels = [
        f"Problema y gancho directo: el cuello de botella oculto de {short_topic.lower()}",
        f"Sistema en 3 pasos para ordenar {short_topic.lower()} sin complicar al equipo",
        "El error más caro que vemos en pymes al abordar este cambio (con números reales)",
    ]

    dual_angles: dict[str, str] | None = fallback_dual_angles if is_both else None

    if parsed and isinstance(parsed, dict) and str(parsed.get("thesis") or "").strip():
        thesis = _humanize_spanish_text(str(parsed.get("thesis") or ""), strip_markdown=True)
        keyword = _smart_trim(
            _humanize_spanish_text(str(parsed.get("keyword") or short_topic), strip_markdown=True),
            60,
        )
        aeo_question = _humanize_spanish_text(
            str(parsed.get("aeo_question") or f"¿Cómo aplicar {short_topic.lower()} de forma rentable en una pyme?"),
            strip_markdown=True,
        )
        pains = _clean_list(parsed.get("audience_pain_points"), fallback_pains, 3)
        takeaways = _clean_list(parsed.get("key_takeaways"), fallback_takeaways, 4)
        reels = _clean_list(parsed.get("reel_angles"), fallback_reels, 3)
        rec_channels_raw = parsed.get("recommended_channels")
        rec_channels = (
            [str(c).strip() for c in rec_channels_raw if str(c).strip() in valid_channel_ids]
            if isinstance(rec_channels_raw, list)
            else []
        )
        if not rec_channels:
            rec_channels = ["article", "linkedin", "reels", "carousel", "email", "stories", "gmb", "twitter"]
        srv = str(parsed.get("servicio_relacionado") or default_service).strip()
        if not srv.startswith("/"):
            srv = default_service
        if is_both and isinstance(parsed.get("dual_angles"), dict):
            raw_da = parsed["dual_angles"]
            dual_angles = {
                "kikegallego": _humanize_spanish_text(
                    str(raw_da.get("kikegallego") or fallback_dual_angles["kikegallego"]),
                    strip_markdown=True,
                ),
                "kigaldev": _humanize_spanish_text(
                    str(raw_da.get("kigaldev") or fallback_dual_angles["kigaldev"]),
                    strip_markdown=True,
                ),
            }
        used_ai = provider != "deterministic"
        engine_used = provider
    else:
        if is_both:
            thesis = (
                f"{short_topic} necesita doble lectura para {_smart_trim(icp.lower(), 55)}: "
                f"criterio directivo y retorno (kikegallego.com) más sistema técnico medible (kigaldev.com)."
            )
        elif chosen_site == "kikegallego":
            thesis = (
                f"{short_topic} impacta directamente en margen, competitividad y decisiones de dirección "
                f"en {_smart_trim(icp.lower(), 55)} cuando se aborda con criterio de negocio en kikegallego.com."
            )
        else:
            thesis = (
                f"{short_topic} solo aporta retorno real en {_smart_trim(icp.lower(), 55)} "
                f"cuando se aterriza en un flujo técnico automatizado y medible en kigaldev.com."
            )
        keyword = _smart_trim(short_topic.lower(), 55)
        aeo_question = f"¿Cómo implantar {short_topic.lower()} en una pyme sin frenar la operativa diaria?"
        pains = fallback_pains
        takeaways = fallback_takeaways
        reels = fallback_reels
        rec_channels = ["article", "linkedin", "reels", "carousel", "email", "stories", "gmb", "twitter"]
        srv = default_service
        used_ai = False
        engine_used = "deterministic"

    study: dict[str, Any] = {
        "target_site": chosen_site,
        "target_site_reason": site_reason,
        "slug": slug,
        "thesis": thesis,
        "keyword": keyword,
        "aeo_question": aeo_question,
        "audience_pain_points": pains,
        "key_takeaways": takeaways,
        "reel_angles": reels,
        "recommended_channels": rec_channels,
        "servicio_relacionado": srv,
        "cta_label": site_cfg["cta_label"],
        "cta_url": f"https://{site_cfg['domain']}{srv}",
        "studied_at": now_iso,
        "engine": engine_used,
    }
    if is_both and dual_angles:
        study["dual_angles"] = dual_angles
        study["secondary_service"] = str(kike_cfg["default_service"])
    return study, engine_used, used_ai
