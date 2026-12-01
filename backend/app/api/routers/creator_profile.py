"""Creator Context Engine & GitHub repository importer router."""

from __future__ import annotations

import asyncio
import re
import uuid
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import record_audit
from app.api.serializers import serialize_creator_profile
from app.core.config import get_settings
from app.db.session import get_db
from app.models.entities import CreatorProfile
from app.schemas.contracts import (
    CreatorProfileSchema,
    CreatorProfileUpdateRequest,
    GitHubBatchImportRequest,
    GitHubBatchImportResponse,
    GitHubImportRequest,
    GitHubImportResponse,
    GitHubRepoItem,
    LeadMagnetItem,
    SocialAccountItem,
)

router = APIRouter()

_GITHUB_SLUG_PART_RE = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")


def parse_github_slug(raw: str) -> tuple[str, str]:
    cleaned = raw.strip().rstrip("/")
    if cleaned.endswith(".git"):
        cleaned = cleaned[:-4]
    if "github.com/" in cleaned:
        cleaned = cleaned.split("github.com/", 1)[1]
    parts = [p for p in cleaned.split("/") if p]
    if len(parts) < 2 or not _GITHUB_SLUG_PART_RE.fullmatch(parts[0]) or not _GITHUB_SLUG_PART_RE.fullmatch(parts[1]):
        raise HTTPException(
            status_code=400,
            detail="Formato de repositorio inválido. Usa 'usuario/repositorio' o 'https://github.com/usuario/repositorio'.",
        )
    return parts[0], parts[1]


async def fetch_single_github_repo(
    body: GitHubImportRequest,
) -> tuple[GitHubImportResponse, GitHubRepoItem, str]:
    """Fetch metadata, README and lead magnet candidates for a single GitHub repository."""
    owner, repo = parse_github_slug(body.repo_url_or_slug)
    headers: dict[str, str] = {
        "User-Agent": "AutonomousContentEngine/2.0",
        "Accept": "application/vnd.github+json",
    }
    if body.github_token and body.github_token.strip():
        headers["Authorization"] = f"Bearer {body.github_token.strip()}"

    async with httpx.AsyncClient(timeout=12.0) as client:
        meta_resp = await client.get(
            f"https://api.github.com/repos/{owner}/{repo}",
            headers=headers,
        )
        if meta_resp.status_code == 404:
            raise HTTPException(
                status_code=404,
                detail=f"Repositorio '{owner}/{repo}' no encontrado (si es privado, añade un GitHub Token).",
            )
        if meta_resp.status_code >= 400:
            raise HTTPException(
                status_code=meta_resp.status_code,
                detail=f"Error al consultar GitHub ({meta_resp.status_code}).",
            )
        meta = meta_resp.json()

        readme_text = ""
        readme_headers = {**headers, "Accept": "application/vnd.github.raw+json"}
        readme_resp, contents_resp = await asyncio.gather(
            client.get(f"https://api.github.com/repos/{owner}/{repo}/readme", headers=readme_headers),
            client.get(f"https://api.github.com/repos/{owner}/{repo}/contents", headers=headers),
        )
        if readme_resp.status_code == 200:
            readme_text = readme_resp.text[:3500]
        root_items: list[dict[str, Any]] = []
        if contents_resp.status_code == 200 and isinstance(contents_resp.json(), list):
            root_items = contents_resp.json()

    description = meta.get("description") or ""
    language = meta.get("language") or ""
    topics: list[str] = meta.get("topics") or []
    homepage = (meta.get("homepage") or "").strip() or None
    repo_full_name = meta.get("full_name") or f"{owner}/{repo}"
    repo_url = meta.get("html_url") or f"https://github.com/{owner}/{repo}"
    owner_login = (meta.get("owner") or {}).get("login") or owner

    excerpt_lines = [
        line.strip()
        for line in readme_text.splitlines()
        if line.strip() and not line.strip().startswith("<!--")
    ][:12]
    readme_excerpt = "\n".join(excerpt_lines)[:900]

    pillars = list(dict.fromkeys(([language] if language else []) + topics[:5]))
    if not pillars:
        pillars = ["Desarrollo de Producto", "Build in Public", "Automatización"]

    suggested_niche = (
        f"Tecnología, {language} y {topics[0]}"
        if language and topics
        else f"Desarrollo y Producto Digital ({language or repo})"
    )
    suggested_context = (
        f"Proyecto en GitHub: {repo_full_name} ({repo_url}).\n"
        f"Descripción: {description or 'Sin descripción breve en GitHub.'}\n"
        f"Stack / Temas: {', '.join(pillars)}.\n\n"
        f"Resumen técnico del README:\n{readme_excerpt}"
    ).strip()

    now_iso = datetime.now(timezone.utc).isoformat()
    extracted_lms: list[LeadMagnetItem] = [
        LeadMagnetItem(
            id=f"lm-gh-{owner}-{repo}".lower(),
            title=f"Repositorio & Kit: {repo}",
            description=description or f"Código fuente, arquitectura y documentación de {repo_full_name}.",
            format="Repo GitHub / Open Source",
            delivery_url=repo_url,
            source=f"github:{repo_full_name}",
            created_at=now_iso,
        )
    ]

    resource_keywords = ("guide", "guia", "template", "plantilla", "checklist", "prompt", "workflow", "docs", "starter", "example", "demo")
    for item in root_items:
        item_name = str(item.get("name") or "")
        item_url = str(item.get("html_url") or "")
        if item_url and any(kw in item_name.lower() for kw in resource_keywords):
            extracted_lms.append(
                LeadMagnetItem(
                    id=f"lm-gh-{repo}-{item_name}".lower()[:64],
                    title=f"Recurso {repo}: {item_name}",
                    description=f"Carpeta o archivo extraído automáticamente de {repo_full_name}.",
                    format="Plantilla / Docs" if item.get("type") == "dir" else "Archivo / Guía",
                    delivery_url=item_url,
                    source=f"github:{repo_full_name}",
                    created_at=now_iso,
                )
            )

    for match in re.finditer(r"\[([^\]]{4,80})\]\((https?://[^\)]+)\)", readme_text):
        link_title, link_url = match.group(1).strip(), match.group(2).strip()
        if any(kw in link_title.lower() or kw in link_url.lower() for kw in resource_keywords) and len(extracted_lms) < 6:
            extracted_lms.append(
                LeadMagnetItem(
                    id=f"lm-gh-link-{uuid.uuid4().hex[:8]}",
                    title=link_title,
                    description=f"Recurso enlazado en el README de {repo_full_name}.",
                    format="Enlace / Guía",
                    delivery_url=link_url,
                    source=f"github:{repo_full_name}",
                    created_at=now_iso,
                )
            )

    suggested_icp = (
        f"Desarrolladores, founders y profesionales técnicos interesados en {', '.join(pillars[:3])} "
        f"que buscan soluciones prácticas basadas en {repo}."
    )
    suggested_goals = [
        "Captar correos y leads cualificados (Lead Magnets)",
        "Posicionar liderazgo de opinión y reconocimiento de marca",
        "Generar conversaciones y respuestas por Mensaje Directo (DMs)",
    ]
    suggested_voice = (
        f"Directo, técnico pero accesible. Muestra demos reales de {repo}, comparte aprendizajes de código y arquitectura, "
        "y evita el humo corporativo."
    )

    resp = GitHubImportResponse(
        repo_full_name=repo_full_name,
        repo_url=repo_url,
        description=description,
        primary_language=language or None,
        topics=topics,
        readme_excerpt=readme_excerpt,
        suggested_niche=suggested_niche,
        suggested_project_context=suggested_context,
        suggested_content_pillars=pillars,
        suggested_tagline=description[:120] if description else f"Construyendo {repo_full_name} en público",
        suggested_name=owner_login,
        suggested_icp=suggested_icp,
        suggested_strategic_goals=suggested_goals,
        suggested_communication_style="Directo y con Autoridad",
        suggested_visual_style="Tecnológico / Neón Dinámico",
        suggested_voice_guidelines=suggested_voice,
        homepage=homepage,
        extracted_lead_magnets=extracted_lms,
    )
    repo_item = GitHubRepoItem(
        repo_full_name=repo_full_name,
        repo_url=repo_url,
        description=description,
        primary_language=language or None,
        topics=topics,
        homepage=homepage,
        added_at=now_iso,
    )
    return resp, repo_item, owner_login


@router.get("/creator-profile", response_model=CreatorProfileSchema)
async def get_creator_profile(db: AsyncSession = Depends(get_db)) -> CreatorProfileSchema:
    row = (await db.execute(select(CreatorProfile).limit(1))).scalar_one_or_none()
    if not row:
        raw = await asyncio.to_thread(get_settings().load_creator_profile_file)
        return CreatorProfileSchema(**raw)
    return serialize_creator_profile(row)


@router.put("/creator-profile", response_model=CreatorProfileSchema)
async def update_creator_profile(
    body: CreatorProfileUpdateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CreatorProfileSchema:
    row = (await db.execute(select(CreatorProfile).limit(1))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Creator profile not found.")

    if body.name is not None:
        row.creator_name = body.name
    if body.age is not None:
        row.age = body.age
    if body.personal_brand_tagline is not None:
        row.personal_brand_tagline = body.personal_brand_tagline
    if body.niche is not None:
        row.niche = body.niche
    if body.ideal_customer_profile is not None:
        row.target_icp = body.ideal_customer_profile
    if body.project_context is not None:
        row.project_context = body.project_context
    if body.strategic_goals is not None:
        row.strategic_goals = body.strategic_goals
    if body.communication_style is not None:
        row.communication_style = body.communication_style
    if body.visual_style is not None:
        row.visual_style = body.visual_style
    if body.content_pillars is not None:
        row.content_pillars = body.content_pillars
    if body.active_conversion_goal is not None:
        row.active_goal = body.active_conversion_goal.value

    current_catalog = dict(row.conversion_goals_catalog or {})
    if body.conversion_goals_catalog is not None:
        preserved_triggers = current_catalog.get("_manychat_triggers")
        current_catalog = {
            k: v.model_dump(mode="json") for k, v in body.conversion_goals_catalog.items()
        }
        if preserved_triggers is not None:
            current_catalog["_manychat_triggers"] = preserved_triggers
    if body.manychat_triggers is not None:
        current_catalog["_manychat_triggers"] = [
            t.model_dump(mode="json") for t in body.manychat_triggers
        ]
    row.conversion_goals_catalog = current_catalog

    current_social = dict(row.social_profiles or {})
    if body.social_profiles is not None:
        preserved_acc = current_social.get("_accounts")
        preserved_repos = current_social.get("_github_repos")
        current_social = dict(body.social_profiles)
        if preserved_acc is not None:
            current_social["_accounts"] = preserved_acc
        if preserved_repos is not None:
            current_social["_github_repos"] = preserved_repos
    if body.social_accounts is not None:
        current_social["_accounts"] = [a.model_dump(mode="json") for a in body.social_accounts]
        for plat in ("youtube", "instagram", "tiktok", "linkedin", "website", "github"):
            first_match = next((a.url for a in body.social_accounts if a.platform == plat and a.url), None)
            if first_match:
                current_social[plat] = first_match
    if body.github_repos is not None:
        current_social["_github_repos"] = [r.model_dump(mode="json") for r in body.github_repos[:5]]
    row.social_profiles = current_social

    if body.lead_magnets is not None:
        row.lead_magnets = [lm.model_dump(mode="json") for lm in body.lead_magnets]

    if body.voice_guidelines is not None:
        row.voice_guidelines = body.voice_guidelines

    settings = get_settings()
    serialized = serialize_creator_profile(row)

    def _sync_profile_file() -> None:
        file_data = settings.load_creator_profile_file()
        file_data.update(serialized.model_dump(mode="json"))
        settings.save_creator_profile_file(file_data)

    await asyncio.to_thread(_sync_profile_file)

    await record_audit(
        db=db,
        workspace_id=row.workspace_id,
        action_type="UPDATE_CREATOR_CONTEXT_ENGINE",
        agent_or_user_id="Creator",
        security_tier=1,
        operation_status="SUCCESS",
        payload={
            "active_goal": row.active_goal,
            "niche": row.niche,
            "github_repos_count": len(serialized.github_repos),
            "lead_magnets_count": len(serialized.lead_magnets),
            "manychat_triggers_count": len(serialized.manychat_triggers),
        },
        ip_source=request.client.host if request.client else "127.0.0.1",
    )
    await db.commit()
    return serialized


@router.post("/creator-profile/import-github", response_model=GitHubImportResponse)
async def import_github_repo_context(body: GitHubImportRequest) -> GitHubImportResponse:
    """Fetch repository metadata, README and Lead Magnets from GitHub to enrich Creator Context."""
    resp, _, _ = await fetch_single_github_repo(body)
    return resp


@router.post("/creator-profile/import-github-batch", response_model=GitHubBatchImportResponse)
async def import_github_repos_batch(body: GitHubBatchImportRequest) -> GitHubBatchImportResponse:
    """Fetch up to 5 GitHub repositories and autocomplete the full Creator Profile + Lead Magnets."""
    imported_repos: list[GitHubRepoItem] = []
    all_pillars: list[str] = []
    context_sections: list[str] = []
    social_accounts: list[SocialAccountItem] = []
    extracted_lms: list[LeadMagnetItem] = []
    seen_lm_urls: set[str] = set()
    first_resp: GitHubImportResponse | None = None
    owner_name = ""

    for req in body.repos[:5]:
        resp, repo_item, owner_login = await fetch_single_github_repo(req)
        if first_resp is None:
            first_resp = resp
            owner_name = owner_login
        imported_repos.append(repo_item)
        all_pillars.extend(resp.suggested_content_pillars)
        context_sections.append(resp.suggested_project_context)

        social_accounts.append(
            SocialAccountItem(
                id=f"gh-{repo_item.repo_full_name.replace('/', '-')}",
                platform="github",
                label=repo_item.repo_full_name,
                url=repo_item.repo_url,
            )
        )
        if repo_item.homepage:
            social_accounts.append(
                SocialAccountItem(
                    id=f"web-{repo_item.repo_full_name.replace('/', '-')}",
                    platform="website",
                    label=f"Web {repo_item.repo_full_name.split('/')[-1]}",
                    url=repo_item.homepage,
                )
            )
        for lm in resp.extracted_lead_magnets:
            if lm.delivery_url not in seen_lm_urls:
                seen_lm_urls.add(lm.delivery_url)
                extracted_lms.append(lm)

    unique_pillars = list(dict.fromkeys(all_pillars))[:8]
    repo_names = ", ".join(r.repo_full_name for r in imported_repos)
    merged_context = "\n\n---\n\n".join(context_sections)

    return GitHubBatchImportResponse(
        imported_repos=imported_repos,
        suggested_name=owner_name,
        suggested_tagline=(first_resp.suggested_tagline if first_resp else f"Creador de {repo_names}"),
        suggested_niche=(first_resp.suggested_niche if first_resp else "Tecnología, Software y Automatización"),
        suggested_icp=f"Founders, desarrolladores y equipos técnicos interesados en {', '.join(unique_pillars[:4])}.",
        suggested_project_context=merged_context,
        suggested_strategic_goals=[
            "Captar correos y leads cualificados (Lead Magnets)",
            "Posicionar liderazgo de opinión y reconocimiento de marca",
            "Generar conversaciones y respuestas por Mensaje Directo (DMs)",
        ],
        suggested_communication_style="Directo y con Autoridad",
        suggested_visual_style="Tecnológico / Neón Dinámico",
        suggested_content_pillars=unique_pillars,
        suggested_voice_guidelines=(
            f"Tono práctico y transparente (Build in Public). Comparte aprendizajes reales de {repo_names}, "
            "ejemplos concretos de código/sistema y evita el relleno teórico."
        ),
        suggested_social_accounts=social_accounts,
        extracted_lead_magnets=extracted_lms,
    )
