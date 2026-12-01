"""Fernet encryption-at-rest and safe secret masking helpers."""

from __future__ import annotations

import base64
import hashlib
import logging

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings

logger = logging.getLogger("app.security")

ENC_PREFIX = "enc:v1:"


def _build_fernet(key_override: str | None = None) -> Fernet | None:
    """Return a Fernet instance from configured or overridden key, or None if unconfigured."""
    raw_key = (
        key_override if key_override is not None else get_settings().credential_encryption_key
    ).strip()
    if not raw_key:
        return None

    if len(raw_key) == 44:
        try:
            return Fernet(raw_key.encode("ascii"))
        except Exception:
            pass

    derived = base64.urlsafe_b64encode(hashlib.sha256(raw_key.encode("utf-8")).digest())
    return Fernet(derived)


def encrypt_secret(plaintext: str, *, key_override: str | None = None) -> str:
    """Encrypt a secret using Fernet with 'enc:v1:' prefix when a key is configured."""
    if not plaintext:
        return plaintext
    if plaintext.startswith(ENC_PREFIX):
        return plaintext

    fernet = _build_fernet(key_override=key_override)
    if fernet is None:
        logger.warning("CREDENTIAL_ENCRYPTION_KEY is empty; storing secret without at-rest encryption.")
        return plaintext

    token = fernet.encrypt(plaintext.encode("utf-8")).decode("ascii")
    return f"{ENC_PREFIX}{token}"


def decrypt_secret(stored: str, *, key_override: str | None = None) -> str:
    """Decrypt an 'enc:v1:' secret or return legacy plaintext untouched."""
    if not stored:
        return ""
    if not stored.startswith(ENC_PREFIX):
        return stored

    ciphertext = stored[len(ENC_PREFIX) :]
    if not ciphertext:
        return ""

    fernet = _build_fernet(key_override=key_override)
    if fernet is None:
        raise ValueError("CREDENTIAL_ENCRYPTION_KEY is required to decrypt stored secret.")

    try:
        return fernet.decrypt(ciphertext.encode("ascii")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored secret: invalid key or corrupted ciphertext.") from exc


def mask_secret(token: str) -> str:
    """Mask a secret showing at most the last 4 characters."""
    if not token:
        return ""
    if len(token) <= 4:
        return "••••"
    return f"••••{token[-4:]}"
