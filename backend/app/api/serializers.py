"""Shared Pydantic response serializers for KigalContent REST routes."""

from __future__ import annotations

from typing import Any

from app.models.entities import ContentProject, CreatorProfile, Script, SocialPost
from app.schemas.contracts import (
    ConversionGoal,
    ContentFormat,
    CreatorProfileSchema,
    DurationPreset,
    FSMState,
    GitHubRepoItem,
    HookCandidate,
    LeadMagnetItem,
    ManyChatTriggerRule,
    ProjectSummaryResponse,
    ScriptResponse,
    SocialAccountItem,
    SocialPostResponse,
    TAMClassification,
)
from app.services.domain_engines import DURATION_SPECS


def serialize_project_summary(project: ContentProject) -> ProjectSummaryResponse:
    return ProjectSummaryResponse(
        id=project.id,
        asset_code=project.asset_code,
        working_title=project.working_title,
        target_duration=DurationPreset(project.target_duration),
        conversion_goal=ConversionGoal(project.conversion_goal),
        current_state=FSMState(project.current_state),
        ice_score=project.ice_score,
        tam_classification=TAMClassification(project.tam_classification),
        ab_variants=project.ab_variants or [],
        state_history=project.state_history or [],
        temporal_workflow_id=project.temporal_workflow_id,
        created_at=project.created_at,
        updated_at=project.updated_at,
        context_notes=project.context_notes,
        source_origin=project.source_origin,
        target_platforms=project.target_platforms or ["YouTube", "Instagram", "TikTok", "LinkedIn", "X"],
        content_format=ContentFormat(getattr(project, "content_format", None) or ContentFormat.TEXT_AND_VIDEO.value),
    )


def build_script_response(script: Script) -> ScriptResponse:
    preset = DurationPreset(script.duration_preset)
    spec = DURATION_SPECS[preset]
    min_w, max_w = spec["word_range"]
    min_d, max_d = spec["duration_range"]
    within_budget = (min_w * 0.85 <= script.word_count <= max_w * 1.15) and (
        script.estimated_duration_sec <= max_d * 1.15
    )
    return ScriptResponse(
        id=script.id,
        project_id=script.project_id,
        script_version=script.script_version,
        duration_preset=preset,
        conversion_goal=ConversionGoal(script.conversion_goal),
        wpm_rate=script.wpm_rate,
        two_column_blocks=script.two_column_blocks,
        hook_variants=script.hook_variants,
        selected_hook_index=script.selected_hook_index,
        cta_text=script.cta_text,
        word_count=script.word_count,
        estimated_duration_sec=script.estimated_duration_sec,
        target_word_range=spec["word_range"],
        target_duration_range_sec=spec["duration_range"],
        pattern_interrupt_interval_sec=spec["cut_interval_sec"],
        within_budget=within_budget,
        created_at=script.created_at,
    )


def serialize_social_post(
    post: SocialPost,
    project: ContentProject | None = None,
) -> SocialPostResponse:
    return SocialPostResponse(
        id=post.id,
        project_id=post.project_id,
        channel=post.channel,
        external_platform_id=post.external_platform_id,
        canonical_url=post.canonical_url,
        title=post.title,
        post_body=post.post_body,
        first_comment=post.first_comment,
        hashtags=post.hashtags or [],
        metadata_payload=post.metadata_payload or {},
        preflight_warnings=post.preflight_warnings or [],
        preflight_passed=post.preflight_passed,
        publish_status=post.publish_status,
        hitl_approval_token=post.hitl_approval_token,
        scheduled_at=post.scheduled_at,
        published_at=post.published_at,
        auto_publish=getattr(post, "auto_publish", True),
        timezone=getattr(post, "timezone", "Europe/Madrid") or "Europe/Madrid",
        publish_error=getattr(post, "publish_error", None),
        autolist_id=getattr(post, "autolist_id", None),
        project_title=project.working_title if project else None,
        asset_code=project.asset_code if project else None,
    )


def serialize_creator_profile(row: CreatorProfile) -> CreatorProfileSchema:
    raw_social = dict(row.social_profiles or {})
    flat_social: dict[str, str] = {
        k: str(v) for k, v in raw_social.items() if not k.startswith("_") and isinstance(v, str)
    }
    raw_accounts = raw_social.get("_accounts")
    social_accounts: list[SocialAccountItem] = []
    if isinstance(raw_accounts, list):
        for idx, acc in enumerate(raw_accounts):
            if isinstance(acc, dict) and acc.get("url"):
                social_accounts.append(
                    SocialAccountItem(
                        id=str(acc.get("id") or f"acc-{idx}"),
                        platform=str(acc.get("platform") or "other"),
                        label=str(acc.get("label") or ""),
                        url=str(acc.get("url")),
                    )
                )
    if not social_accounts and flat_social:
        for plat, url_val in flat_social.items():
            if url_val.strip():
                social_accounts.append(
                    SocialAccountItem(
                        id=f"legacy-{plat}",
                        platform=plat,
                        label="Principal",
                        url=url_val.strip(),
                    )
                )

    raw_repos = raw_social.get("_github_repos")
    github_repos: list[GitHubRepoItem] = []
    if isinstance(raw_repos, list):
        for repo in raw_repos[:5]:
            if isinstance(repo, dict) and repo.get("repo_full_name"):
                github_repos.append(GitHubRepoItem(**repo))

    raw_catalog = dict(row.conversion_goals_catalog or {})
    raw_triggers = raw_catalog.pop("_manychat_triggers", [])
    clean_catalog = {k: v for k, v in raw_catalog.items() if not k.startswith("_") and isinstance(v, dict)}

    manychat_triggers: list[ManyChatTriggerRule] = []
    if isinstance(raw_triggers, list):
        for t in raw_triggers:
            if isinstance(t, dict) and t.get("keyword"):
                manychat_triggers.append(ManyChatTriggerRule(**t))
    elif "EMAIL_LEAD_CAPTURE" in clean_catalog and isinstance(clean_catalog["EMAIL_LEAD_CAPTURE"], dict):
        kw = clean_catalog["EMAIL_LEAD_CAPTURE"].get("trigger_word")
        if kw:
            manychat_triggers.append(
                ManyChatTriggerRule(
                    id="trig-default",
                    keyword=str(kw).upper(),
                    lead_magnet_id=None,
                    platform="all",
                    dm_reply_template=f"¡Gracias por comentar {str(kw).upper()}! Aquí tienes tu recurso:",
                    active=True,
                )
            )

    lead_magnets: list[LeadMagnetItem] = []
    for idx, lm in enumerate(row.lead_magnets or []):
        if isinstance(lm, dict) and lm.get("title"):
            lead_magnets.append(
                LeadMagnetItem(
                    id=str(lm.get("id") or f"lm-{idx}"),
                    title=str(lm.get("title")),
                    description=str(lm.get("description") or ""),
                    format=str(lm.get("format") or "Guía PDF"),
                    delivery_url=str(lm.get("delivery_url") or ""),
                    source=str(lm.get("source") or "manual"),
                    created_at=lm.get("created_at"),
                )
            )

    return CreatorProfileSchema(
        creator_id=row.creator_code,
        name=row.creator_name,
        age=row.age,
        personal_brand_tagline=row.personal_brand_tagline,
        niche=row.niche,
        ideal_customer_profile=row.target_icp,
        project_context=row.project_context,
        strategic_goals=row.strategic_goals or [],
        communication_style=row.communication_style,
        visual_style=row.visual_style,
        content_pillars=row.content_pillars,
        conversion_goals_catalog=clean_catalog,
        active_conversion_goal=ConversionGoal(row.active_goal),
        social_profiles=flat_social,
        social_accounts=social_accounts,
        github_repos=github_repos,
        lead_magnets=lead_magnets,
        manychat_triggers=manychat_triggers,
        voice_guidelines=row.voice_guidelines,
    )


def parse_hook_candidates(raw_hooks: list[Any], fallback_title: str) -> list[HookCandidate]:
    return [
        HookCandidate(
            category=str(h.get("category") or "Gancho IA"),
            hook_text=str(h.get("hook_text") or fallback_title),
            pattern_interrupt=str(h.get("pattern_interrupt") or "Zoom 115%"),
            estimated_hold_rate=float(h.get("estimated_hold_rate") or 75.0),
        )
        for h in raw_hooks
        if isinstance(h, dict)
    ]
