"""Omnichannel 8-Step Blog-First AI Campaign Kit Generator (Gemini -> Ollama -> Deterministic fallback)."""

from __future__ import annotations

from datetime import date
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

    checks = {
        "seo_title_ok": 10 <= len(seo_title) <= 65,
        "description_ok": 40 <= len(desc) <= 165,
        "answer_first_ok": 25 <= answer_words <= 75,
        "keyword_ok": bool(keyword) and (kw_in_title or keyword.lower() in body_lower),
        "min_words_ok": body_words >= 500,
        "structure_ok": h2_count >= 3 and body_words >= 500,
        "cta_ok": has_service_cta,
        "faq_ok": len(faqs) >= 2 and has_faq_in_body,
    }
    passed = sum(1 for v in checks.values() if v)
    score = round((passed / len(checks)) * 100)
    return {
        "score": score,
        "word_count": body_words,
        "answer_words": answer_words,
        "h2_count": h2_count,
        "faq_count": len(faqs),
        "checks": checks,
    }


def _default_faqs_for_article(working_title: str, site_key: str) -> list[dict[str, str]]:
    topic_short = working_title[:65].rstrip(".: ")
    if site_key == "kikegallego":
        return [
            {
                "question": f"¿Por qué existe tanta diferencia al abordar {topic_short.lower()} según el tamaño de empresa?",
                "answer": "Las grandes compañías suelen contar con presupuesto e infraestructura previa, mientras que una pyme necesita elegir 1 o 2 procesos de retorno rápido antes de invertir en proyectos complejos.",
            },
            {
                "question": "¿Cuál es el primer paso recomendado antes de contratar herramientas o proveedores?",
                "answer": "Definir qué decisión o cuello de botella operativo quieres resolver y fijar métricas simples (horas ahorradas, errores evitados o margen) en un Análisis Ejecutivo inicial.",
            },
            {
                "question": "¿Cuánto tiempo tarda una pyme en ver resultados medibles?",
                "answer": "Cuando se prioriza bien el alcance desde dirección, los primeros flujos validados suelen estar en producción entre 2 y 4 semanas sin frenar la actividad diaria.",
            },
        ]
    return [
        {
            "question": f"¿Cuánto tarda en implantarse un sistema práctico para {topic_short.lower()}?",
            "answer": "Un flujo bien acotado de automatización e IA queda diseñado, probado y funcionando en producción entre 7 y 15 días laborables.",
        },
        {
            "question": "¿Hace falta cambiar todo el software actual de la empresa?",
            "answer": "No. Se conecta por API o webhooks sobre las herramientas que tu equipo ya utiliza cada día (CRM, correo, hojas de cálculo o ERP).",
        },
        {
            "question": "¿Cómo se evitan errores automáticos o alucinaciones de la IA?",
            "answer": "Separando las reglas deterministas de la capa de redacción y manteniendo revisión humana en los envíos críticos con clientes.",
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
    """Guarantee >= 550 words, embedded service CTA link, and embedded FAQs inside body_markdown."""
    profile = SITE_PROFILES.get(site_key, SITE_PROFILES["kigaldev"])
    body = str(art.get("body_markdown") or "").strip()
    faqs = [
        {"question": str(f.get("question") or "").strip(), "answer": str(f.get("answer") or "").strip()}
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

    # Expand body if below 500 words (covers short LLM responses + deterministic fallback cleanly)
    if len(body.split()) < 480:
        notes_line = (
            f"Partiendo del contexto real (**{context_notes.strip()[:260]}**), "
            if context_notes.strip()
            else ""
        )
        expansion_sections = [
            (
                f"## Qué está pasando realmente alrededor de {working_title[:75]}\n\n"
                f"{notes_line}"
                f"cuando analizamos proyectos reales en {icp.lower()}, el freno principal rara vez es la falta de herramientas en el mercado. "
                f"El problema aparece cuando una organización intenta copiar soluciones genéricas sin haber ordenado antes sus prioridades de negocio, los responsables de cada proceso y los datos mínimos de control.\n\n"
                f"Mientras las grandes estructuras pueden permitirse equipos dedicados a probar tecnología meses enteros, una pyme necesita convertir cada euro invertido en tiempo recuperado, menos errores operativos y mayor velocidad comercial desde el primer mes."
            ),
            (
                f"## Los 3 errores que más presupuesto queman al empezar\n\n"
                f"- **Empezar por la herramienta y no por el cuello de botella:** contratar licencias o chatbots aislados antes de saber qué tarea consume horas de equipo cada semana.\n"
                f"- **Dejar el proceso sin responsable ni revisión:** automatizar pasos críticos sin un criterio humano claro termina generando desconfianza interna y abandono.\n"
                f"- **No medir el punto de partida:** si no anotas cuántas horas o clientes se pierden hoy en seguimiento manual, nunca sabrás el retorno real a los 30 días."
            ),
            (
                f"## Hoja de ruta práctica en 4 fases para implantarlo con criterio\n\n"
                f"1. **Diagnóstico con impacto en margen (Días 1–3):** identifica los dos flujos con mayor volumen repetitivo y menor riesgo técnico.\n"
                f"2. **Diseño simple de entrada y estado (Días 4–7):** centraliza la información en una única fuente de verdad evitando duplicidades entre correo, chats y hojas de cálculo.\n"
                f"3. **Piloto controlado con equipo real (Días 8–12):** automatiza borradores, resúmenes y avisos internos manteniendo aprobación humana donde hay relación directa con el cliente.\n"
                f"4. **Medición y escalado (Día 30):** evalúa horas semanales ahorradas, tiempos de respuesta y errores evitados antes de abrir el siguiente frente."
            ),
            (
                f"## Qué indicadores revisar al terminar el primer mes\n\n"
                f"Para saber si la iniciativa aporta valor real en tu operativa, vigila tres métricas concretas: porcentaje de tareas manuales reducidas, tiempo medio desde que entra una oportunidad hasta la primera respuesta y adopción real del sistema por parte del equipo sin volver a procesos paralelos."
            ),
        ]
        body = f"{body}\n\n" + "\n\n".join(expansion_sections) if body else "\n\n".join(expansion_sections)

    # Ensure Service CTA is embedded inside body_markdown before FAQs
    body_lower = body.lower()
    has_cta_link = any(marker in body_lower for marker in profile["service_markers"])
    if not has_cta_link:
        cta_block = (
            f"\n\n---\n\n"
            f"## {cta_title}\n\n"
            f"Si quieres aplicar esto en tu empresa con una hoja de ruta realista y sin pruebas a ciegas, "
            f"podemos revisar tu caso concreto y definir el primer paso medible.\n\n"
            f"**[{cta_label}]({cta_url})** · También puedes **[escribirnos directamente](/contacto)**."
        )
        faq_match = re.search(r"\n+##\s+Preguntas frecuentes\b", body, flags=re.IGNORECASE)
        if faq_match:
            idx = faq_match.start()
            body = body[:idx].rstrip() + cta_block + "\n\n" + body[idx:].lstrip()
        else:
            body = body.rstrip() + cta_block

    # Ensure FAQs section is embedded directly inside body_markdown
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
                f"<li style='margin:6px 0;color:#1e293b;'>{html.escape(line[2:].strip())}</li>"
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
    """Enforce Google Business Profile 1500-char limit while keeping CTA and link intact."""
    clean = re.sub(r"\s+\n", "\n", (text or "").strip())
    suffix = f"\n\nLee la guía completa aquí: {article_url}" if article_url and article_url not in clean else ""
    budget = max_chars - len(suffix)
    if len(clean) > budget and budget > 120:
        trimmed = clean[: budget - 1].rsplit(" ", 1)[0].rstrip(".,;:") + "…"
        clean = trimmed
    result = f"{clean}{suffix}".strip()
    return result[:1500]


def _article_context_digest(
    working_title: str,
    context_notes: str,
    article_payload: dict[str, Any] | None,
    article_url: str,
) -> dict[str, str]:
    art = article_payload or {}
    title = str(art.get("title") or working_title or "Artículo estratégico").strip()
    answer = str(art.get("answer_first") or art.get("description") or context_notes or title).strip()
    body = str(art.get("body_markdown") or context_notes or "").strip()
    keyword = str(art.get("keyword") or title[:45]).strip()
    h2s = re.findall(r"^##\s+(.+)$", body, flags=re.MULTILINE)
    effective_url = (article_url or f"https://kigaldev.com/recursos/{slugify_blog(title)}").strip()
    return {
        "title": title,
        "answer": answer[:420],
        "body_excerpt": body[:2400],
        "keyword": keyword,
        "h2_list": " | ".join(h2s[:5]) if h2s else title,
        "url": effective_url,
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
    digest = _article_context_digest(working_title, context_notes, article_payload, article_url)
    extra_instr = f"\nINSTRUCCIONES DEL USUARIO: {instructions.strip()}\n" if instructions.strip() else ""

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
            f"IDEA BASE: {working_title}\n"
            f"CONTEXTO / NOTAS: {context_notes or 'Sin notas adicionales.'}\n"
            f"NICHO: {niche} · ICP: {icp}\n"
            f"REQUISITOS OBLIGATORIOS:\n"
            f"1. Extensión mínima real de 700 a 1.000 palabras en `body_markdown` (prohibido resumir o dejar menos de 600 palabras).\n"
            f"2. Estructura clara con mínimo 3-4 encabezados `##` (H2), viñetas accionables y pasos reales sin clichés de IA.\n"
            f"3. Incluye dentro de `body_markdown` un bloque final de CTA enlazando al servicio principal: [{site_cfg['cta_label']}]({site_cfg['cta_url']}).\n"
            f"4. Incluye al final de `body_markdown` la sección `## Preguntas frecuentes` con las mismas 3 preguntas (`### Pregunta` + respuesta) que devuelvas en `faq_items`.\n"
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
            "blog_omnichannel_director", prompt, profile, max_tokens=3600
        )
        if parsed and str(parsed.get("body_markdown") or "").strip():
            title = str(parsed.get("title") or working_title).strip()
            slug = slugify_blog(str(parsed.get("slug") or title))
            art = {
                "title": title,
                "seo_title": str(parsed.get("seo_title") or title)[:60],
                "slug": slug,
                "description": str(parsed.get("description") or digest["answer"])[:155],
                "answer_first": str(parsed.get("answer_first") or "").strip(),
                "keyword": str(parsed.get("keyword") or title[:45]).strip(),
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
        art = {
            "title": working_title,
            "seo_title": working_title[:58],
            "slug": slug,
            "description": f"Guía práctica sobre {working_title[:95]}: brecha real, errores frecuentes y cómo implantarlo paso a paso en tu empresa.",
            "answer_first": (
                f"{working_title} refleja una brecha operativa real entre quienes ya sistematizan decisiones y procesos "
                f"con inteligencia artificial y quienes siguen trabajando a mano. En {site_cfg['brand_name']} ayudamos a {icp[:70]} "
                f"a dar el salto con retorno medible desde el primer mes."
            ),
            "keyword": working_title.lower()[:48],
            "date": date.today().isoformat(),
            "servicio_relacionado": site_cfg["default_service"],
            "caso_relacionado": site_cfg["default_case"],
            "body_markdown": (
                f"El debate alrededor de **{working_title}** ya no va de moda tecnológica, sino de velocidad operativa y margen empresarial.\n\n"
                f"Cuando una empresa supera sus primeros clientes o proyectos, cada tarea que depende de memoria manual o hilos dispersos empieza a frenar el crecimiento y a encarecer la entrega."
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
            f"Adapta este artículo del blog a un post de LinkedIn de alta lectura para {icp}, incluyendo el enlace al artículo.\n"
            f"ARTÍCULO: {digest['title']}\nURL DEL ARTÍCULO: {digest['url']}\n"
            f"IDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\nEXTRACTO: {digest['body_excerpt'][:1400]}\n"
            f"{extra_instr}"
            'Devuelve JSON: {"hook": "<=135 chars gancho visible antes de ver mas", '
            '"post_body": "cuerpo limpio en viñetas cortas con CTA hacia la web", '
            '"first_comment": "comentario complementario con enlace al artículo", '
            '"include_link_in_body": true, "hashtags": ["#Automatizacion", "#Pymes"]}'
        )
        parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
        if parsed and str(parsed.get("post_body") or "").strip():
            hook = str(parsed.get("hook") or digest["title"])[:135]
            body = str(parsed.get("post_body") or "").strip()
            include_link = bool(parsed.get("include_link_in_body", True))
            if include_link and digest["url"] not in body:
                body = f"{body}\n\n🔗 Lee el artículo completo aquí: {digest['url']}"
            first_c = str(parsed.get("first_comment") or f"📌 Guía completa y checklist paso a paso: {digest['url']}").strip()
            tags = _clean_tags(parsed.get("hashtags"), ["#Pymes", "#Automatizacion", "#EstrategiaDigital"], limit=5)
            return {
                "hook": hook,
                "post_body": body,
                "first_comment": first_c,
                "include_link_in_body": include_link,
                "article_url": digest["url"],
                "hashtags": tags,
            }, provider, provider != "deterministic"

        body = (
            f"La mayoría de empresas pierde horas cada semana por no resolver {digest['title'].lower()}.\n\n"
            f"Lo que vemos al ordenarlo en operaciones reales:\n"
            f"• El problema no es trabajar más horas, sino depender de memoria manual.\n"
            f"• 3 ajustes simples eliminan el 80% de los cuellos de botella.\n"
            f"• Con un sistema claro, el equipo decide y la infraestructura ejecuta.\n\n"
            f"He resumido la arquitectura completa en el blog (sin humo técnico).\n\n"
            f"🔗 Léelo completo aquí: {digest['url']}"
        )
        return {
            "hook": f"{digest['title'][:115]}: el sistema que evita horas perdidas",
            "post_body": body,
            "first_comment": f"📌 Enlace directo al artículo completo: {digest['url']}",
            "include_link_in_body": True,
            "article_url": digest["url"],
            "hashtags": ["#Pymes", "#Automatizacion", "#Productividad"],
        }, "deterministic", False

    if step == "reels":
        prompt = (
            f"A partir de este artículo del blog, crea exactamente {reel_count} guiones distintos para Reels (Instagram Reels, TikTok y YouTube Shorts).\n"
            f"Ángulos obligatorios: Reel 1 Problema/Contraintuitivo, Reel 2 Paso a Paso práctico, Reel 3 Error común o caso con números.\n"
            f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\nEXTRACTO: {digest['body_excerpt'][:1500]}\n"
            f"{extra_instr}"
            'Devuelve JSON: {"reels": [{"reel_id": "reel-1", "angle_title": "...", "hook_0_3s": "...", "duration_target_sec": 45, '
            '"blocks": [{"block_id": "b1", "section_label": "Gancho (0-3s)", "timecode": "00:00 - 00:04", "audio_voiceover": "...", "on_screen_text": "TEXTO CORTO", "visual_direction": "..."}], '
            '"instagram_caption": "...", "tiktok_caption": "...", "youtube_shorts_title": "<=60c", "youtube_shorts_description": "..."}]}'
        )
        parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
        if parsed and isinstance(parsed.get("reels"), list) and len(parsed["reels"]) >= 2:
            reels: list[dict[str, Any]] = []
            for idx, r in enumerate(parsed["reels"][:reel_count], start=1):
                if not isinstance(r, dict):
                    continue
                blocks = r.get("blocks") if isinstance(r.get("blocks"), list) else []
                reels.append(
                    {
                        "reel_id": str(r.get("reel_id") or f"reel-{idx}"),
                        "angle_title": str(r.get("angle_title") or f"Reel {idx}"),
                        "hook_0_3s": str(r.get("hook_0_3s") or digest["title"]),
                        "duration_target_sec": int(r.get("duration_target_sec") or 45),
                        "blocks": blocks,
                        "instagram_caption": str(r.get("instagram_caption") or digest["answer"]),
                        "tiktok_caption": str(r.get("tiktok_caption") or digest["title"]),
                        "youtube_shorts_title": str(r.get("youtube_shorts_title") or digest["title"])[:60],
                        "youtube_shorts_description": str(r.get("youtube_shorts_description") or f"{digest['answer']}\n\nArtículo completo: {digest['url']}"),
                        "raw_media_url": "",
                        "master_media_url": "",
                        "qc_status": "PENDING",
                    }
                )
            if reels:
                return reels, provider, provider != "deterministic"

        angles = [
            ("Reel 1 · El error que frena tu margen", f"Si sigues haciendo {digest['title'].lower()[:55]} a mano, estás quemando horas cada semana.", 40),
            ("Reel 2 · Sistema en 3 pasos", f"Así estructuramos {digest['title'].lower()[:55]} en 3 pasos claros para que funcione solo.", 50),
            ("Reel 3 · Caso práctico y números", f"Antes tardaban horas en {digest['title'].lower()[:55]}; con este cambio bajó a minutos.", 45),
        ][:reel_count]
        fallback_reels = []
        for idx, (angle_title, hook, dur) in enumerate(angles, start=1):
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
                            "section_label": "Desarrollo práctico",
                            "timecode": "00:04 - 00:28",
                            "audio_voiceover": f"{digest['answer']} Primero define la entrada única, automatiza el seguimiento y mide resultados cada semana.",
                            "on_screen_text": "3 PASOS CLAROS",
                            "visual_direction": "Plano medio + B-roll mostrando esquema o pantalla real.",
                        },
                        {
                            "block_id": f"r{idx}-3",
                            "section_label": "Cierre y CTA",
                            "timecode": "00:28 - 00:42",
                            "audio_voiceover": "Tienes la guía paso a paso completa en nuestro blog. Guárdalo para aplicarlo esta semana.",
                            "on_screen_text": "GUÍA EN LA WEB",
                            "visual_direction": "Zoom sutil + flecha indicando enlace/comentario.",
                        },
                    ],
                    "instagram_caption": f"{hook}\n\nTienes el desarrollo completo en nuestro último artículo del blog.\n\n#Pymes #Automatizacion #Sistemas",
                    "tiktok_caption": f"{hook} #aprendeentiktok #pymes #automatizacion",
                    "youtube_shorts_title": f"{angle_title[:58]}",
                    "youtube_shorts_description": f"{hook}\n\nArtículo completo: {digest['url']}",
                    "raw_media_url": "",
                    "master_media_url": "",
                    "qc_status": "PENDING",
                }
            )
        return fallback_reels, "deterministic", False

    if step == "carousel":
        prompt = (
            f"Extrae las ideas más potentes de este artículo y crea un carrusel de {slide_count} slides para el Feed de Instagram.\n"
            f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nSECCIONES: {digest['h2_list']}\nEXTRACTO: {digest['body_excerpt'][:1600]}\n"
            f"{extra_instr}"
            'Devuelve JSON: {"slides": [{"slide_number": 1, "role": "COVER|VALUE|CTA", "headline": "<=8 palabras", "body": "<=28 palabras"}], '
            '"caption": "caption completo para Instagram Feed", "hashtags": ["#Pymes", "#Automatizacion"]}'
        )
        parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
        if parsed and isinstance(parsed.get("slides"), list) and len(parsed["slides"]) >= 4:
            slides = []
            for i, s in enumerate(parsed["slides"][:10], start=1):
                if not isinstance(s, dict):
                    continue
                slides.append(
                    {
                        "slide_number": i,
                        "role": str(s.get("role") or ("COVER" if i == 1 else "VALUE")),
                        "headline": str(s.get("headline") or digest["title"][:45]),
                        "body": str(s.get("body") or ""),
                    }
                )
            if slides:
                return {
                    "slides": slides,
                    "caption": str(parsed.get("caption") or f"Resumen visual de nuestro artículo: {digest['title']}"),
                    "hashtags": _clean_tags(parsed.get("hashtags"), ["#Pymes", "#Automatizacion", "#Productividad", "#Negocios"], limit=6),
                    "article_url": digest["url"],
                }, provider, provider != "deterministic"

        h2_items = [x.strip() for x in digest["h2_list"].split("|") if x.strip()]
        slides = [
            {"slide_number": 1, "role": "COVER", "headline": digest["title"][:58], "body": "Desliza para ver las claves prácticas que puedes aplicar hoy →"},
            {"slide_number": 2, "role": "VALUE", "headline": "1. El cuello de botella oculto", "body": "Cuando el proceso depende de memoria manual, cada cliente nuevo multiplica errores y demoras."},
            {"slide_number": 3, "role": "VALUE", "headline": h2_items[0][:42] if h2_items else "2. Regla de entrada única", "body": "Centraliza solicitudes y datos en un único punto para eliminar correos perdidos."},
            {"slide_number": 4, "role": "VALUE", "headline": h2_items[1][:42] if len(h2_items) > 1 else "3. Automatiza lo repetitivo", "body": "Bienvenida, envíos internos y avisos se ejecutan solos en segundos tras cada alta."},
            {"slide_number": 5, "role": "VALUE", "headline": "4. Criterio humano donde importa", "body": "Usa la tecnología para preparar el terreno y reserva al equipo para la estrategia y el trato cercano."},
            {"slide_number": 6, "role": "VALUE", "headline": "5. Mide en 30 días", "body": "Revisa horas liberadas, tiempos de respuesta y fallos evitados para ajustar lo que escala."},
            {"slide_number": 7, "role": "CTA", "headline": "¿Quieres la guía completa?", "body": f"Guarda este carrusel y lee el desglose completo en el blog: {digest['url']}"},
        ][:slide_count]
        return {
            "slides": slides,
            "caption": f"{digest['title']}\n\nDesliza el carrusel para ver los puntos clave del nuevo artículo del blog.\n\nGuárdalo para aplicarlo en tu empresa. 📌",
            "hashtags": ["#Pymes", "#Automatizacion", "#Productividad", "#NegociosDigitales"],
            "article_url": digest["url"],
        }, "deterministic", False

    if step == "email":
        prompt = (
            f"Genera un email resumen claro y cercano para enviar a nuestra base de datos (Brevo), invitando a leer el artículo completo en la web.\n"
            f"ARTÍCULO: {digest['title']}\nURL DEL ARTÍCULO: {digest['url']}\n"
            f"IDEA CENTRAL: {digest['answer']}\nEXTRACTO: {digest['body_excerpt'][:1400]}\n"
            f"{extra_instr}"
            'Devuelve JSON: {"subject_options": ["Asunto 1", "Asunto 2", "Asunto 3"], '
            '"preview_text": "<=90 chars", "body_markdown": "cuerpo 150-240 palabras sin el botón CTA", '
            '"cta_label": "Leer el artículo completo →"}'
        )
        parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
        if parsed and str(parsed.get("body_markdown") or "").strip():
            subjects = [str(s).strip() for s in (parsed.get("subject_options") or []) if str(s).strip()][:3]
            if not subjects:
                subjects = [f"Nuevo artículo: {digest['title'][:45]}"]
            preview = str(parsed.get("preview_text") or digest["answer"])[:95]
            body_md = str(parsed.get("body_markdown") or "").strip()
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

        subjects = [
            f"Cómo resolver {digest['title'][:42]}",
            f"Nueva guía: {digest['title'][:45]}",
            "Lo que frena tu operativa (y cómo ordenarlo)",
        ]
        preview = f"Resumen práctico + guía paso a paso en el blog sobre {digest['title'][:55]}."
        body_md = (
            f"Hola,\n\nAcabo de publicar un nuevo artículo en el blog sobre **{digest['title']}**.\n\n"
            f"{digest['answer']}\n\n"
            f"Dentro de la guía repasamos:\n"
            f"- Qué está fallando hoy en la mayoría de equipos sin que se note.\n"
            f"- La estructura paso a paso para implementarlo sin frenar el día a día.\n"
            f"- Cómo medir resultados reales en las primeras semanas.\n\n"
            f"Si quieres leer el artículo completo con todos los detalles, entra aquí:"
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
            "REGLA OBLIGATORIA:\n"
            "- La Story 1 DEBE ser una encuesta (story_type='POLL') con pregunta corta y 2-3 opciones para generar interacción.\n"
            "- Las Stories intermedias (story_type='VALUE') dan contexto visual rápido.\n"
            f"- La última Story (número {story_count}) DEBE tener story_type='CTA_LINK' con link_url='{digest['url']}'.\n"
            f"ARTÍCULO: {digest['title']}\nURL: {digest['url']}\nIDEA CENTRAL: {digest['answer']}\n"
            f"{extra_instr}"
            'Devuelve JSON: {"stories": [{"story_number": 1, "story_type": "POLL|VALUE|CTA_LINK", "headline": "...", '
            '"on_screen_text": "...", "visual_hint": "...", "poll_question": "...", "poll_options": ["...", "..."], '
            '"link_sticker_label": "Leer guía completa", "link_url": "..."}]}'
        )
        parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
        if parsed and isinstance(parsed.get("stories"), list) and len(parsed["stories"]) >= 3:
            stories: list[dict[str, Any]] = []
            raw_list = parsed["stories"][:story_count]
            for idx, st in enumerate(raw_list, start=1):
                if not isinstance(st, dict):
                    continue
                is_first = idx == 1
                is_last = idx == len(raw_list)
                s_type = "POLL" if is_first else ("CTA_LINK" if is_last else "VALUE")
                stories.append(
                    {
                        "story_number": idx,
                        "story_type": s_type,
                        "headline": str(st.get("headline") or f"Historia {idx}"),
                        "on_screen_text": str(st.get("on_screen_text") or digest["title"]),
                        "visual_hint": str(st.get("visual_hint") or "Foto vertical de tu espacio de trabajo o captura clara"),
                        "poll_question": str(st.get("poll_question") or f"¿Ya tienes resuelto {digest['title'][:45]}?") if is_first else "",
                        "poll_options": [str(o) for o in (st.get("poll_options") or ["Todavía manual", "Ya automatizado"])[:4]] if is_first else [],
                        "link_sticker_label": str(st.get("link_sticker_label") or "Leer artículo completo") if is_last else "",
                        "link_url": digest["url"] if is_last else "",
                    }
                )
            if stories:
                return stories, provider, provider != "deterministic"

        fallback_stories = [
            {
                "story_number": 1,
                "story_type": "POLL",
                "headline": "Encuesta rápida",
                "on_screen_text": f"¿Cómo lleváis hoy el tema de {digest['title'][:55]}?",
                "visual_hint": "Selfie corto o escritorio con fondo limpio y sticker de Encuesta centrado.",
                "poll_question": f"¿Cómo gestionáis hoy {digest['title'][:45]}?",
                "poll_options": ["Todo manual todavía 😅", "A medias", "Ya automatizado ⚡"],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 2,
                "story_type": "VALUE",
                "headline": "Lo que nadie mide",
                "on_screen_text": "El problema casi nunca es falta de tiempo: es repetir a mano pasos que ya deberían ir solos.",
                "visual_hint": "Foto de pizarra, libreta o pantalla señalando el cuello de botella.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 3,
                "story_type": "VALUE",
                "headline": "La solución práctica",
                "on_screen_text": digest["answer"][:160],
                "visual_hint": "Vídeo corto de 6 segundos mostrando el resultado o esquema del artículo.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "",
                "link_url": "",
            },
            {
                "story_number": 4,
                "story_type": "CTA_LINK",
                "headline": "Guía completa en la web",
                "on_screen_text": "Acabo de subir el artículo paso a paso al blog. Toca el enlace para leerlo 👇",
                "visual_hint": "Captura de la portada del artículo + flecha señalando el sticker de Enlace.",
                "poll_question": "",
                "poll_options": [],
                "link_sticker_label": "Leer artículo completo",
                "link_url": digest["url"],
            },
        ][:story_count]
        fallback_stories[-1]["story_type"] = "CTA_LINK"
        fallback_stories[-1]["link_url"] = digest["url"]
        fallback_stories[-1]["link_sticker_label"] = "Leer artículo completo"
        return fallback_stories, "deterministic", False

    if step == "twitter":
        mode = "single" if twitter_mode == "single" else "thread"
        t_count = 1 if mode == "single" else max(2, min(3, int(thread_count or 3)))
        url = digest["url"]

        def _clamp_tweet(txt: str, max_len: int = 280) -> str:
            clean = re.sub(r"\s+\n", "\n", (txt or "").strip())
            if len(clean) <= max_len:
                return clean
            return clean[: max_len - 1].rstrip() + "…"

        if mode == "single":
            prompt = (
                f"Redacta 1 TWEET SIMPLE potente para X (Twitter) en español basado en este artículo.\n"
                f"RESTRICCIÓN CRÍTICA: máximo 275 caracteres en total incluyendo el enlace {url} y 1-2 hashtags.\n"
                f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nURL: {url}\n"
                f"{extra_instr}"
                'Devuelve JSON: {"tweets": ["texto del tweet único <= 275 caracteres con enlace"], "hashtags": ["#IA", "#Pymes"]}'
            )
        else:
            prompt = (
                f"Redacta un HILO de EXACTAMENTE {t_count} tweets para X (Twitter) en español basado en este artículo.\n"
                f"REGLAS ESTRICTAS:\n"
                f"- Cada tweet debe tener MÁXIMO 275 caracteres.\n"
                f"- Tweet 1/{t_count}: gancho fuerte + promesa (termina con 🧵 1/{t_count}).\n"
                + (
                    f"- Tweet 2/{t_count}: idea práctica o error clave con datos concretos (2/{t_count}).\n"
                    if t_count == 3
                    else ""
                )
                + f"- Último tweet ({t_count}/{t_count}): cierre accionable + enlace directo al artículo {url} + 1-2 hashtags.\n"
                f"ARTÍCULO: {digest['title']}\nIDEA CENTRAL: {digest['answer']}\nURL: {url}\n"
                f"{extra_instr}"
                'Devuelve JSON: {"tweets": ["tweet 1", "tweet 2"...], "hashtags": ["#IA", "#Automatizacion"]}'
            )

        parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
        if parsed and isinstance(parsed.get("tweets"), list):
            raw_tweets = [str(t or "").strip() for t in parsed["tweets"] if str(t or "").strip()][:t_count]
            if raw_tweets:
                clamped = [_clamp_tweet(t, 280) for t in raw_tweets]
                if url and url not in clamped[-1]:
                    avail = max(40, 276 - len(url))
                    clamped[-1] = f"{clamped[-1][:avail].rstrip()}\n{url}"[:280]
                return {
                    "mode": mode,
                    "thread_count": len(clamped),
                    "tweets": clamped,
                    "article_url": url,
                    "hashtags": _clean_tags(parsed.get("hashtags"), ["#IA", "#Pymes"], limit=3),
                }, provider, provider != "deterministic"

        # Deterministic Spanish fallback
        if mode == "single":
            base_body = f"💡 {digest['title'][:110]}\n\n{digest['answer'][:95].rstrip()}…\n\n🔗 {url}"
            fallback_tweets = [_clamp_tweet(base_body, 280)]
        elif t_count == 2:
            t1 = _clamp_tweet(
                f"La mayoría de pymes pierde horas cada semana por cómo gestiona {digest['title'][:110]}.\n\n"
                f"Esto es lo que realmente funciona (en 2 tuits) 🧵 1/2",
                280,
            )
            t2 = _clamp_tweet(
                f"2/2 {digest['answer'][:155].rstrip()}.\n\nGuía completa paso a paso aquí 👇\n{url}",
                280,
            )
            fallback_tweets = [t1, t2]
        else:
            t1 = _clamp_tweet(
                f"El mayor freno en {digest['title'][:110]} casi nunca es la tecnología: es repetir procesos manuales sin sistema.\n\n"
                f"Te lo resumo en 3 tuits 🧵 1/3",
                280,
            )
            t2 = _clamp_tweet(
                f"2/3 Qué cambiar esta semana:\n• Mide dónde se van las horas\n• Unifica entrada y seguimiento\n• Usa IA para borradores con revisión humana antes de publicar.",
                280,
            )
            t3 = _clamp_tweet(
                f"3/3 He dejado el paso a paso completo, ejemplos y checklist listos en la web 👇\n{url}\n\n#IA #Pymes",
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
        f"RESTRICCIÓN CRÍTICA: máximo 1.400 caracteres en total (siempre menos de 1.500 palabras y menos de 1.500 caracteres para que Google no lo recorte), tono cercano de negocio y SEO local.\n"
        f"ARTÍCULO: {digest['title']}\nURL: {digest['url']}\nIDEA CENTRAL: {digest['answer']}\n"
        f"{extra_instr}"
        'Devuelve JSON: {"summary_text": "...", "cta_type": "LEARN_MORE"}'
    )
    parsed, provider = await router._invoke_json("blog_omnichannel_director", prompt, profile)
    if parsed and str(parsed.get("summary_text") or "").strip():
        summary = _clamp_gmb_text(str(parsed.get("summary_text")), digest["url"], max_chars=1450)
        return {
            "summary_text": summary,
            "cta_type": str(parsed.get("cta_type") or "LEARN_MORE"),
            "article_url": digest["url"],
            "char_count": len(summary),
            "word_count": len(summary.split()),
        }, provider, provider != "deterministic"

    fallback_gmb = _clamp_gmb_text(
        f"📌 Nueva guía práctica: {digest['title']}\n\n"
        f"{digest['answer']}\n\n"
        f"Si lideras una pyme o negocio y quieres dejar de perder horas en tareas manuales, "
        f"en este artículo te explicamos paso a paso cómo estructurarlo sin complicar tu operativa diaria.",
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
