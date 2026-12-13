"""External connectors for Email Newsletter (Brevo / Webhook) and Google Business Profile (GBP / Webhook)."""

from __future__ import annotations

from typing import Any

import httpx

from app.core.url_safety import sanitize_upstream_error, validate_safe_http_url


def _parse_email_config(person_urn: str, account_name: str | None) -> dict[str, str]:
    parts = [p.strip() for p in (person_urn or "").split("|")]
    list_id_or_url = parts[0] if len(parts) > 0 else ""
    sender_email = parts[1] if len(parts) > 1 else ""
    sender_name = (account_name or "Kike Gallego").strip()
    return {
        "list_id_or_url": list_id_or_url,
        "sender_email": sender_email,
        "sender_name": sender_name,
    }


async def send_brevo_email_campaign(
    *,
    api_key: str,
    person_urn: str,
    account_name: str | None,
    subject: str,
    preview_text: str,
    html_content: str,
    article_url: str,
    send_now: bool = False,
) -> dict[str, Any]:
    """Create (and optionally dispatch) an email campaign in Brevo API v3 or custom n8n webhook."""
    token = (api_key or "").strip()
    cfg = _parse_email_config(person_urn, account_name)
    target = cfg["list_id_or_url"]
    if not target:
        raise ValueError("Falta indicar la URL Webhook de n8n o el ID de lista de Brevo en Conexiones → Web, Email y Google.")

    if target.startswith(("http://", "https://")):
        validate_safe_http_url(target, allow_private_in_dev=True)
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if token and token != "n8n-webhook":
            headers["X-Webhook-Token"] = token
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                target,
                headers=headers,
                json={
                    "subject": subject,
                    "preview_text": preview_text,
                    "html_content": html_content,
                    "article_url": article_url,
                    "send_now": send_now,
                },
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"Webhook Email ({resp.status_code}): {sanitize_upstream_error(resp.text)}")
        return {
            "status": "SENT" if send_now else "DRAFT",
            "provider": "email_webhook",
            "campaign_id": None,
            "message": "Email enviado al flujo de automatización n8n correctamente.",
        }

    if not token:
        raise ValueError("Falta la API Key de Brevo en Ajustes → Conexiones → Web, Email y Google.")

    if not cfg["sender_email"]:
        raise ValueError("Indica el email remitente verificado en Brevo en Conexiones → Web, Email y Google.")
    try:
        list_id_int = int(target)
    except ValueError as exc:
        raise ValueError("El ID de lista de Brevo debe ser un número entero (ej. 3) o una URL https://.") from exc

    headers = {
        "api-key": token,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    payload = {
        "name": f"KigalContent · {subject[:70]}",
        "subject": subject,
        "previewText": preview_text,
        "sender": {"name": cfg["sender_name"], "email": cfg["sender_email"]},
        "type": "classic",
        "htmlContent": html_content,
        "recipients": {"listIds": [list_id_int]},
    }
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post("https://api.brevo.com/v3/emailCampaigns", headers=headers, json=payload)
        if resp.status_code not in (200, 201):
            raise RuntimeError(f"Brevo API ({resp.status_code}): {sanitize_upstream_error(resp.text)}")
        campaign_id = resp.json().get("id")
        if send_now and campaign_id:
            send_resp = await client.post(
                f"https://api.brevo.com/v3/emailCampaigns/{campaign_id}/sendNow",
                headers=headers,
            )
            if send_resp.status_code not in (200, 202, 204):
                raise RuntimeError(f"Brevo sendNow ({send_resp.status_code}): {sanitize_upstream_error(send_resp.text)}")
            return {
                "status": "SENT",
                "provider": "brevo",
                "campaign_id": str(campaign_id),
                "message": f"Campaña #{campaign_id} enviada a tu lista {list_id_int} en Brevo.",
            }
        return {
            "status": "DRAFT",
            "provider": "brevo",
            "campaign_id": str(campaign_id or ""),
            "message": f"Borrador #{campaign_id} creado en Brevo listo para revisar y enviar.",
        }


async def publish_gmb_update(
    *,
    token: str,
    person_urn: str,
    account_name: str | None,
    summary_text: str,
    article_url: str,
    cta_type: str = "LEARN_MORE",
) -> dict[str, Any]:
    """Publish a Google Business Profile localPost update via GBP API or webhook (n8n/Make)."""
    clean_token = (token or "").strip()
    target = (person_urn or "").strip()
    if not target:
        raise ValueError("Falta indicar la URL Webhook de n8n o el Location ID de Google Business.")

    summary = (summary_text or "").strip()[:1500]
    cta_payload = {"actionType": cta_type or "LEARN_MORE", "url": article_url} if article_url else None

    if target.startswith(("http://", "https://")):
        validate_safe_http_url(target, allow_private_in_dev=True)
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if clean_token and clean_token != "n8n-webhook":
            headers["X-Webhook-Token"] = clean_token
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                target,
                headers=headers,
                json={
                    "business_name": account_name or "Kigaldev",
                    "topicType": "STANDARD",
                    "summary": summary,
                    "callToAction": cta_payload,
                    "article_url": article_url,
                },
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"Webhook GMB ({resp.status_code}): {sanitize_upstream_error(resp.text)}")
        return {
            "published": True,
            "provider": "gmb_webhook",
            "message": "Novedad enviada al flujo de Google My Business (n8n) correctamente.",
        }

    if not clean_token:
        raise ValueError("Falta configurar el Token OAuth de Google Business en Ajustes → Conexiones → Web, Email y Google.")

    loc_path = target.lstrip("/")
    if not loc_path.startswith("accounts/"):
        raise ValueError("El Location ID de Google Business debe tener formato accounts/{id}/locations/{id} o ser una URL https://.")

    body: dict[str, Any] = {
        "languageCode": "es",
        "topicType": "STANDARD",
        "summary": summary,
    }
    if cta_payload:
        body["callToAction"] = cta_payload

    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            f"https://mybusiness.googleapis.com/v4/{loc_path}/localPosts",
            headers={"Authorization": f"Bearer {clean_token}", "Content-Type": "application/json"},
            json=body,
        )
    if resp.status_code not in (200, 201):
        raise RuntimeError(f"Google Business API ({resp.status_code}): {sanitize_upstream_error(resp.text)}")
    return {
        "published": True,
        "provider": "google_business_api",
        "message": "Novedad publicada en tu ficha de Google My Business.",
    }
