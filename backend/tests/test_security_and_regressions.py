"""Targeted security hardening and P0 regression tests for KigalContent Studio."""

from __future__ import annotations

import base64
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient

if "DATABASE_URL" not in os.environ:
    _SEC_DB = Path(tempfile.gettempdir()) / "ace_test_suite.db"
    os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_SEC_DB.as_posix()}"

from app.core.config import get_settings
from app.core.crypto import decrypt_secret, encrypt_secret, mask_secret
from app.core.security import hash_token_for_audit
from app.core.url_safety import validate_safe_http_url
from app.main import app


class TestCryptoAndUrlSafety:
    def test_fernet_roundtrip_legacy_plaintext_and_masking(self) -> None:
        key = "unit-test-encryption-secret-32chars"
        plaintext = "sk-live-super-secret-token-9876"
        encrypted = encrypt_secret(plaintext, key_override=key)
        assert encrypted.startswith("enc:v1:")
        assert plaintext not in encrypted
        assert decrypt_secret(encrypted, key_override=key) == plaintext

        # Legacy unencrypted DB rows must continue to read cleanly
        assert decrypt_secret("legacy-plain-token", key_override=key) == "legacy-plain-token"

        assert mask_secret(plaintext) == "••••9876"
        assert mask_secret("ab") == "••••"
        assert mask_secret("") == ""

    def test_validate_safe_http_url_blocks_metadata_and_unsafe_schemes(self) -> None:
        for bad_url in (
            "http://169.254.169.254/latest/meta-data/",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "ftp://example.com/resource",
        ):
            with pytest.raises(ValueError):
                validate_safe_http_url(bad_url, allow_private_in_dev=True)

        assert validate_safe_http_url("https://example.com/reel/123") == "https://example.com/reel/123"


class TestSecurityHeadersAndCORS:
    def test_cors_rejects_evil_origin(self) -> None:
        with TestClient(app) as client:
            resp = client.options(
                "/api/v1/projects",
                headers={
                    "Origin": "https://evil.com",
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert resp.headers.get("access-control-allow-origin") != "https://evil.com"

    def test_studio_api_key_enforcement_when_configured(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("STUDIO_API_KEY", "test-studio-key-123456")
        get_settings.cache_clear()
        try:
            with TestClient(app) as client:
                # Health check stays public
                assert client.get("/api/v1/health").status_code == 200
                # Protected endpoints require header
                unauth = client.get("/api/v1/projects")
                assert unauth.status_code == 401

                auth = client.get(
                    "/api/v1/projects",
                    headers={"X-Studio-Api-Key": "test-studio-key-123456"},
                )
                assert auth.status_code == 200
        finally:
            monkeypatch.delenv("STUDIO_API_KEY", raising=False)
            get_settings.cache_clear()


class TestPublishingMediaAndCalendarSecurity:
    def test_upload_rejects_svg_html_and_spoofed_magic_bytes(self) -> None:
        with TestClient(app) as client:
            # 1. Disallowed SVG / HTML payload
            svg_b64 = base64.b64encode(b"<svg onload='alert(1)'></svg>").decode("ascii")
            r_svg = client.post(
                "/api/v1/publishing/media/upload",
                json={"filename": "xss.svg", "content_type": "image/svg+xml", "data_base64": svg_b64},
            )
            assert r_svg.status_code == 400

            html_b64 = base64.b64encode(b"<html><script>alert(1)</script></html>").decode("ascii")
            r_html = client.post(
                "/api/v1/publishing/media/upload",
                json={"filename": "fake.jpg", "content_type": "image/jpeg", "data_base64": html_b64},
            )
            assert r_html.status_code == 400

            # 2. Valid JPEG magic bytes succeed and serve with nosniff + sandbox CSP
            valid_jpeg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
            jpeg_b64 = base64.b64encode(valid_jpeg).decode("ascii")
            r_ok = client.post(
                "/api/v1/publishing/media/upload",
                json={"filename": "slide.jpg", "content_type": "image/jpeg", "data_base64": jpeg_b64},
            )
            assert r_ok.status_code == 200
            asset_id = r_ok.json()["id"]

            r_get = client.get(f"/api/v1/publishing/media/{asset_id}.jpg")
            assert r_get.status_code == 200
            assert r_get.headers.get("x-content-type-options") == "nosniff"
            assert "sandbox" in (r_get.headers.get("content-security-policy") or "").lower()

    def test_calendar_rejects_excessive_date_range(self) -> None:
        with TestClient(app) as client:
            r = client.get("/api/v1/publishing/calendar?start=2025-01-01&end=2027-01-01")
            assert r.status_code == 400


class TestP0RegressionsAndSSRFGuards:
    def test_delete_project_and_script_generate_and_audit_logs(self) -> None:
        with TestClient(app) as client:
            # Create project
            cr = client.post(
                "/api/v1/projects",
                json={
                    "working_title": "Prueba P0 Regresion Arquitectura",
                    "impact": 9.0,
                    "confidence": 8.5,
                    "ease": 8.5,
                    "auto_generate_script": False,
                },
            )
            assert cr.status_code == 201
            pid = cr.json()["id"]

            # P0 #2: POST /scripts/generate must use audio_voiceover / visual_direction without AttributeError
            sr = client.post(
                "/api/v1/scripts/generate",
                json={"project_id": pid, "duration_preset": "STANDARD_SHORT", "wpm_rate": 140},
            )
            assert sr.status_code == 200
            assert len(sr.json()["hook_variants"]) >= 1

            # Issue HITL token and verify audit log stores non-reversible sha256: hash + enforces limit <= 200
            hitl = client.post(
                "/api/v1/hitl/issue-token",
                json={"project_id": pid, "tier": 3, "action": "publish_all_channels", "actor": "creator"},
            )
            assert hitl.status_code == 200
            raw_token = hitl.json()["token"]

            assert client.get("/api/v1/audit-logs?limit=500").status_code == 422
            logs_r = client.get("/api/v1/audit-logs?limit=20")
            assert logs_r.status_code == 200
            matching = [row for row in logs_r.json() if row.get("project_id") == pid and row.get("hitl_token_id")]
            assert matching
            assert matching[0]["hitl_token_id"] == hash_token_for_audit(raw_token)
            assert raw_token not in str(matching[0]["hitl_token_id"])

            # P0 #1: DELETE /projects/{id} must broadcast cleanly without NameError
            dr = client.delete(f"/api/v1/projects/{pid}")
            assert dr.status_code == 200
            assert dr.json()["deleted"] is True

    def test_inspiration_validation_and_to_project_enums(self) -> None:
        with TestClient(app) as client:
            # Reject javascript: URLs
            bad = client.post(
                "/api/v1/inspiration",
                json={
                    "title": "Ref XSS",
                    "media_type": "reel_video",
                    "source_url": "javascript:alert(1)",
                },
            )
            assert bad.status_code == 400

            # Valid create + to-project conversion (P0 #4 valid enums)
            ok = client.post(
                "/api/v1/inspiration",
                json={
                    "title": "Reel Gancho Dinámico",
                    "media_type": "reel_video",
                    "source_url": "https://www.instagram.com/reel/CxyzTest123/",
                    "what_i_like": "Ritmo de cortes rápido",
                },
            )
            assert ok.status_code == 200
            ref_id = ok.json()["id"]

            conv = client.post(f"/api/v1/inspiration/{ref_id}/to-project")
            assert conv.status_code == 200
            proj_data = conv.json()
            assert proj_data["target_duration"] == "STANDARD_SHORT"
            assert proj_data["conversion_goal"] == "EMAIL_LEAD_CAPTURE"

            # Cleanup
            client.delete(f"/api/v1/projects/{proj_data['id']}")
            client.delete(f"/api/v1/inspiration/{ref_id}")

    def test_llm_test_connection_blocks_ssrf_and_does_not_leak_key_across_origins(self) -> None:
        captured_headers: list[dict[str, str]] = []

        async def fake_probe_get(self_client, url, headers=None, **kwargs):
            captured_headers.append(dict(headers or {}))
            req = httpx.Request("GET", url)
            return httpx.Response(200, json={"models": []}, request=req)

        with TestClient(app) as client:
            # 1. Blocked metadata URL must return 400
            blocked = client.post(
                "/api/v1/llm/test-connection",
                json={"provider": "ollama", "ollama_base_url": "http://169.254.169.254/latest"},
            )
            assert blocked.status_code == 400

            # 2. Configure stored ollama_api_key on origin A, then test origin B without specifying api_key
            upd = client.put(
                "/api/v1/llm/config",
                json={
                    "active_provider": "ollama",
                    "ollama_base_url": "https://ollama-a.example.com",
                    "ollama_api_key": "super-secret-ollama-key",
                },
            )
            assert upd.status_code == 200

            captured_headers.clear()
            with patch.object(httpx.AsyncClient, "get", new=fake_probe_get):
                probe_b = client.post(
                    "/api/v1/llm/test-connection",
                    json={"provider": "ollama", "ollama_base_url": "https://attacker-b.example.com"},
                )
                assert probe_b.status_code == 200
                assert captured_headers
                assert "Authorization" not in captured_headers[0]

    def test_filtered_social_drafts_and_text_only_direct_publish_transition(self) -> None:
        with TestClient(app) as client:
            cr = client.post(
                "/api/v1/projects",
                json={
                    "working_title": "Solo LinkedIn Sin Borradores Basura",
                    "target_platforms": ["LinkedIn"],
                    "content_format": "TEXT_ONLY",
                    "impact": 9.0,
                    "confidence": 8.5,
                    "ease": 8.5,
                    "auto_generate_script": True,
                },
            )
            assert cr.status_code == 201
            pid = cr.json()["id"]

            detail = client.get(f"/api/v1/projects/{pid}")
            assert detail.status_code == 200
            channels = [p["channel"] for p in detail.json()["social_posts"]]
            assert channels == ["LinkedIn"]

            # TEXT_ONLY skips video production columns cleanly
            tr = client.post(
                f"/api/v1/projects/{pid}/transition",
                json={"target_state": "HITL_PENDING_PUBLISH", "agent_or_user": "Creador"},
            )
            assert tr.status_code == 200
            assert tr.json()["current_state"] == "HITL_PENDING_PUBLISH"

            client.delete(f"/api/v1/projects/{pid}")

    def test_optimize_social_copy_across_platforms_deterministic_fallback(self) -> None:
        base_payload = {
            "title": "Cómo automatizar la creación de contenido con IA local en MiniPC",
            "body": "Paso 1: define tu guion maestro.",
            "context_notes": "Enfoque técnico práctico para pymes.",
            "blocks": [
                {
                    "section_label": "Gancho",
                    "audio_voiceover": "Si grabas sin guion maestro, pierdes 4 horas cada semana.",
                    "on_screen_text": "SISTEMA LOCAL",
                },
                {
                    "section_label": "Prueba",
                    "audio_voiceover": "Con un flujo local reduces un 60% el tiempo de edición.",
                    "on_screen_text": "-60% TIEMPO",
                },
            ],
            "keyword": "CHECK",
            "preferred_engine": "auto",
        }
        with TestClient(app) as client:
            for channel in ("YouTube", "Instagram", "TikTok", "X"):
                resp = client.post(
                    "/api/v1/social/optimize-copy",
                    json={**base_payload, "channel": channel},
                )
                assert resp.status_code == 200, f"{channel} failed: {resp.text}"
                data = resp.json()
                assert data["channel"] == channel
                assert data["post_body"].strip()
                # Ensure no giant multi-sentence niche hashtag blob is emitted
                for tag in data.get("hashtags", []):
                    assert len(tag) <= 32
                if channel == "X":
                    assert data["title"]
                    assert len(data["title"]) <= 280
                    tweets = [t.strip() for t in data["post_body"].split("---") if t.strip()]
                    assert len(tweets) >= 2
                    for tw in tweets:
                        assert len(tw) <= 280
