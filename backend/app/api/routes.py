"""REST API Router Aggregator for Autonomous Content Engine Web.

Mounts all 14 domain routers from `app.api.routers.*` while keeping full
URL/schema parity and backward-compatible symbol exports.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import (
    get_default_workspace as _get_default_workspace,
    record_audit as _record_audit,
)
from app.api.routers import (
    ads,
    analytics,
    campaign_kit,
    creator_profile,
    health_mcp,
    ideas,
    inspiration,
    kigalchat,
    media,
    n8n_radar,
    projects,
    publishing,
    scripts,
    social,
    system_llm,
)
from app.api.routers.creator_profile import get_creator_profile
from app.api.routers.kigalchat import matches_keyword as _matches_keyword
from app.api.routers.n8n_radar import N8N_WORKFLOW_CATALOG
from app.api.routers.social import SUPPORTED_CREDENTIAL_CHANNELS
from app.api.serializers import (
    build_script_response as _build_script_response,
    serialize_creator_profile as _serialize_creator_profile,
    serialize_social_post as _serialize_social_post,
)

router = APIRouter()

for _subrouter in (
    health_mcp.router,
    creator_profile.router,
    kigalchat.router,
    ideas.router,
    projects.router,
    scripts.router,
    media.router,
    social.router,
    analytics.router,
    system_llm.router,
    n8n_radar.router,
    ads.router,
    publishing.router,
    inspiration.router,
    campaign_kit.router,
):
    router.include_router(_subrouter)

__all__ = [
    "N8N_WORKFLOW_CATALOG",
    "SUPPORTED_CREDENTIAL_CHANNELS",
    "_build_script_response",
    "_get_default_workspace",
    "_matches_keyword",
    "_record_audit",
    "_serialize_creator_profile",
    "_serialize_social_post",
    "get_creator_profile",
    "router",
]
