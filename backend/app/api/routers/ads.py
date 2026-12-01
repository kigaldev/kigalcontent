"""Paid Ads Campaign Engine & LinkedIn Ad Library router."""

from __future__ import annotations

import re
import uuid
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_default_workspace, record_audit
from app.api.serializers import serialize_creator_profile
from app.api.ws import broadcaster
from app.core.config import get_settings
from app.core.text_utils import fit_char_limit
from app.db.session import get_db
from app.models.entities import ContentProject, CreatorProfile, Idea, Script, SocialPost
from app.schemas.contracts import (
    AdCampaignGenerateRequest,
    AdCampaignResponse,
    AdCreativeVariant,
    ContentFormat,
    ConversionGoal,
    CreatorProfileSchema,
    DurationPreset,
    FSMState,
    GoogleRSASpec,
    LinkedInAdLibrarySearchRequest,
    LinkedInAdLibrarySearchResponse,
    LinkedInAdLibraryStatusResponse,
    LinkedInAdToIdeaRequest,
    SocialChannel,
    TAMClassification,
)
from app.services.domain_engines import (
    compute_block_metrics,
    compute_deterministic_embedding,
    generate_parametric_script,
)
from app.services.linkedin_ads import LinkedInAdLibraryClient, generate_linkedin_b2b_ads_spec
from app.services.publishing_scheduler import resolve_effective_social_credential
from app.services.skill_llm_router import get_llm_router
from app.services.social_connectors import SocialCopyCraftEngine, validate_preflight

router = APIRouter()


def _append_utm_params(base_url: str, utm_params: dict[str, str]) -> str:
    raw = base_url.strip() or "https://kigalcontent.studio/recurso"
    if not raw.startswith(("http://", "https://")):
        raw = f"https://{raw.lstrip('/')}"
    parsed = urlparse(raw)
    query_pairs = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query_pairs.update(utm_params)
    return urlunparse(parsed._replace(query=urlencode(query_pairs)))


def _slugify_utm(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", value.lower()).strip("_")
    return slug[:40] or "kigal_campaign"


@router.post("/ads/generate-campaign", response_model=AdCampaignResponse)
async def generate_ads_campaign(
    body: AdCampaignGenerateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AdCampaignResponse:
    """Generate Meta Ads, Google Ads RSA/Search/YouTube & Remotion 9:16 creative campaigns from CreatorProfile."""
    row = (await db.execute(select(CreatorProfile).limit(1))).scalar_one_or_none()
    if row:
        profile = serialize_creator_profile(row)
        raw_lms = row.lead_magnets or []
        workspace_id: uuid.UUID | None = row.workspace_id
    else:
        profile = CreatorProfileSchema(**get_settings().load_creator_profile_file())
        raw_lms = []
        workspace_id = None

    project_uuid: uuid.UUID | None = None
    project_title: str | None = None
    if body.project_id:
        try:
            parsed_pid = uuid.UUID(body.project_id)
            proj = (
                await db.execute(select(ContentProject).where(ContentProject.id == parsed_pid))
            ).scalar_one_or_none()
            if proj:
                project_uuid = proj.id
                project_title = proj.working_title
        except ValueError:
            pass

    topic = body.topic.strip() or project_title or "Sistemas de Contenido e IA"
    niche = profile.niche or "Automatización con IA y Sistemas"
    icp = profile.ideal_customer_profile or "Fundadores y consultores B2B"
    creator_name = profile.name or "David"
    keyword = (body.trigger_keyword or "GUIA").strip().upper()

    lm_title = ""
    lm_url = ""
    if profile.lead_magnets:
        lm_title = profile.lead_magnets[0].title
        lm_url = profile.lead_magnets[0].delivery_url
    elif raw_lms and isinstance(raw_lms[0], dict):
        lm_title = str(raw_lms[0].get("title") or raw_lms[0].get("name") or "")
        lm_url = str(raw_lms[0].get("delivery_url") or "")
    if not lm_title:
        email_spec = profile.conversion_goals_catalog.get("EMAIL_LEAD_CAPTURE")
        if email_spec and email_spec.lead_magnet_name:
            lm_title = email_spec.lead_magnet_name
    if not lm_title:
        lm_title = f"Guía Práctica: {topic}"

    target_url = body.target_url.strip() or lm_url or "https://kigalcontent.studio/recurso"
    is_dm_objective = any(tok in body.objective.lower() for tok in ("manychat", "kigalchat", "dm", "lead"))
    cta_btn = "SEND_MESSAGE" if is_dm_objective else "LEARN_MORE"

    variants = [
        AdCreativeVariant(
            variant_id="VAR-PAS-01",
            angle_name="PAS Dolor",
            framework="PAS (Problema · Agitación · Solución)",
            primary_text=(
                f"¿Sigues atrapado ejecutando {topic} de forma manual mientras tu margen se reduce?\n\n"
                f"Para {icp} dentro de {niche}, el verdadero cuello de botella no es falta de ideas: "
                f"es operar sin una arquitectura repetible. Cada semana pierdes horas valiosas en tareas operativas.\n\n"
                f"Por eso preparamos «{lm_title}». Comenta {keyword} o haz clic abajo para recibir el sistema paso a paso."
            ),
            headline=fit_char_limit(f"Deja El Caos Manual En {topic}", 40),
            description=fit_char_limit(f"Sistema para {icp}. Comenta {keyword} y accede a {lm_title}.", 125),
            cta_button=cta_btn,
            remotion_916_storyboard=[
                {
                    "scene": "1",
                    "timecode": "00:00-00:03",
                    "remotion_component": "PainHookKineticOverlay",
                    "visual_direction": "Close-up vertical 9:16 con zoom punch 115% y badge rojo de alerta operativa.",
                    "on_screen_text": f"EL COSTO OCULTO DE {topic[:24].upper()}",
                    "audio_voiceover": f"Si eres {icp[:45]} y sigues haciendo {topic} a mano, estás perdiendo horas cada día.",
                },
                {
                    "scene": "2",
                    "timecode": "00:03-00:12",
                    "remotion_component": "BottleneckMetricCard",
                    "visual_direction": "Split-screen Remotion: izquierda reloj quemando horas vs derecha flujo automatizado.",
                    "on_screen_text": "MÁS HORAS ≠ MÁS ESCALA",
                    "audio_voiceover": f"En {niche[:55]}, el volumen sin sistema solo multiplica el agotamiento operativo.",
                },
                {
                    "scene": "3",
                    "timecode": "00:12-00:22",
                    "remotion_component": "BlueprintStepReveal",
                    "visual_direction": "Animación de 3 nodos conectados mostrando el flujo del recurso en pantalla.",
                    "on_screen_text": lm_title[:36].upper(),
                    "audio_voiceover": f"Con {lm_title} conviertes un proceso artesanal en un sistema determinista.",
                },
                {
                    "scene": "4",
                    "timecode": "00:22-00:30",
                    "remotion_component": "KigalChatKeywordCTA",
                    "visual_direction": f"Burbuja animada de DM automático tras comentar {keyword}.",
                    "on_screen_text": f"COMENTA «{keyword}» AHORA",
                    "audio_voiceover": f"Comenta {keyword} o toca el botón y te enviamos {lm_title} al instante.",
                },
            ],
        ),
        AdCreativeVariant(
            variant_id="VAR-AUTH-02",
            angle_name="Autoridad / Caso Real",
            framework="Autoridad + Caso Real Empírico",
            primary_text=(
                f"Cómo pasamos de flujos manuales en {topic} a un ecosistema medible pensado para {icp}.\n\n"
                f"Después de auditar implementaciones reales en {niche}, documentamos exactamente qué palancas "
                f"disparan resultados sin inflar costes ni equipo.\n\n"
                f"Descarga o solicita «{lm_title}» comentando {keyword} y replica la misma hoja de ruta en tu proyecto."
            ),
            headline=fit_char_limit(f"Caso Real: {topic} Escalable", 40),
            description=fit_char_limit(f"Metodología probada de {creator_name}: solicita {lm_title} con {keyword}.", 125),
            cta_button=cta_btn,
            remotion_916_storyboard=[
                {
                    "scene": "1",
                    "timecode": "00:00-00:03",
                    "remotion_component": "CaseStudyProofBanner",
                    "visual_direction": "Dashboard real de resultados en 9:16 con counter animado y cámara frontal.",
                    "on_screen_text": "CASO REAL EN PRODUCCIÓN",
                    "audio_voiceover": f"Así es como implementamos {topic} para {icp[:45]} con métricas reales.",
                },
                {
                    "scene": "2",
                    "timecode": "00:03-00:13",
                    "remotion_component": "BeforeAfterTelemetry",
                    "visual_direction": "Comparativa de métricas antes vs después con tarjetas neon dark-mode.",
                    "on_screen_text": "PROCESO VALIDADO EN NICHO",
                    "audio_voiceover": f"Auditamos cada cuello de botella en {niche[:50]} y aislamos las 3 piezas críticas.",
                },
                {
                    "scene": "3",
                    "timecode": "00:13-00:23",
                    "remotion_component": "LeadMagnetPreviewScroll",
                    "visual_direction": "Mockup 3D móvil recorriendo las secciones de la guía/plantilla.",
                    "on_screen_text": f"INCLUYE: {lm_title[:30]}",
                    "audio_voiceover": f"Todo el desglose técnico está empaquetado dentro de {lm_title}.",
                },
                {
                    "scene": "4",
                    "timecode": "00:23-00:30",
                    "remotion_component": "DirectOfferFooter",
                    "visual_direction": "Flecha animada hacia CTA + badge de entrega inmediata por DM/URL.",
                    "on_screen_text": f"ENVÍA «{keyword}» O TOCA ABAJO",
                    "audio_voiceover": f"Toca el enlace o comenta {keyword} y recíbelo hoy mismo.",
                },
            ],
        ),
        AdCreativeVariant(
            variant_id="VAR-CONTRA-03",
            angle_name="Demo Contraintuitiva",
            framework="Contrarian Hook + Live Demo",
            primary_text=(
                f"No necesitas más herramientas ni más horas para dominar {topic}.\n\n"
                f"De hecho, la mayoría de {icp} fracasa en {niche} por añadir complejidad antes de simplificar su sistema core. "
                f"En esta demo de 30 segundos ves cómo reemplazar fricción manual por una secuencia automatizada.\n\n"
                f"Llévate «{lm_title}» comentando {keyword} o entrando directo desde este anuncio."
            ),
            headline=fit_char_limit(f"Menos Complejidad En {topic}", 40),
            description=fit_char_limit(f"Mira la demo real y consigue {lm_title} con la palabra {keyword}.", 125),
            cta_button="LEARN_MORE",
            remotion_916_storyboard=[
                {
                    "scene": "1",
                    "timecode": "00:00-00:03",
                    "remotion_component": "ContrarianStrikethroughHook",
                    "visual_direction": "Texto tachando mitos del sector + corte seco de audio a los 1.2s.",
                    "on_screen_text": "NO NECESITAS MÁS HERRAMIENTAS",
                    "audio_voiceover": f"Casi todo lo que te cuentan sobre {topic} para {icp[:35]} está al revés.",
                },
                {
                    "scene": "2",
                    "timecode": "00:03-00:14",
                    "remotion_component": "LiveWorkflowScreencast",
                    "visual_direction": "Captura de pantalla acelerada 1.5x con zoom dinámico en la ejecución real.",
                    "on_screen_text": "DEMO EN VIVO: PASO A PASO",
                    "audio_voiceover": "Mira cómo funciona en vivo: un solo disparador conecta adquisición, entrega y medición.",
                },
                {
                    "scene": "3",
                    "timecode": "00:14-00:23",
                    "remotion_component": "ArchitectureTakeaway",
                    "visual_direction": "Resumen visual en 3 bullets de alto contraste dentro de zona segura 9:16.",
                    "on_screen_text": "SIMPLE · MEDIBLE · REPLICABLE",
                    "audio_voiceover": f"Sin sobrecarga operativa, pensado específicamente para {niche[:45]}.",
                },
                {
                    "scene": "4",
                    "timecode": "00:23-00:30",
                    "remotion_component": "UTMActionEndcard",
                    "visual_direction": "Endcard limpia con botón CTA y palabra clave en neón cyan.",
                    "on_screen_text": f"ACCEDE CON «{keyword}»",
                    "audio_voiceover": f"Accede ahora a {lm_title} desde el botón o comenta {keyword}.",
                },
            ],
        ),
    ]

    llm_router = get_llm_router()
    ad_prompt = (
        f"Redacta 3 variantes de anuncio de alto rendimiento en español de España para:\n"
        f"- Tema/Oferta: {topic}\n"
        f"- Recurso/Lead Magnet: {lm_title} (keyword DM: {keyword})\n"
        f"- Cliente Ideal (ICP): {icp}\n"
        f"- Nicho: {niche}\n"
        f"- Objetivo: {body.objective}\n\n"
        "Ángulos obligatorios en orden: 1) Dolor Operativo (PAS), 2) Autoridad y Prueba Real, 3) Demo Contraintuitiva.\n"
        'Devuelve JSON: {"variants": [{"primary_text": "...", "headline": "<=40 chars", '
        '"description": "<=125 chars", "hook_on_screen": "TEXTO CORTO MAYUS", "hook_voiceover": "frase 0-3s"}]}'
    )
    ad_parsed, _ad_provider = await llm_router._invoke_json(
        "publisher_distributor",
        ad_prompt,
        profile.model_dump() if hasattr(profile, "model_dump") else None,
    )
    if ad_parsed and isinstance(ad_parsed.get("variants"), list):
        for idx, ai_v in enumerate(ad_parsed["variants"][: len(variants)]):
            if not isinstance(ai_v, dict):
                continue
            pt = str(ai_v.get("primary_text") or "").strip()
            hl = str(ai_v.get("headline") or "").strip()
            desc = str(ai_v.get("description") or "").strip()
            if pt:
                variants[idx].primary_text = pt
            if hl:
                variants[idx].headline = fit_char_limit(hl, 40)
            if desc:
                variants[idx].description = fit_char_limit(desc, 125)
            if variants[idx].remotion_916_storyboard:
                h_os = str(ai_v.get("hook_on_screen") or "").strip()
                h_vo = str(ai_v.get("hook_voiceover") or "").strip()
                if h_os:
                    variants[idx].remotion_916_storyboard[0]["on_screen_text"] = h_os[:60]
                if h_vo:
                    variants[idx].remotion_916_storyboard[0]["audio_voiceover"] = h_vo[:220]

    topic_short = fit_char_limit(topic, 18)
    niche_short = fit_char_limit(niche, 24)
    icp_short = fit_char_limit(icp, 24)
    lm_short = fit_char_limit(lm_title, 28)
    kw_short = fit_char_limit(keyword, 10)

    raw_rsa_headlines = [
        f"{topic_short} Sin Caos",
        f"Domina {topic_short}",
        f"Sistema {topic_short}",
        f"Guía {topic_short} 2026",
        f"Comenta {kw_short} Ahora",
        lm_short,
        "Ahorra +10h Semanales",
        "Automatización Real IA",
        "Escala Sin Más Equipo",
        "Descarga El Blueprint",
    ]
    rsa_headlines: list[str] = []
    seen_h: set[str] = set()
    for h in raw_rsa_headlines:
        fitted = fit_char_limit(h, 30)
        if fitted and fitted.lower() not in seen_h:
            seen_h.add(fitted.lower())
            rsa_headlines.append(fitted)

    raw_rsa_descriptions = [
        f"Sistema práctico en {topic_short} para {icp_short}. Accede a {lm_short}.",
        f"Deja el trabajo manual: aplica {topic_short} con arquitectura probada y medible.",
        f"Solicita {lm_short} ahora o usa {kw_short}. Cero teoría, ejecución directa.",
        f"Diseñado para {icp_short} en {niche_short}. Implementación paso a paso.",
    ]
    rsa_descriptions = [fit_char_limit(d, 90) for d in raw_rsa_descriptions]

    kw_base = re.sub(r"[^\w\sáéíóúñü-]", "", topic.lower()).strip()
    kw_core = " ".join(kw_base.split()[:4]) or "sistemas ia"
    niche_core = " ".join(re.sub(r"[^\w\sáéíóúñü-]", "", niche.lower()).split()[:3]) or "automatizacion"

    google_rsa = GoogleRSASpec(
        headlines=rsa_headlines,
        descriptions=rsa_descriptions,
        search_keywords_exact=[
            f"[{kw_core}]",
            f"[sistema {kw_core}]",
            f"[guia {kw_core}]",
            f"[{kw_core} {niche_core}]",
        ],
        search_keywords_phrase=[
            f'"{kw_core}"',
            f'"como implementar {kw_core}"',
            f'"automatizar {kw_core}"',
            f'"plantilla {kw_core}"',
        ],
        search_keywords_negative=[
            "-gratis",
            "-curso pirata",
            "-descargar crack",
            "-empleo",
            "-vacantes",
            "-wikipedia",
            "-que significa",
        ],
        youtube_5s_hook=(
            f"Espera 5 segundos: si lideras en {icp_short} y sigues resolviendo {topic} a mano, "
            f"estás perdiendo margen cada semana. Mira cómo funciona {lm_title} antes de saltar."
        ),
    )

    campaign_slug = _slugify_utm(topic)
    utm_specs = [
        {
            "platform": "Meta Ads (Reels / Stories)",
            "variant_id": "VAR-PAS-01",
            "utm_source": "meta",
            "utm_medium": "paid_social",
            "utm_campaign": f"kigal_{campaign_slug}",
            "utm_content": "pas_dolor_916",
            "utm_term": keyword.lower(),
        },
        {
            "platform": "Meta Ads (Feed Autoridad)",
            "variant_id": "VAR-AUTH-02",
            "utm_source": "meta",
            "utm_medium": "paid_social",
            "utm_campaign": f"kigal_{campaign_slug}",
            "utm_content": "autoridad_caso_real",
            "utm_term": keyword.lower(),
        },
        {
            "platform": "Google Ads Search (RSA)",
            "variant_id": "RSA-SEARCH",
            "utm_source": "google",
            "utm_medium": "cpc",
            "utm_campaign": f"search_{campaign_slug}",
            "utm_content": "rsa_exact_phrase",
            "utm_term": kw_core.replace(" ", "+"),
        },
        {
            "platform": "YouTube Ads (In-Stream 5s)",
            "variant_id": "YT-5S-HOOK",
            "utm_source": "youtube",
            "utm_medium": "paid_video",
            "utm_campaign": f"yt_{campaign_slug}",
            "utm_content": "demo_contraintuitiva_5s",
            "utm_term": keyword.lower(),
        },
        {
            "platform": "LinkedIn Ads (Thought Leader)",
            "variant_id": "LI-THOUGHT-LEADER",
            "utm_source": "linkedin",
            "utm_medium": "paid_social",
            "utm_campaign": f"li_{campaign_slug}",
            "utm_content": "thought_leader_ad",
            "utm_term": keyword.lower(),
        },
        {
            "platform": "LinkedIn Ads (Document / Lead Gen)",
            "variant_id": "LI-DOC-CAROUSEL",
            "utm_source": "linkedin",
            "utm_medium": "paid_social",
            "utm_campaign": f"li_{campaign_slug}",
            "utm_content": "document_carousel_ad",
            "utm_term": keyword.lower(),
        },
    ]
    ga4_utm_links: list[dict[str, str]] = []
    for spec in utm_specs:
        full_url = _append_utm_params(
            target_url,
            {
                "utm_source": spec["utm_source"],
                "utm_medium": spec["utm_medium"],
                "utm_campaign": spec["utm_campaign"],
                "utm_content": spec["utm_content"],
                "utm_term": spec["utm_term"],
            },
        )
        ga4_utm_links.append({**spec, "url": full_url, "utm_url": full_url})

    linkedin_ads = generate_linkedin_b2b_ads_spec(
        topic=topic,
        objective=body.objective,
        target_url=target_url,
        trigger_keyword=keyword,
        profile=profile,
        lm_title=lm_title,
    )

    if workspace_id is not None:
        await record_audit(
            db=db,
            workspace_id=workspace_id,
            project_id=project_uuid,
            action_type="AD_CAMPAIGN_GENERATED",
            agent_or_user_id="AdsCampaignStrategist",
            security_tier=1,
            operation_status="SUCCESS",
            payload={
                "topic": topic,
                "objective": body.objective,
                "platforms": body.platforms,
                "variants_count": len(variants),
                "trigger_keyword": keyword,
            },
            ip_source=request.client.host if request.client else "127.0.0.1",
        )
        await db.commit()

    await broadcaster.broadcast(
        "AD_CAMPAIGN_GENERATED",
        {
            "topic": topic,
            "platforms": body.platforms,
            "variants_count": len(variants),
        },
    )

    return AdCampaignResponse(
        topic=topic,
        objective=body.objective,
        platforms=body.platforms,
        variants=variants,
        google_rsa=google_rsa,
        linkedin_ads=linkedin_ads,
        ga4_utm_links=ga4_utm_links,
    )


@router.get("/ads/linkedin-library/status", response_model=LinkedInAdLibraryStatusResponse)
async def get_linkedin_ad_library_status(
    db: AsyncSession = Depends(get_db),
) -> LinkedInAdLibraryStatusResponse:
    """Verify live access to LinkedIn Ad Library API using configured linkedin_ads or linkedin token."""
    token, _, source, account_name = await resolve_effective_social_credential(db, "linkedin_ads")
    return await LinkedInAdLibraryClient().check_status(
        token=token,
        token_source=source,
        account_name=account_name or "",
    )


@router.post("/ads/linkedin-library/search", response_model=LinkedInAdLibrarySearchResponse)
async def search_linkedin_ad_library(
    body: LinkedInAdLibrarySearchRequest,
    db: AsyncSession = Depends(get_db),
) -> LinkedInAdLibrarySearchResponse:
    """Query LinkedIn's official Ad Library API for competitive B2B ad intelligence."""
    token, _, _, _ = await resolve_effective_social_credential(db, "linkedin_ads")
    return await LinkedInAdLibraryClient().search(token=token, req=body)


@router.post("/ads/linkedin-library/to-idea")
async def import_linkedin_ad_to_idea(
    body: LinkedInAdToIdeaRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Convert a LinkedIn Ad Library inspiration into an evaluated Idea + Kanban ContentProject."""
    ws = await get_default_workspace(db)
    raw_headline = (body.headline or "").strip()
    snippet = " ".join(body.body_text.split())[:65].strip()
    working_title = (
        raw_headline[:255]
        if raw_headline
        else f"Ángulo {body.advertiser_name[:40]}: {snippet}"[:255]
    )
    context_notes = (
        f"Inspiración importada desde LinkedIn Ad Library.\n"
        f"Anunciante: {body.advertiser_name} · Formato: {body.format}\n"
        + (f"Landing: {body.landing_page_url}\n" if body.landing_page_url else "")
        + f"\nCopy original analizado:\n{body.body_text.strip()}"
    )

    idea = Idea(
        workspace_id=ws.id,
        concept_title=working_title,
        source_origin="linkedin_ad_library",
        impact_score=8.5,
        confidence_score=8.0,
        ease_score=8.5,
        ice_score=8.33,
        ice_multiplicative=578.0,
        tam_classification=TAMClassification.CORE_80.value,
        triage_status="APROBADO_PRIORITARIO",
        context_notes=context_notes,
        target_platforms=["LinkedIn"],
        research_dossier={
            "advertiser_name": body.advertiser_name,
            "format": body.format,
            "landing_page_url": body.landing_page_url,
        },
        semantic_embedding=compute_deterministic_embedding(working_title),
    )
    db.add(idea)
    await db.flush()

    asset_code = f"LI-{uuid.uuid4().hex[:5].upper()}"
    blocks, ab_variants, cta_text = generate_parametric_script(
        topic=working_title,
        preset=DurationPreset.STANDARD_SHORT,
        goal=ConversionGoal.B2B_INBOUND_CONVERSATION,
    )
    project = ContentProject(
        workspace_id=ws.id,
        idea_id=idea.id,
        asset_code=asset_code,
        working_title=working_title,
        target_duration=DurationPreset.STANDARD_SHORT.value,
        conversion_goal=ConversionGoal.B2B_INBOUND_CONVERSATION.value,
        current_state=FSMState.SCRIPTED_PACKAGED.value,
        ice_score=8.33,
        tam_classification=TAMClassification.CORE_80.value,
        context_notes=context_notes,
        source_origin="linkedin_ad_library",
        target_platforms=["LinkedIn"],
        content_format=ContentFormat.TEXT_ONLY.value,
        ab_variants=[v.model_dump(mode="json") for v in ab_variants],
        state_history=[
            {"from": "INIT", "to": "CAPTURED", "agent": "LinkedInAdLibrary", "tier": 1},
            {"from": "CAPTURED", "to": FSMState.SCRIPTED_PACKAGED.value, "agent": "AdsCampaignStrategist", "tier": 1},
        ],
        temporal_workflow_id=f"wf-liad-{asset_code.lower()}",
    )
    db.add(project)
    await db.flush()

    computed_blocks, wc, est_sec, _ = compute_block_metrics(blocks, 140, DurationPreset.STANDARD_SHORT)
    db.add(
        Script(
            project_id=project.id,
            script_version=1,
            duration_preset=DurationPreset.STANDARD_SHORT.value,
            conversion_goal=ConversionGoal.B2B_INBOUND_CONVERSATION.value,
            wpm_rate=140,
            two_column_blocks=[b.model_dump(mode="json") for b in computed_blocks],
            hook_variants=[],
            selected_hook_index=0,
            cta_text=cta_text,
            word_count=wc,
            estimated_duration_sec=est_sec,
        )
    )

    copy_engine = SocialCopyCraftEngine()
    li_draft = copy_engine.generate_linkedin(
        headline=working_title,
        thesis_points=[snippet or working_title],
        goal=ConversionGoal.B2B_INBOUND_CONVERSATION,
        context_notes=context_notes,
    )
    pf = validate_preflight(SocialChannel.LINKEDIN, li_draft)
    db.add(
        SocialPost(
            project_id=project.id,
            channel=SocialChannel.LINKEDIN.value,
            title=li_draft.get("title"),
            post_body=li_draft["post_body"],
            first_comment=li_draft.get("first_comment"),
            hashtags=li_draft.get("hashtags", []),
            metadata_payload=li_draft.get("metadata_payload", {}),
            preflight_warnings=pf.warnings + pf.blocking_errors,
            preflight_passed=pf.passed,
            publish_status="READY_FOR_HITL",
        )
    )

    await record_audit(
        db=db,
        workspace_id=ws.id,
        project_id=project.id,
        action_type="LINKEDIN_AD_TO_IDEA",
        agent_or_user_id="AdsCampaignStrategist",
        security_tier=1,
        operation_status="SUCCESS",
        payload={
            "advertiser_name": body.advertiser_name,
            "format": body.format,
            "asset_code": asset_code,
        },
        ip_source=request.client.host if request.client else "127.0.0.1",
    )
    await db.commit()

    await broadcaster.broadcast(
        "PROJECT_CREATED",
        {"project_id": str(project.id), "asset_code": asset_code, "source": "linkedin_ad_library"},
    )
    return {
        "imported": True,
        "project_id": str(project.id),
        "asset_code": asset_code,
        "working_title": working_title,
    }
