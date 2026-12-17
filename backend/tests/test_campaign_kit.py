"""Tests for 7-Step Blog-First Omnichannel Campaign Kit, Blog Publisher, Brevo, GMB, and raw video upload."""

from __future__ import annotations

import os
from pathlib import Path
import tempfile
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

_TEST_DB = Path(tempfile.gettempdir()) / "ace_test_suite.db"
os.environ.setdefault("DATABASE_URL", f"sqlite+aiosqlite:///{_TEST_DB.as_posix()}")
os.environ.setdefault("OLLAMA_BASE_URL", "http://127.0.0.1:19999")

from app.main import app  # noqa: E402
from app.services.llm.campaign_kit_generator import (  # noqa: E402
    _humanize_spanish_text,
    _smart_trim,
    detect_ai_slop,
)
from app.services.llm.transport import invoke_gemini_json  # noqa: E402
from app.services.web_blog_publisher import build_kigaldev_markdown  # noqa: E402


def _create_sample_project(client: TestClient) -> tuple[str, str]:
    resp = client.post(
        "/api/v1/projects",
        json={
            "working_title": "Cómo automatizar el onboarding de clientes",
            "target_duration": "STANDARD_SHORT",
            "conversion_goal": "EMAIL_LEAD_CAPTURE",
            "tam_classification": "CORE_80",
            "impact": 9.0,
            "confidence": 8.5,
            "ease": 8.5,
            "target_platforms": ["LinkedIn", "Instagram", "TikTok", "YouTube"],
            "auto_generate_script": False,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["id"], data["asset_code"]


def test_seven_step_campaign_kit_generation_and_constraints() -> None:
    with TestClient(app) as client:
        pid, _ = _create_sample_project(client)
        try:
            # 1. Auto-created campaign kit
            get_res = client.get(f"/api/v1/projects/{pid}/campaign-kit")
            assert get_res.status_code == 200
            kit = get_res.json()
            assert kit["article_slug"] == "como-automatizar-el-onboarding-de-clientes"

            # 2. Generate all 7 steps sequentially (deterministic fallback when Ollama offline)
            for step in ("article", "linkedin", "reels", "carousel", "email", "stories", "gmb"):
                gen = client.post(
                    f"/api/v1/projects/{pid}/campaign-kit/generate",
                    json={"step": step, "reel_count": 3, "story_count": 4, "slide_count": 7},
                )
                assert gen.status_code == 200, f"Step {step} failed: {gen.text}"

            final_kit = client.get(f"/api/v1/projects/{pid}/campaign-kit").json()
            article_url = final_kit["article_url"]

            # Step 1: Article + >= 500 words + embedded CTA + FAQs without duplication
            art = final_kit["article_payload"]
            assert art["seo_score"]["score"] > 0
            assert art["seo_score"]["word_count"] >= 500
            assert len(art["body_markdown"].split()) >= 500
            assert "## Preguntas frecuentes" in art["body_markdown"]
            assert "/servicios" in art["body_markdown"] or "/contacto" in art["body_markdown"]
            md = build_kigaldev_markdown(art)
            assert "seoTitle:" in md
            assert "answerFirst:" in md
            assert "servicioRelacionado:" in md
            assert md.lower().count("## preguntas frecuentes") == 1

            # Strategic topic should auto-recommend kikegallego.com & strategic service CTA
            strat_proj = client.post(
                "/api/v1/projects",
                json={
                    "working_title": "Uso de inteligencia artificial en empresas españolas: 70% grandes compañías vs 30% pymes",
                    "target_duration": "STANDARD_SHORT",
                    "conversion_goal": "EMAIL_LEAD_CAPTURE",
                    "tam_classification": "CORE_80",
                    "impact": 9.0,
                    "confidence": 8.5,
                    "ease": 8.0,
                    "target_platforms": ["LinkedIn"],
                    "auto_generate_script": False,
                },
            ).json()
            try:
                strat_gen = client.post(
                    f"/api/v1/projects/{strat_proj['id']}/campaign-kit/generate",
                    json={"step": "article"},
                )
                assert strat_gen.status_code == 200, strat_gen.text
                strat_kit = strat_gen.json()["kit"]
                assert strat_kit["article_payload"]["target_site"] == "kikegallego"
                assert strat_kit["article_url"].startswith("https://kikegallego.com/")
                assert "kikegallego.com" in strat_kit["article_payload"]["body_markdown"]
                assert len(strat_kit["article_payload"]["body_markdown"].split()) >= 500
            finally:
                client.delete(f"/api/v1/projects/{strat_proj['id']}")

            # Step 2: LinkedIn includes link to blog article
            li = final_kit["linkedin_payload"]
            assert article_url in li["post_body"]

            # Step 3: 3 Reels with 2-column blocks
            reels = final_kit["reels_payload"]
            assert len(reels) == 3
            assert all(len(r["blocks"]) >= 3 for r in reels)

            # Step 4: Instagram Carousel (7 slides)
            car = final_kit["carousel_payload"]
            assert len(car["slides"]) == 7

            # Step 5: Email newsletter with subjects, HTML and CTA URL
            em = final_kit["email_payload"]
            assert len(em["subject_options"]) == 3
            assert em["cta_url"] == article_url
            assert article_url in em["html_preview"]

            # Step 6: Stories start with POLL and end with CTA_LINK
            stories = final_kit["stories_payload"]
            assert 3 <= len(stories) <= 5
            assert stories[0]["story_type"] == "POLL"
            assert len(stories[0]["poll_options"]) >= 2
            assert stories[-1]["story_type"] == "CTA_LINK"
            assert stories[-1]["link_url"] == article_url

            # Step 7: GMB <= 1500 chars & < 1500 words + link
            gmb = final_kit["gmb_payload"]
            assert len(gmb["summary_text"]) <= 1500
            assert gmb["word_count"] < 1500
            assert article_url in gmb["summary_text"]

            # Step 8a: Twitter single tweet (1 tweet <= 280 chars with link)
            tw_single_res = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/generate",
                json={"step": "twitter", "twitter_mode": "single"},
            )
            assert tw_single_res.status_code == 200, tw_single_res.text
            tw_single = tw_single_res.json()["kit"]["twitter_payload"]
            assert tw_single["mode"] == "single"
            assert len(tw_single["tweets"]) == 1
            assert len(tw_single["tweets"][0]) <= 280
            assert article_url in tw_single["tweets"][0]

            # Step 8b: Twitter 3-tweet thread (each <= 280 chars, link in last tweet)
            tw_thread_res = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/generate",
                json={"step": "twitter", "twitter_mode": "thread", "thread_count": 3},
            )
            assert tw_thread_res.status_code == 200, tw_thread_res.text
            tw_thread = tw_thread_res.json()["kit"]["twitter_payload"]
            assert tw_thread["mode"] == "thread"
            assert len(tw_thread["tweets"]) == 3
            assert all(len(t) <= 280 for t in tw_thread["tweets"])
            assert article_url in tw_thread["tweets"][-1]

            # Sync LinkedIn & Carousel into SocialPost
            sync_li = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/sync-social",
                json={"step": "linkedin"},
            )
            assert sync_li.status_code == 200
            assert sync_li.json()["synced_count"] == 1
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_blog_publish_brevo_gmb_connectors_and_raw_upload() -> None:
    calls: list[tuple[str, str]] = []

    async def fake_get(self, url, **kwargs):
        calls.append(("GET", str(url)))
        return httpx.Response(404, request=httpx.Request("GET", url))

    async def fake_put(self, url, **kwargs):
        calls.append(("PUT", str(url)))
        return httpx.Response(201, json={"content": {"path": "ok"}}, request=httpx.Request("PUT", url))

    async def fake_post(self, url, **kwargs):
        calls.append(("POST", str(url)))
        u = str(url)
        if "emailCampaigns" in u and "sendNow" not in u:
            return httpx.Response(201, json={"id": 42}, request=httpx.Request("POST", url))
        return httpx.Response(200, json={"ok": True}, request=httpx.Request("POST", url))

    with TestClient(app) as client:
        pid, _ = _create_sample_project(client)
        try:
            # Generate article, email, and gmb
            for st in ("article", "linkedin", "email", "stories", "gmb"):
                assert (
                    client.post(f"/api/v1/projects/{pid}/campaign-kit/generate", json={"step": st}).status_code
                    == 200
                )

            # Save website_blog, email_brevo, and google_business credentials
            assert (
                client.put(
                    "/api/v1/social/credentials",
                    json={
                        "channel": "website_blog",
                        "access_token": "ghp_test_token_123456",
                        "person_urn": "github_markdown|kigaldev/kigaldevWeb|main|content/blog",
                        "account_name": "https://kigaldev.com/recursos",
                    },
                ).status_code
                == 200
            )
            assert (
                client.put(
                    "/api/v1/social/credentials",
                    json={
                        "channel": "email_brevo",
                        "access_token": "xkeysib-test-123",
                        "person_urn": "3|hola@kigaldev.com",
                        "account_name": "Kike Gallego",
                    },
                ).status_code
                == 200
            )
            assert (
                client.put(
                    "/api/v1/social/credentials",
                    json={
                        "channel": "google_business",
                        "access_token": "gmb-secret-token",
                        "person_urn": "https://n8n.example.com/webhook/gmb-post",
                        "account_name": "Kigaldev",
                    },
                ).status_code
                == 200
            )

            # Reserved slug protection
            upd = client.put(
                f"/api/v1/projects/{pid}/campaign-kit",
                json={"article_slug": "guia-claude-para-negocios"},
            )
            assert upd.status_code == 200
            assert upd.json()["article_slug"] != "guia-claude-para-negocios"

            with (
                patch.object(httpx.AsyncClient, "get", new=fake_get),
                patch.object(httpx.AsyncClient, "put", new=fake_put),
                patch.object(httpx.AsyncClient, "post", new=fake_post),
            ):
                pub_blog = client.post(f"/api/v1/projects/{pid}/campaign-kit/publish-blog", json={})
                assert pub_blog.status_code == 200, pub_blog.text
                assert pub_blog.json()["published"] is True
                assert "https://kigaldev.com/recursos/" in pub_blog.json()["article_url"]

                send_em = client.post(
                    f"/api/v1/projects/{pid}/campaign-kit/send-email",
                    json={"send_now": False},
                )
                assert send_em.status_code == 200, send_em.text
                assert send_em.json()["campaign_id"] == "42"

                pub_gmb = client.post(
                    f"/api/v1/projects/{pid}/campaign-kit/publish-gmb",
                    json={"cta_type": "LEARN_MORE"},
                )
                assert pub_gmb.status_code == 200, pub_gmb.text
                assert pub_gmb.json()["published"] is True

            assert any(m == "PUT" and "api.github.com/repos/kigaldev/kigaldevWeb/contents/content/blog/" in u for m, u in calls)
            assert any(m == "POST" and "api.brevo.com/v3/emailCampaigns" in u for m, u in calls)
            assert any(m == "POST" and "n8n.example.com/webhook/gmb-post" in u for m, u in calls)

            # Raw video upload security check: reject invalid extension, accept .mp4
            bad_up = client.post(
                "/api/v1/media/upload-raw",
                data={"project_id": pid, "reel_id": "reel-1"},
                files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
            )
            assert bad_up.status_code == 400

            good_up = client.post(
                "/api/v1/media/upload-raw",
                data={"project_id": pid, "reel_id": "reel-1"},
                files={"file": ("clip.mp4", b"\x00\x00\x00\x18ftypmp42", "video/mp4")},
            )
            assert good_up.status_code == 200, good_up.text
            assert good_up.json()["filename"].endswith(".mp4")

            # External master video upload (Claude Code / Codex) + file stream check
            ext_up = client.post(
                "/api/v1/media/upload-master",
                data={"project_id": pid, "reel_id": "reel-1", "source_tool": "claude_code"},
                files={"file": ("reel-edited.mp4", b"\x00\x00\x00\x18ftypmp42", "video/mp4")},
            )
            assert ext_up.status_code == 200, ext_up.text
            ext_data = ext_up.json()
            assert ext_data["source_tool"] == "claude_code"
            assert ext_data["stream_url"].startswith("/api/v1/media/file/")
            stream_res = client.get(ext_data["stream_url"])
            assert stream_res.status_code == 200
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_anti_slop_smart_trim_and_gemini_thinking_budget() -> None:
    # 1. _smart_trim never cuts mid-word or ends in a dangling Spanish preposition
    long_text = (
        "Uso de inteligencia artificial en empresas españolas para el ahorro de tiempo en "
        "departamentos comerciales y operativos sin complicaciones innecesarias."
    )
    trimmed = _smart_trim(long_text, 62)
    assert len(trimmed) <= 62
    last_word = trimmed.split()[-1].lower().strip(".,;:")
    assert last_word not in {"de", "en", "para", "el", "la", "y", "con"}

    # 2. detect_ai_slop catches Spanish AI clichés and _humanize_spanish_text cleans them
    sloppy = (
        "En el dinámico mundo actual, sin lugar a dudas es fundamental que "
        "lleva tu negocio al siguiente nivel con soluciones innovadoras."
    )
    assert len(detect_ai_slop(sloppy)) >= 4
    cleaned = _humanize_spanish_text(sloppy, strip_markdown=True)
    assert detect_ai_slop(cleaned) == []

    # 3. invoke_gemini_json disables thinkingBudget on gemini-2.5 models so output never truncates
    captured_payload: dict[str, object] = {}

    async def fake_gemini_post(self, url, **kwargs):
        captured_payload.update(kwargs.get("json") or {})
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": '{"ok": true, "hook": "Dato real sin cortes."}'}]}}
                ]
            },
            request=httpx.Request("POST", url),
        )

    import asyncio

    with patch.object(httpx.AsyncClient, "post", new=fake_gemini_post):
        out = asyncio.run(
            invoke_gemini_json(
                api_key="test-key",
                system_prompt="Eres editor.",
                user_prompt="Dame JSON.",
                model="gemini-2.5-flash",
            )
        )
    assert out and out["ok"] is True
    gen_cfg = captured_payload.get("generationConfig", {})
    assert isinstance(gen_cfg, dict)
    assert gen_cfg.get("maxOutputTokens", 0) >= 8192
    assert gen_cfg.get("thinkingConfig") == {"thinkingBudget": 0}


def test_all_eight_steps_zero_slop_and_clean_endings_long_headline() -> None:
    dangling = {"de", "del", "en", "para", "el", "la", "y", "con", "por", "sin", "al"}
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/projects",
            json={
                "working_title": (
                    "Uso de inteligencia artificial en empresas españolas: el 70% de las grandes "
                    "compañías ya la emplea frente al 30%-35% de las pymes"
                ),
                "target_duration": "STANDARD_SHORT",
                "conversion_goal": "EMAIL_LEAD_CAPTURE",
                "tam_classification": "CORE_80",
                "impact": 9.0,
                "confidence": 8.5,
                "ease": 8.5,
                "target_platforms": ["LinkedIn", "Instagram"],
                "auto_generate_script": False,
            },
        )
        assert resp.status_code == 201, resp.text
        pid = resp.json()["id"]
        try:
            for step in ("article", "linkedin", "reels", "carousel", "email", "stories", "gmb", "twitter"):
                gen = client.post(
                    f"/api/v1/projects/{pid}/campaign-kit/generate",
                    json={
                        "step": step,
                        "reel_count": 3,
                        "story_count": 4,
                        "slide_count": 7,
                        "twitter_mode": "thread",
                        "thread_count": 3,
                    },
                )
                assert gen.status_code == 200, f"Step {step} failed: {gen.text}"

            kit = client.get(f"/api/v1/projects/{pid}/campaign-kit").json()
            art = kit["article_payload"]
            assert art["seo_score"]["checks"]["anti_slop_ok"] is True
            assert detect_ai_slop(art["body_markdown"]) == []

            li = kit["linkedin_payload"]
            assert detect_ai_slop(li["hook"] + "\n" + li["post_body"]) == []
            assert li["hook"].split()[-1].lower().strip(".,;:") not in dangling

            for r in kit["reels_payload"]:
                assert len(r["blocks"]) >= 4
                assert len(r["youtube_shorts_title"]) <= 60
                assert detect_ai_slop(r["hook_0_3s"] + "\n" + r["instagram_caption"]) == []

            car = kit["carousel_payload"]
            assert len(car["slides"]) == 7
            assert detect_ai_slop(car["caption"]) == []
            for s in car["slides"]:
                assert s["headline"].split()[-1].lower().strip(".,;:") not in dangling

            em = kit["email_payload"]
            assert all(len(sub) <= 55 for sub in em["subject_options"])
            assert detect_ai_slop(em["body_markdown"]) == []

            sts = kit["stories_payload"]
            assert sts[0]["poll_question"].split()[-1].lower().strip(".,;:?¿") not in dangling
            assert detect_ai_slop("\n".join(s["on_screen_text"] for s in sts)) == []

            gmb = kit["gmb_payload"]
            assert len(gmb["summary_text"]) <= 1500
            assert detect_ai_slop(gmb["summary_text"]) == []

            tw = kit["twitter_payload"]
            assert len(tw["tweets"]) == 3
            assert all(len(t) <= 280 for t in tw["tweets"])
            assert detect_ai_slop("\n".join(tw["tweets"])) == []
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_campaign_publish_tracking_and_results_analytics() -> None:
    with TestClient(app) as client:
        pid, _ = _create_sample_project(client)
        try:
            # Generate Step 1 so article_url/title exist
            assert (
                client.post(f"/api/v1/projects/{pid}/campaign-kit/generate", json={"step": "article"}).status_code
                == 200
            )

            # Mark article, linkedin and gmb as published via PUT /campaign-kit
            upd = client.put(
                f"/api/v1/projects/{pid}/campaign-kit",
                json={
                    "published_channels": {
                        "article": {
                            "published": True,
                            "published_url": "https://kigaldev.com/recursos/como-automatizar-el-onboarding-de-clientes",
                        },
                        "linkedin": {
                            "published": True,
                            "published_url": "https://www.linkedin.com/feed/update/urn:li:activity:123456/",
                        },
                        "gmb": {
                            "published": True,
                            "published_url": "https://maps.google.com/?cid=999",
                        },
                    }
                },
            )
            assert upd.status_code == 200, upd.text
            kit_data = upd.json()
            assert kit_data["article_status"] == "PUBLISHED"
            assert kit_data["published_channels"]["linkedin"]["published"] is True

            # Record real metrics (including web_clicks and leads)
            snap = client.post(
                "/api/v1/analytics/snapshots/manual",
                json={
                    "project_id": pid,
                    "channel": "LinkedIn",
                    "canonical_url": "https://www.linkedin.com/feed/update/urn:li:activity:123456/",
                    "window_type": "7d",
                    "view_count": 1200,
                    "likes": 44,
                    "comments": 9,
                    "shares": 14,
                    "web_clicks": 85,
                    "leads": 3,
                },
            )
            assert snap.status_code == 200, snap.text
            assert snap.json()["web_clicks"] == 85
            assert snap.json()["leads"] == 3

            ov = client.get("/api/v1/analytics/overview")
            assert ov.status_code == 200, ov.text
            overview = ov.json()

            summaries = [s for s in overview.get("campaign_summaries", []) if s["project_id"] == pid]
            assert len(summaries) == 1
            summary = summaries[0]
            assert summary["published_steps_count"] >= 3
            assert summary["total_views"] >= 1200
            assert summary["total_clicks"] >= 85
            assert summary["total_leads"] >= 3
            assert summary["total_interactions"] >= 67

            proj_posts = [p for p in overview.get("published_posts", []) if p["project_id"] == pid]
            channels = {p["channel"] for p in proj_posts}
            assert "LinkedIn" in channels
            assert "Blog Web" in channels
            assert "Google Business" in channels
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_campaign_idea_study_and_skipped_channel_tracking() -> None:
    with TestClient(app) as client:
        pid, _ = _create_sample_project(client)
        try:
            study_resp = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/study",
                json={
                    "working_title": "Cómo automatizar el onboarding de clientes en pymes sin frenar al equipo",
                    "context_notes": "Notas iniciales del caso real con tiempos medidos en pymes.",
                    "run_web_research": False,
                },
            )
            assert study_resp.status_code == 200, study_resp.text
            data = study_resp.json()
            study = data["idea_study"]
            assert study["thesis"]
            assert study["keyword"]
            assert study["aeo_question"]
            assert len(study["audience_pain_points"]) >= 2
            assert len(study["key_takeaways"]) >= 3
            assert len(study["reel_angles"]) == 3
            assert study["target_site"] in ("kikegallego", "kigaldev")
            assert "Notas iniciales del caso real" in data["context_notes"]
            assert data["kit"]["article_payload"]["idea_study"]["thesis"] == study["thesis"]

            upd = client.put(
                f"/api/v1/projects/{pid}/campaign-kit",
                json={
                    "published_channels": {
                        "linkedin": {
                            "published": True,
                            "published_url": "https://linkedin.com/posts/123",
                        },
                        "gmb": {
                            "published": False,
                            "skipped": True,
                        },
                    }
                },
            )
            assert upd.status_code == 200, upd.text
            pub_channels = upd.json()["published_channels"]
            assert pub_channels["linkedin"]["published"] is True
            assert pub_channels["linkedin"]["skipped"] is False
            assert pub_channels["gmb"]["published"] is False
            assert pub_channels["gmb"]["skipped"] is True

            ov = client.get("/api/v1/analytics/overview")
            assert ov.status_code == 200, ov.text
            overview = ov.json()
            proj_posts = [p for p in overview.get("published_posts", []) if p["project_id"] == pid]
            channels = {p["channel"] for p in proj_posts}
            assert "LinkedIn" in channels
            assert "Google Business" not in channels
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_analytics_connection_indicators_and_published_link_update() -> None:
    with TestClient(app) as client:
        pid, _ = _create_sample_project(client)
        try:
            upd = client.put(
                f"/api/v1/projects/{pid}/campaign-kit",
                json={
                    "published_channels": {
                        "linkedin": {
                            "published": True,
                            "published_url": "https://www.linkedin.com/posts/demo-ok",
                        },
                        "twitter": {
                            "published": True,
                            "published_url": "",
                        },
                    }
                },
            )
            assert upd.status_code == 200, upd.text

            ov1 = client.get("/api/v1/analytics/overview")
            assert ov1.status_code == 200, ov1.text
            posts1 = {
                p["channel"]: p
                for p in ov1.json().get("published_posts", [])
                if p["project_id"] == pid
            }
            assert posts1["LinkedIn"]["missing_url"] is False
            assert posts1["LinkedIn"]["results_tool_label"] == "LinkedIn Analytics"
            assert posts1["LinkedIn"]["step_id"] == "linkedin"

            assert posts1["X / Twitter"]["missing_url"] is True
            assert posts1["X / Twitter"]["can_auto_fetch_metrics"] is False
            assert posts1["X / Twitter"]["results_tool_label"] == "X Analytics"
            assert posts1["X / Twitter"]["results_tool_url"] == "https://analytics.x.com/"

            link_resp = client.patch(
                "/api/v1/analytics/published-link",
                json={
                    "project_id": pid,
                    "channel": "X / Twitter",
                    "canonical_url": "https://x.com/kikegallego/status/123456789",
                },
            )
            assert link_resp.status_code == 200, link_resp.text
            assert link_resp.json()["canonical_url"] == "https://x.com/kikegallego/status/123456789"

            ov2 = client.get("/api/v1/analytics/overview")
            assert ov2.status_code == 200
            posts2 = {
                p["channel"]: p
                for p in ov2.json().get("published_posts", [])
                if p["project_id"] == pid
            }
            assert posts2["X / Twitter"]["missing_url"] is False
            assert posts2["X / Twitter"]["canonical_url"] == "https://x.com/kikegallego/status/123456789"

            kit_get = client.get(f"/api/v1/projects/{pid}/campaign-kit")
            assert kit_get.status_code == 200
            assert (
                kit_get.json()["published_channels"]["twitter"]["published_url"]
                == "https://x.com/kikegallego/status/123456789"
            )
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_study_idea_adapts_to_kikegallego_kigaldev_and_both() -> None:
    with TestClient(app) as client:
        pid, _ = _create_sample_project(client)
        try:
            r_kike = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/study",
                json={"target_site": "kikegallego"},
            )
            assert r_kike.status_code == 200, r_kike.text
            d_kike = r_kike.json()
            assert d_kike["idea_study"]["target_site"] == "kikegallego"
            assert "kikegallego.com" in d_kike["kit"]["article_url"]

            r_kdev = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/study",
                json={"target_site": "kigaldev"},
            )
            assert r_kdev.status_code == 200, r_kdev.text
            d_kdev = r_kdev.json()
            assert d_kdev["idea_study"]["target_site"] == "kigaldev"
            assert "kigaldev.com" in d_kdev["kit"]["article_url"]

            r_both = client.post(
                f"/api/v1/projects/{pid}/campaign-kit/study",
                json={"target_site": "both"},
            )
            assert r_both.status_code == 200, r_both.text
            d_both = r_both.json()
            assert d_both["idea_study"]["target_site"] == "both"
            assert "kikegallego" in (d_both["idea_study"].get("dual_angles") or {})
            assert "kigaldev" in (d_both["idea_study"].get("dual_angles") or {})
            assert "kikegallego.com" in (d_both["kit"]["article_payload"].get("secondary_article_url") or "")
        finally:
            client.delete(f"/api/v1/projects/{pid}")


def test_manual_idea_save_update_and_retrieve() -> None:
    with TestClient(app) as client:
        pid = None
        try:
            create_resp = client.post(
                "/api/v1/projects",
                json={
                    "working_title": "Lo que le vale a tu vecino puede que no te valga a ti",
                    "context_notes": "Artículos ya publicados en ambas webs.",
                    "source_origin": "manual",
                    "target_duration": "STANDARD_SHORT",
                    "conversion_goal": "EMAIL_LEAD_CAPTURE",
                    "tam_classification": "CORE_80",
                    "impact": 8.5,
                    "confidence": 8.0,
                    "ease": 8.0,
                    "target_platforms": ["LinkedIn", "Instagram", "YouTube", "TikTok", "X"],
                },
            )
            assert create_resp.status_code == 201, create_resp.text
            created = create_resp.json()
            pid = created["id"]
            assert created["source_origin"] == "manual"
            assert created["working_title"] == "Lo que le vale a tu vecino puede que no te valga a ti"

            patch_resp = client.patch(
                f"/api/v1/projects/{pid}",
                json={
                    "working_title": "Lo que le vale a tu vecino puede que no te valga a ti (Pyme)",
                    "context_notes": "Actualizado con enlaces en kikegallego.com y kigaldev.com.",
                },
            )
            assert patch_resp.status_code == 200, patch_resp.text
            patched = patch_resp.json()
            assert patched["working_title"] == "Lo que le vale a tu vecino puede que no te valga a ti (Pyme)"
            assert "kikegallego.com" in (patched.get("context_notes") or "")

            list_resp = client.get("/api/v1/projects")
            assert list_resp.status_code == 200
            matched = [p for p in list_resp.json() if p["id"] == pid]
            assert len(matched) == 1
            assert matched[0]["source_origin"] == "manual"
            assert matched[0]["working_title"] == "Lo que le vale a tu vecino puede que no te valga a ti (Pyme)"
        finally:
            if pid:
                client.delete(f"/api/v1/projects/{pid}")
