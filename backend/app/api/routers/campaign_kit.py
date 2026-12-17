"""7-Step Blog-First Omnichannel Campaign Kit Router."""

from __future__ import annotations

from datetime import datetime, timezone
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_creator_profile_row_or_default, record_audit
from app.api.serializers import serialize_social_post
from app.db.session import get_db
from app.models.entities import CampaignKit, ContentProject, SocialPost
from app.schemas.contracts import (
    CampaignKitResponse,
    CampaignKitUpdateRequest,
    CampaignStepGenerateRequest,
    PublishBlogWebRequest,
    PublishBlogWebResponse,
    PublishGmbPostRequest,
    SendEmailCampaignRequest,
)
from app.services.email_gmb_connectors import publish_gmb_update, send_brevo_email_campaign
from app.services.llm.campaign_kit_generator import (
    SITE_PROFILES,
    _clamp_gmb_text,
    _clamp_tweet,
    compute_seo_aeo_score,
    generate_campaign_step_task,
    render_email_html,
    slugify_blog,
    study_campaign_idea_task,
)
from app.services.publishing_scheduler import resolve_effective_social_credential
from app.services.skill_llm_router import get_llm_router
from app.services.web_blog_publisher import parse_website_blog_config, publish_blog_article
from app.services.web_research_service import research_topic_or_url

router = APIRouter()


async def _get_or_create_kit(project_id: uuid.UUID, db: AsyncSession) -> tuple[ContentProject, CampaignKit]:
    project = (
        await db.execute(select(ContentProject).where(ContentProject.id == project_id))
    ).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    kit = (
        await db.execute(select(CampaignKit).where(CampaignKit.project_id == project.id))
    ).scalar_one_or_none()
    if kit is None:
        slug = slugify_blog(project.working_title)
        _, urn, _, acc_name = await resolve_effective_social_credential(db, "website_blog")
        cfg = parse_website_blog_config(urn, acc_name)
        kit = CampaignKit(
            project_id=project.id,
            article_slug=slug,
            article_url=f"{cfg['public_base']}/{slug}",
            article_status="DRAFT",
        )
        db.add(kit)
        await db.commit()
        await db.refresh(kit)
    return project, kit


def _propagate_article_url(kit: CampaignKit, url: str) -> None:
    if not url:
        return
    if kit.linkedin_payload:
        li = dict(kit.linkedin_payload)
        old_url = str(li.get("article_url") or "")
        body = str(li.get("post_body") or "")
        if old_url and old_url in body:
            body = body.replace(old_url, url)
        elif li.get("include_link_in_body", True) and url not in body:
            body = f"{body}\n\n🔗 Lee el artículo completo aquí: {url}".strip()
        li["article_url"] = url
        li["post_body"] = body
        if not li.get("first_comment") or (old_url and old_url in str(li["first_comment"])):
            li["first_comment"] = f"📌 Enlace directo al artículo completo: {url}"
        kit.linkedin_payload = li

    if kit.email_payload:
        em = dict(kit.email_payload)
        em["cta_url"] = url
        em["html_preview"] = render_email_html(
            subject=str(em.get("selected_subject") or "Nuevo artículo"),
            preview_text=str(em.get("preview_text") or ""),
            body_markdown=str(em.get("body_markdown") or ""),
            cta_label=str(em.get("cta_label") or "Leer el artículo completo →"),
            article_url=url,
        )
        kit.email_payload = em

    if kit.stories_payload:
        stories = [dict(s) for s in kit.stories_payload if isinstance(s, dict)]
        if stories:
            stories[-1]["story_type"] = "CTA_LINK"
            stories[-1]["link_url"] = url
            if not stories[-1].get("link_sticker_label"):
                stories[-1]["link_sticker_label"] = "Leer artículo completo"
            kit.stories_payload = stories

    if kit.gmb_payload:
        gmb = dict(kit.gmb_payload)
        old_url = str(gmb.get("article_url") or "")
        summary = str(gmb.get("summary_text") or "")
        if old_url and old_url in summary:
            summary = summary.replace(old_url, url)
        summary = _clamp_gmb_text(summary, url, max_chars=1450)
        gmb["article_url"] = url
        gmb["summary_text"] = summary
        gmb["char_count"] = len(summary)
        gmb["word_count"] = len(summary.split())
        kit.gmb_payload = gmb

    if kit.twitter_payload:
        tw = dict(kit.twitter_payload)
        old_url = str(tw.get("article_url") or "")
        tweets = [str(t) for t in (tw.get("tweets") or []) if str(t).strip()]
        if tweets:
            if old_url and old_url in tweets[-1]:
                tweets[-1] = _clamp_tweet(tweets[-1].replace(old_url, url), 280)
            elif url not in tweets[-1]:
                tweets[-1] = _clamp_tweet(f"{tweets[-1]}\n{url}", 280)
            tw["tweets"] = tweets
        tw["article_url"] = url
        kit.twitter_payload = tw


@router.get("/projects/{project_id}/campaign-kit", response_model=CampaignKitResponse)
async def get_campaign_kit(
    project_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> CampaignKitResponse:
    project, kit = await _get_or_create_kit(project_id, db)
    return CampaignKitResponse.model_validate(kit)


@router.put("/projects/{project_id}/campaign-kit", response_model=CampaignKitResponse)
async def update_campaign_kit(
    project_id: uuid.UUID,
    body: CampaignKitUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> CampaignKitResponse:
    project, kit = await _get_or_create_kit(project_id, db)
    if body.article_slug is not None:
        kit.article_slug = slugify_blog(body.article_slug)
    if body.article_url is not None:
        kit.article_url = body.article_url.strip()
    if body.article_status is not None:
        kit.article_status = body.article_status.strip().upper()
    if body.article_payload is not None:
        art_upd = dict(body.article_payload)
        art_upd["seo_score"] = compute_seo_aeo_score(art_upd)
        kit.article_payload = art_upd
    if body.linkedin_payload is not None:
        kit.linkedin_payload = body.linkedin_payload
    if body.reels_payload is not None:
        kit.reels_payload = body.reels_payload
    if body.carousel_payload is not None:
        kit.carousel_payload = body.carousel_payload
    if body.email_payload is not None:
        em = dict(body.email_payload)
        em["html_preview"] = render_email_html(
            subject=str(em.get("selected_subject") or "Nuevo artículo"),
            preview_text=str(em.get("preview_text") or ""),
            body_markdown=str(em.get("body_markdown") or ""),
            cta_label=str(em.get("cta_label") or "Leer el artículo completo →"),
            article_url=str(em.get("cta_url") or kit.article_url or "https://kigaldev.com/recursos"),
        )
        kit.email_payload = em
    if body.stories_payload is not None:
        kit.stories_payload = body.stories_payload
    if body.gmb_payload is not None:
        gmb = dict(body.gmb_payload)
        raw_summary = str(gmb.get("summary_text") or "")
        summary = _clamp_gmb_text(raw_summary, str(gmb.get("article_url") or kit.article_url or ""), max_chars=1500)
        gmb["summary_text"] = summary
        gmb["char_count"] = len(summary)
        gmb["word_count"] = len(summary.split())
        kit.gmb_payload = gmb
    if body.twitter_payload is not None:
        tw = dict(body.twitter_payload)
        tweets = [_clamp_tweet(str(t), 280) for t in (tw.get("tweets") or [])]
        tw["tweets"] = tweets
        tw["thread_count"] = len(tweets)
        kit.twitter_payload = tw
    if body.published_channels is not None:
        valid_steps = {"article", "linkedin", "reels", "carousel", "email", "stories", "gmb", "twitter"}
        normalized_pub: dict[str, Any] = dict(kit.published_channels or {})
        now_iso = datetime.now(timezone.utc).isoformat()
        for step_key, raw_entry in body.published_channels.items():
            if step_key not in valid_steps or not isinstance(raw_entry, dict):
                continue
            is_pub = bool(raw_entry.get("published", False))
            is_skipped = False if is_pub else bool(raw_entry.get("skipped", False))
            pub_url = str(raw_entry.get("published_url") or "").strip()
            sec_pub_url = str(raw_entry.get("secondary_published_url") or "").strip()
            pub_both = bool(raw_entry.get("published_both_sites", False))
            pub_at = raw_entry.get("published_at")
            if is_pub and not pub_at:
                pub_at = now_iso
            elif not is_pub:
                pub_at = None
            normalized_pub[step_key] = {
                "published": is_pub,
                "skipped": is_skipped,
                "published_both_sites": pub_both,
                "published_url": pub_url,
                "secondary_published_url": sec_pub_url,
                "published_at": str(pub_at) if pub_at else None,
                "notes": str(raw_entry.get("notes") or "").strip(),
            }
        kit.published_channels = normalized_pub
        art_entry = normalized_pub.get("article")
        if isinstance(art_entry, dict):
            kit.article_status = "PUBLISHED" if art_entry.get("published") else "DRAFT"
            if art_entry.get("published_url"):
                kit.article_url = str(art_entry["published_url"]).strip()
            if art_entry.get("secondary_published_url") or art_entry.get("published_both_sites"):
                art_payload = dict(kit.article_payload or {})
                if art_entry.get("secondary_published_url"):
                    art_payload["secondary_article_url"] = str(art_entry["secondary_published_url"]).strip()
                if art_entry.get("published_both_sites"):
                    art_payload["target_site"] = "both"
                kit.article_payload = art_payload
        if any(isinstance(v, dict) and v.get("published") for v in normalized_pub.values()):
            if project.current_state in ("INIT", "CAPTURED", "RESEARCHED_TRIAGED", "SCRIPTED_PACKAGED", "HITL_PENDING_PUBLISH"):
                project.current_state = "PUBLISHED_LIVE"

    await db.commit()
    await db.refresh(kit)
    return CampaignKitResponse.model_validate(kit)


@router.post("/projects/{project_id}/campaign-kit/generate")
async def generate_campaign_kit_step(
    project_id: uuid.UUID,
    body: CampaignStepGenerateRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    project, kit = await _get_or_create_kit(project_id, db)
    llm_router = get_llm_router()
    await llm_router.sync_from_db(db)
    _, profile_dict = await get_creator_profile_row_or_default(db)

    generated, provider_used, used_ai = await generate_campaign_step_task(
        llm_router,
        step=body.step,
        working_title=project.working_title,
        context_notes=project.context_notes or "",
        article_payload=kit.article_payload,
        article_url=kit.article_url,
        creator_profile=profile_dict,
        instructions=body.instructions,
        reel_count=body.reel_count,
        story_count=body.story_count,
        slide_count=body.slide_count,
        twitter_mode=body.twitter_mode,
        thread_count=body.thread_count,
        target_site=body.target_site,
    )

    if body.step == "article":
        kit.article_payload = generated
        new_slug = slugify_blog(str(generated.get("slug") or kit.article_slug or project.working_title))
        kit.article_slug = new_slug
        if kit.article_status != "PUBLISHED":
            art_site = str(generated.get("target_site") or "")
            if art_site == "kikegallego":
                base_url = SITE_PROFILES["kikegallego"]["public_base"]
            else:
                _, urn, _, acc_name = await resolve_effective_social_credential(db, "website_blog")
                cfg = parse_website_blog_config(urn, acc_name)
                base_url = cfg["public_base"]
            kit.article_url = f"{base_url}/{new_slug}"
            _propagate_article_url(kit, kit.article_url)
    elif body.step == "linkedin":
        kit.linkedin_payload = generated
    elif body.step == "reels":
        kit.reels_payload = generated
    elif body.step == "carousel":
        kit.carousel_payload = generated
    elif body.step == "email":
        kit.email_payload = generated
    elif body.step == "stories":
        kit.stories_payload = generated
    elif body.step == "gmb":
        kit.gmb_payload = generated
    elif body.step == "twitter":
        kit.twitter_payload = generated

    await db.commit()
    await db.refresh(kit)
    return {
        "kit": CampaignKitResponse.model_validate(kit).model_dump(mode="json"),
        "step": body.step,
        "engine": provider_used,
        "used_ai_llm": used_ai,
    }


@router.post("/projects/{project_id}/campaign-kit/research")
async def research_campaign_topic_endpoint(
    project_id: uuid.UUID,
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Research a topic or scrape a reference URL (Firecrawl / Jina Reader) and optionally append to context_notes."""
    project, _ = await _get_or_create_kit(project_id, db)
    query = str(payload.get("query") or "").strip()
    url = str(payload.get("url") or "").strip()
    append_to_notes = bool(payload.get("append_to_notes", True))

    if not query and not url:
        query = project.working_title

    firecrawl_key, _, _, _ = await resolve_effective_social_credential(db, "firecrawl")
    try:
        result = await research_topic_or_url(query=query, url=url, api_key=firecrawl_key)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    summary_md = str(result.get("summary_markdown") or "").strip()
    if append_to_notes and summary_md:
        header = f"\n\n--- INVESTIGACIÓN WEB ({result.get('provider', 'web').upper()}) ---\n"
        existing = (project.context_notes or "").strip()
        combined = f"{existing}{header}{summary_md}".strip()
        project.context_notes = combined[:12000]
        await db.commit()
        await db.refresh(project)

    return {
        "provider": result.get("provider", "jina_reader"),
        "sources": result.get("sources", []),
        "summary_markdown": summary_md,
        "context_notes": project.context_notes or "",
    }


@router.post("/projects/{project_id}/campaign-kit/study")
async def study_campaign_idea_endpoint(
    project_id: uuid.UUID,
    payload: dict[str, Any] | None = None,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Analyze the project idea (optionally running web research) and build a strategic dossier for all 8 prompts."""
    body = payload or {}
    project, kit = await _get_or_create_kit(project_id, db)

    if body.get("working_title") is not None:
        wt = str(body.get("working_title") or "").strip()
        if wt:
            project.working_title = wt[:255]
    if body.get("context_notes") is not None:
        project.context_notes = str(body.get("context_notes") or "").strip()[:12000]

    research_provider: str | None = None
    research_sources: list[dict[str, str]] = []
    run_web_research = bool(body.get("run_web_research", False))
    research_url = str(body.get("research_url") or "").strip()

    if run_web_research or research_url:
        firecrawl_key, _, _, _ = await resolve_effective_social_credential(db, "firecrawl")
        try:
            res = await research_topic_or_url(
                query="" if research_url else project.working_title,
                url=research_url,
                api_key=firecrawl_key,
            )
            research_provider = str(res.get("provider") or "jina_reader")
            research_sources = list(res.get("sources") or [])
            summary_md = str(res.get("summary_markdown") or "").strip()
            if summary_md:
                header = f"\n\n--- INVESTIGACIÓN WEB ({research_provider.upper()}) ---\n"
                existing = (project.context_notes or "").strip()
                project.context_notes = f"{existing}{header}{summary_md}".strip()[:12000]
        except Exception:
            research_provider = "unavailable"

    llm_router = get_llm_router()
    await llm_router.sync_from_db(db)
    _, profile_dict = await get_creator_profile_row_or_default(db)

    raw_site = body.get("target_site")
    target_site = str(raw_site).strip() if raw_site in (*SITE_PROFILES.keys(), "both") else None

    study, engine_used, used_ai = await study_campaign_idea_task(
        llm_router,
        working_title=project.working_title,
        context_notes=project.context_notes or "",
        creator_profile=profile_dict,
        target_site=target_site,
    )

    new_slug = slugify_blog(str(study.get("slug") or kit.article_slug or project.working_title))
    prev_art = dict(kit.article_payload or {})
    prev_art.update(
        {
            "target_site": study["target_site"],
            "target_site_reason": study["target_site_reason"],
            "keyword": study["keyword"],
            "servicio_relacionado": study["servicio_relacionado"],
            "cta_label": study["cta_label"],
            "cta_url": study["cta_url"],
            "idea_study": study,
        }
    )
    if study["target_site"] == "both":
        prev_art["secondary_article_url"] = f"{SITE_PROFILES['kikegallego']['public_base']}/{new_slug}"
    else:
        prev_art.pop("secondary_article_url", None)
    kit.article_payload = prev_art

    if kit.article_status != "PUBLISHED":
        kit.article_slug = new_slug
        if study["target_site"] == "kikegallego":
            base_url = SITE_PROFILES["kikegallego"]["public_base"]
        else:
            _, urn, _, acc_name = await resolve_effective_social_credential(db, "website_blog")
            cfg = parse_website_blog_config(urn, acc_name)
            base_url = cfg["public_base"]
        kit.article_url = f"{base_url}/{new_slug}"
        _propagate_article_url(kit, kit.article_url)

    await db.commit()
    await db.refresh(project)
    await db.refresh(kit)

    return {
        "kit": CampaignKitResponse.model_validate(kit).model_dump(mode="json"),
        "idea_study": study,
        "working_title": project.working_title,
        "context_notes": project.context_notes or "",
        "engine": engine_used,
        "used_ai_llm": used_ai,
        "research_provider": research_provider,
        "research_sources": research_sources,
    }


@router.post("/projects/{project_id}/campaign-kit/publish-blog", response_model=PublishBlogWebResponse)
async def publish_campaign_blog_endpoint(
    project_id: uuid.UUID,
    body: PublishBlogWebRequest,
    db: AsyncSession = Depends(get_db),
) -> PublishBlogWebResponse:
    project, kit = await _get_or_create_kit(project_id, db)
    if not kit.article_payload or not str(kit.article_payload.get("body_markdown") or "").strip():
        raise HTTPException(status_code=400, detail="Primero redacta el artículo del blog antes de publicarlo.")

    token, urn, _, acc_name = await resolve_effective_social_credential(db, "website_blog")
    try:
        res = await publish_blog_article(
            slug=kit.article_slug or slugify_blog(project.working_title),
            article=kit.article_payload,
            credential_token=token,
            credential_urn=urn,
            credential_account_name=acc_name,
            mode_override=body.mode_override,
            commit_message=body.commit_message,
            target_site=body.target_site,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    kit.article_status = "PUBLISHED"
    kit.article_url = str(res["article_url"])
    _propagate_article_url(kit, kit.article_url)

    await record_audit(
        db=db,
        workspace_id=project.workspace_id,
        project_id=project.id,
        action_type="CAMPAIGN_BLOG_PUBLISHED",
        agent_or_user_id="WebBlogPublisher",
        security_tier=2,
        operation_status="SUCCESS",
        payload={"article_url": kit.article_url, "provider": res["provider"]},
    )
    await db.commit()
    return PublishBlogWebResponse(**res)


@router.post("/projects/{project_id}/campaign-kit/send-email")
async def send_campaign_email_endpoint(
    project_id: uuid.UUID,
    body: SendEmailCampaignRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    project, kit = await _get_or_create_kit(project_id, db)
    em = kit.email_payload or {}
    subject = str(em.get("selected_subject") or project.working_title).strip()
    preview = str(em.get("preview_text") or "").strip()
    body_md = str(em.get("body_markdown") or "").strip()
    if not body_md:
        raise HTTPException(status_code=400, detail="Primero genera el email resumen del artículo en el Paso 5.")

    cta_url = str(em.get("cta_url") or kit.article_url or "https://kigaldev.com/recursos")
    html_content = str(
        em.get("html_preview")
        or render_email_html(
            subject=subject,
            preview_text=preview,
            body_markdown=body_md,
            cta_label=str(em.get("cta_label") or "Leer el artículo completo →"),
            article_url=cta_url,
        )
    )
    token, urn, _, acc_name = await resolve_effective_social_credential(db, "email_brevo")
    try:
        res = await send_brevo_email_campaign(
            api_key=token,
            person_urn=urn,
            account_name=acc_name,
            subject=subject,
            preview_text=preview,
            html_content=html_content,
            article_url=cta_url,
            send_now=body.send_now,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    updated_em = dict(em)
    updated_em["send_status"] = res["status"]
    updated_em["campaign_id"] = res.get("campaign_id")
    kit.email_payload = updated_em

    await record_audit(
        db=db,
        workspace_id=project.workspace_id,
        project_id=project.id,
        action_type="CAMPAIGN_EMAIL_DISPATCH",
        agent_or_user_id="BrevoConnector",
        security_tier=2,
        operation_status="SUCCESS",
        payload={"status": res["status"], "provider": res["provider"]},
    )
    await db.commit()
    return res


@router.post("/projects/{project_id}/campaign-kit/publish-gmb")
async def publish_campaign_gmb_endpoint(
    project_id: uuid.UUID,
    body: PublishGmbPostRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    project, kit = await _get_or_create_kit(project_id, db)
    gmb = kit.gmb_payload or {}
    summary = str(gmb.get("summary_text") or "").strip()
    if not summary:
        raise HTTPException(status_code=400, detail="Primero genera el texto de Google My Business en el Paso 7.")

    article_url = str(gmb.get("article_url") or kit.article_url or "https://kigaldev.com/recursos")
    token, urn, _, acc_name = await resolve_effective_social_credential(db, "google_business")
    try:
        res = await publish_gmb_update(
            token=token,
            person_urn=urn,
            account_name=acc_name,
            summary_text=summary,
            article_url=article_url,
            cta_type=body.cta_type or str(gmb.get("cta_type") or "LEARN_MORE"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    updated_gmb = dict(gmb)
    updated_gmb["published"] = True
    kit.gmb_payload = updated_gmb
    await record_audit(
        db=db,
        workspace_id=project.workspace_id,
        project_id=project.id,
        action_type="CAMPAIGN_GMB_PUBLISHED",
        agent_or_user_id="GoogleBusinessConnector",
        security_tier=2,
        operation_status="SUCCESS",
        payload={"provider": res["provider"], "article_url": article_url},
    )
    await db.commit()
    return res


@router.post("/projects/{project_id}/campaign-kit/sync-social")
async def sync_campaign_social_drafts(
    project_id: uuid.UUID,
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Upsert LinkedIn, Reels or IG Carousel from CampaignKit into SocialPost so they appear in the Planner."""
    project, kit = await _get_or_create_kit(project_id, db)
    source_step = str(payload.get("step") or "linkedin")
    posts_rows = (
        await db.execute(select(SocialPost).where(SocialPost.project_id == project.id))
    ).scalars().all()
    by_channel = {p.channel: p for p in posts_rows}

    updated_posts: list[SocialPost] = []

    if source_step == "linkedin" and kit.linkedin_payload:
        li = kit.linkedin_payload
        hook = str(li.get("hook") or project.working_title).strip()
        body_txt = str(li.get("post_body") or "").strip()
        first_c = str(li.get("first_comment") or "").strip()
        tags = li.get("hashtags") if isinstance(li.get("hashtags"), list) else []
        post = by_channel.get("LinkedIn")
        if post is None:
            post = SocialPost(
                project_id=project.id,
                channel="LinkedIn",
                title=hook[:255],
                post_body=body_txt,
                first_comment=first_c,
                hashtags=tags,
                metadata_payload={"article_url": kit.article_url, "source": "campaign_kit"},
            )
            db.add(post)
        else:
            post.title = hook[:255]
            post.post_body = body_txt
            post.first_comment = first_c
            post.hashtags = tags
            post.metadata_payload = {**(post.metadata_payload or {}), "article_url": kit.article_url}
        updated_posts.append(post)

    elif source_step == "carousel" and kit.carousel_payload:
        car = kit.carousel_payload
        caption = str(car.get("caption") or project.working_title).strip()
        tags = car.get("hashtags") if isinstance(car.get("hashtags"), list) else []
        slide_urls = car.get("rendered_slide_urls") if isinstance(car.get("rendered_slide_urls"), list) else []
        post = by_channel.get("Instagram")
        meta = {
            "media_type": "CAROUSEL" if len(slide_urls) >= 2 else "IMAGE",
            "carousel_slides": car.get("slides") or [],
            "carousel_urls": slide_urls,
            "media_urls": slide_urls,
            "article_url": kit.article_url,
            "source": "campaign_kit_carousel",
        }
        if post is None:
            post = SocialPost(
                project_id=project.id,
                channel="Instagram",
                title=project.working_title[:255],
                post_body=caption,
                hashtags=tags,
                metadata_payload=meta,
            )
            db.add(post)
        else:
            post.post_body = caption
            post.hashtags = tags
            post.metadata_payload = {**(post.metadata_payload or {}), **meta}
        updated_posts.append(post)

    elif source_step == "reels" and kit.reels_payload:
        reel_index = int(payload.get("reel_index") or 0)
        reel = kit.reels_payload[min(max(0, reel_index), len(kit.reels_payload) - 1)]
        channel_specs = [
            ("Instagram", reel.get("angle_title") or project.working_title, reel.get("instagram_caption") or ""),
            ("TikTok", reel.get("hook_0_3s") or project.working_title, reel.get("tiktok_caption") or ""),
            ("YouTube", reel.get("youtube_shorts_title") or project.working_title, reel.get("youtube_shorts_description") or ""),
        ]
        for ch, ch_title, ch_body in channel_specs:
            if not str(ch_body).strip():
                continue
            post = by_channel.get(ch)
            meta = {
                "media_type": "REELS",
                "reel_id": reel.get("reel_id"),
                "video_url": reel.get("master_media_url") or reel.get("raw_media_url") or "",
                "source": "campaign_kit_reel",
            }
            if post is None:
                post = SocialPost(
                    project_id=project.id,
                    channel=ch,
                    title=str(ch_title)[:255],
                    post_body=str(ch_body),
                    metadata_payload=meta,
                )
                db.add(post)
            else:
                post.title = str(ch_title)[:255]
                post.post_body = str(ch_body)
                post.metadata_payload = {**(post.metadata_payload or {}), **meta}
            updated_posts.append(post)

    await db.commit()
    for p in updated_posts:
        await db.refresh(p)
    return {
        "synced_count": len(updated_posts),
        "posts": [serialize_social_post(p) for p in updated_posts],
    }
