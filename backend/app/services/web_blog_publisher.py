"""Automated Blog Publisher for kigaldevWeb (GitHub Markdown API), WordPress REST API, and Webhooks."""

from __future__ import annotations

import base64
import json
import re
from typing import Any

import httpx

from app.core.url_safety import sanitize_upstream_error, validate_safe_http_url
from app.services.llm.campaign_kit_generator import RESERVED_BLOG_SLUGS, slugify_blog


def _yaml_quote(value: str) -> str:
    clean = (value or "").replace("\r", " ").replace("\n", " ").strip()
    escaped = clean.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def build_kigaldev_markdown(article: dict[str, Any], cover_public_path: str | None = None) -> str:
    """Format an article with exact kigaldevWeb content/blog/*.md YAML frontmatter."""
    title = str(article.get("title") or "Artículo sin título").strip()
    seo_title = str(article.get("seo_title") or title[:60]).strip()
    description = str(article.get("description") or title).strip()
    answer_first = str(article.get("answer_first") or description).strip()
    pub_date = str(article.get("date") or "2026-12-11").strip()
    keyword = str(article.get("keyword") or title[:45]).strip()
    servicio = str(article.get("servicio_relacionado") or "/servicios/automatizacion-operaciones").strip()
    caso = str(article.get("caso_relacionado") or "/casos").strip()
    body = str(article.get("body_markdown") or "").strip()
    faqs = article.get("faq_items") if isinstance(article.get("faq_items"), list) else []

    frontmatter = [
        "---",
        f"title: {_yaml_quote(title)}",
        f"seoTitle: {_yaml_quote(seo_title)}",
        f"description: {_yaml_quote(description)}",
        f"answerFirst: {_yaml_quote(answer_first)}",
        f"date: {_yaml_quote(pub_date)}",
        f"keyword: {_yaml_quote(keyword)}",
        f"servicioRelacionado: {_yaml_quote(servicio)}",
        f"casoRelacionado: {_yaml_quote(caso)}",
        "---",
        "",
    ]
    parts = ["\n".join(frontmatter)]
    if cover_public_path:
        parts.append(f"![{title}]({cover_public_path})\n")
    parts.append(body)
    if faqs and "preguntas frecuentes" not in body.lower():
        faq_lines = ["\n\n---\n\n## Preguntas frecuentes\n"]
        for item in faqs:
            if not isinstance(item, dict):
                continue
            q = str(item.get("question") or "").strip()
            a = str(item.get("answer") or "").strip()
            if q and a:
                faq_lines.append(f"### {q}\n\n{a}\n")
        if len(faq_lines) > 1:
            parts.append("\n".join(faq_lines))
    return "\n".join(parts).strip() + "\n"


def parse_website_blog_config(credential_urn: str, credential_account_name: str | None) -> dict[str, str]:
    """Parse website_blog credential configuration stored in person_urn & account_name."""
    raw = (credential_urn or "").strip()
    parts = [p.strip() for p in raw.split("|")]
    mode = (parts[0] if parts and parts[0] else "github_markdown").lower()
    public_base = (credential_account_name or "https://kigaldev.com/recursos").strip().rstrip("/")
    if mode == "wordpress_rest":
        return {
            "mode": "wordpress_rest",
            "site_url": parts[1] if len(parts) > 1 else public_base,
            "username": parts[2] if len(parts) > 2 else "admin",
            "public_base": public_base,
        }
    if mode == "webhook":
        return {
            "mode": "webhook",
            "webhook_url": parts[1] if len(parts) > 1 else "",
            "public_base": public_base,
        }
    repo = parts[1] if len(parts) > 1 and "/" in parts[1] else "kigaldev/kigaldevWeb"
    branch = parts[2] if len(parts) > 2 and parts[2] else "main"
    blog_dir = (parts[3] if len(parts) > 3 and parts[3] else "content/blog").strip("/")
    return {
        "mode": "github_markdown",
        "repo": repo,
        "branch": branch,
        "blog_dir": blog_dir,
        "public_base": public_base,
    }


async def _github_upsert_file(
    client: httpx.AsyncClient,
    *,
    repo: str,
    branch: str,
    file_path: str,
    content_bytes: bytes,
    token: str,
    commit_message: str,
) -> None:
    api_url = f"https://api.github.com/repos/{repo}/contents/{file_path}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    sha: str | None = None
    existing = await client.get(api_url, params={"ref": branch}, headers=headers)
    if existing.status_code == 200:
        sha = existing.json().get("sha")
    elif existing.status_code not in (404,):
        raise RuntimeError(f"GitHub API ({existing.status_code}): {existing.text[:220]}")

    payload: dict[str, Any] = {
        "message": commit_message,
        "content": base64.b64encode(content_bytes).decode("ascii"),
        "branch": branch,
    }
    if sha:
        payload["sha"] = sha

    put_resp = await client.put(api_url, headers=headers, json=payload)
    if put_resp.status_code not in (200, 201):
        raise RuntimeError(f"Error al guardar en GitHub ({put_resp.status_code}): {put_resp.text[:240]}")


async def publish_blog_article(
    *,
    slug: str,
    article: dict[str, Any],
    credential_token: str,
    credential_urn: str,
    credential_account_name: str | None = None,
    mode_override: str | None = None,
    commit_message: str | None = None,
    target_site: str | None = None,
) -> dict[str, Any]:
    """Publish a Markdown blog article directly to kigaldevWeb (GitHub -> Vercel), WordPress, or Webhook."""
    clean_slug = slugify_blog(slug or str(article.get("title") or "articulo"))
    if clean_slug in RESERVED_BLOG_SLUGS:
        raise ValueError(f"El slug '{clean_slug}' está reservado en kigaldevWeb y no se puede sobrescribir.")

    cfg = parse_website_blog_config(credential_urn, credential_account_name)
    mode = (mode_override or cfg["mode"]).lower()
    effective_site = (target_site or str(article.get("target_site") or "")).strip().lower()
    token = (credential_token or "").strip()

    if not token:
        raise ValueError(
            "Falta la credencial de conexión Web en Ajustes → Conexiones → Web, Email y Google."
        )

    cover_public_path: str | None = None
    cover_data_url = str(article.get("cover_image_url") or "").strip()

    if mode == "github_markdown":
        repo = cfg["repo"]
        if effective_site == "kikegallego" and "kigaldevweb" in repo.lower():
            raise ValueError(
                "Este artículo está dirigido a kikegallego.com, pero ahora mismo tienes conectado el repo "
                "kigaldev/kigaldevWeb (kigaldev.com). Descarga el archivo .md con 1 clic o cambia el artículo a kigaldev.com para subirlo automáticamente."
            )
        branch = cfg["branch"]
        blog_dir = cfg["blog_dir"]
        async with httpx.AsyncClient(timeout=30.0) as client:
            if cover_data_url.startswith("data:image/"):
                m = re.match(r"^data:image/([a-zA-Z0-9+.-]+);base64,(.+)$", cover_data_url, flags=re.DOTALL)
                if m:
                    ext_raw = m.group(1).lower()
                    ext = "png" if "png" in ext_raw else ("webp" if "webp" in ext_raw else "jpg")
                    img_bytes = base64.b64decode(m.group(2))
                    img_repo_path = f"public/images/blog/{clean_slug}-cover.{ext}"
                    await _github_upsert_file(
                        client,
                        repo=repo,
                        branch=branch,
                        file_path=img_repo_path,
                        content_bytes=img_bytes,
                        token=token,
                        commit_message=f"chore(blog): upload cover image for {clean_slug}",
                    )
                    cover_public_path = f"/images/blog/{clean_slug}-cover.{ext}"

            markdown = build_kigaldev_markdown(article, cover_public_path=cover_public_path)
            md_repo_path = f"{blog_dir}/{clean_slug}.md"
            await _github_upsert_file(
                client,
                repo=repo,
                branch=branch,
                file_path=md_repo_path,
                content_bytes=markdown.encode("utf-8"),
                token=token,
                commit_message=commit_message or f"feat(blog): publish {clean_slug} from KigalContent",
            )
        article_url = f"{cfg['public_base']}/{clean_slug}"
        return {
            "published": True,
            "provider": f"github_markdown ({repo})",
            "article_url": article_url,
            "file_path": md_repo_path,
            "message": f"Artículo subido a {repo}/{md_repo_path}. Vercel lo publicará en ~60s en {article_url}.",
        }

    markdown = build_kigaldev_markdown(article)
    if mode == "wordpress_rest":
        site_url = cfg.get("site_url", "").rstrip("/")
        validate_safe_http_url(site_url, allow_private_in_dev=True)
        username = cfg.get("username") or "admin"
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                f"{site_url}/wp-json/wp/v2/posts",
                auth=(username, token),
                json={
                    "title": article.get("title") or clean_slug,
                    "slug": clean_slug,
                    "content": str(article.get("body_markdown") or ""),
                    "excerpt": str(article.get("description") or ""),
                    "status": "publish",
                },
            )
        if resp.status_code not in (200, 201):
            raise RuntimeError(f"WordPress REST ({resp.status_code}): {sanitize_upstream_error(resp.text)}")
        link = resp.json().get("link") or f"{site_url}/{clean_slug}"
        return {
            "published": True,
            "provider": "wordpress_rest",
            "article_url": str(link),
            "file_path": None,
            "message": f"Artículo publicado en WordPress: {link}",
        }

    webhook_url = cfg.get("webhook_url", "").strip()
    validate_safe_http_url(webhook_url, allow_private_in_dev=True)
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            webhook_url,
            headers={"X-Webhook-Token": token, "Content-Type": "application/json"},
            content=json.dumps(
                {
                    "slug": clean_slug,
                    "markdown": markdown,
                    "article": article,
                },
                ensure_ascii=False,
            ),
        )
    if resp.status_code >= 400:
        raise RuntimeError(f"Webhook Blog ({resp.status_code}): {sanitize_upstream_error(resp.text)}")
    returned_url = ""
    try:
        returned_url = str(resp.json().get("article_url") or "")
    except Exception:
        pass
    article_url = returned_url or f"{cfg['public_base']}/{clean_slug}"
    return {
        "published": True,
        "provider": "webhook",
        "article_url": article_url,
        "file_path": None,
        "message": f"Artículo enviado al webhook de tu web ({article_url}).",
    }
