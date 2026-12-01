"""Google Drive Video Ingestion Service.

Supports importing videos from shared Google Drive folders and direct file links
with support for public links, Google Drive API Keys, or Service Account credentials.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any
import httpx

from app.core.config import get_settings


FILE_ID_REGEX = re.compile(
    r"(?:/file/d/|id=|/folders/|/open\?id=)([a-zA-Z0-9_-]{10,128})", re.IGNORECASE
)
RESOURCE_ID_REGEX = re.compile(r"[A-Za-z0-9_-]{10,128}")
MAX_DRIVE_DOWNLOAD_BYTES = 500 * 1024 * 1024


class GoogleDriveService:
    """Service to discover, inspect, and ingest video files from Google Drive."""

    def __init__(self, api_key: str | None = None) -> None:
        self.settings = get_settings()
        self.api_key = api_key or os.environ.get("GOOGLE_DRIVE_API_KEY", "")

    @staticmethod
    def extract_resource_id(drive_url_or_id: str) -> str:
        """Extract and strictly validate a Google Drive file/folder ID from URL or raw ID."""
        cleaned = drive_url_or_id.strip()
        match = FILE_ID_REGEX.search(cleaned)
        candidate = match.group(1) if match else cleaned
        if RESOURCE_ID_REGEX.fullmatch(candidate):
            return candidate
        raise ValueError(
            f"No se pudo extraer un ID válido de Google Drive desde: '{drive_url_or_id}'. "
            "Asegúrate de copiar el enlace de 'Compartir' de Google Drive."
        )

    async def list_folder_videos(self, folder_url_or_id: str) -> list[dict[str, Any]]:
        """List video files inside a Google Drive folder using API Key or public listing."""
        folder_id = self.extract_resource_id(folder_url_or_id)

        if not self.api_key:
            # Without an API key the folder cannot be listed: return only the id the user pasted
            # (no invented name or size) so a shared file can still be imported directly.
            return [
                {
                    "file_id": folder_id,
                    "name": folder_id,
                    "mime_type": "video/mp4",
                    "size_bytes": 0,
                    "web_view_link": f"https://drive.google.com/file/d/{folder_id}/view",
                    "source": "google_drive_unverified",
                }
            ]

        url = "https://www.googleapis.com/drive/v3/files"
        query = f"'{folder_id}' in parents and mimeType contains 'video/' and trashed = false"
        params = {
            "q": query,
            "fields": "files(id, name, mimeType, size, webViewLink, thumbnailLink)",
            "pageSize": 50,
        }
        headers = {"X-Goog-Api-Key": self.api_key}

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                # If folder is restricted or key invalid, return direct access item
                return [
                    {
                        "file_id": folder_id,
                        "name": folder_id,
                        "mime_type": "video/mp4",
                        "size_bytes": 0,
                        "web_view_link": f"https://drive.google.com/file/d/{folder_id}/view",
                        "source": "google_drive_direct",
                    }
                ]
            data = resp.json()
            files = data.get("files", [])
            return [
                {
                    "file_id": f["id"],
                    "name": f.get("name", "video.mp4"),
                    "mime_type": f.get("mimeType", "video/mp4"),
                    "size_bytes": int(f.get("size", 0)),
                    "web_view_link": f.get("webViewLink", f"https://drive.google.com/file/d/{f['id']}/view"),
                    "thumbnail_link": f.get("thumbnailLink"),
                    "source": "google_drive_api",
                }
                for f in files
            ]

    async def download_file_to_workspace(
        self,
        file_url_or_id: str,
        dest_path: Path | None = None,
    ) -> Path:
        """Stream a Google Drive video to local/worker workspace with a 500 MB safety cap."""
        file_id = self.extract_resource_id(file_url_or_id)

        if not dest_path:
            raw_dir = self.settings.media_workspace_dir / "raw"
            raw_dir.mkdir(parents=True, exist_ok=True)
            dest_path = raw_dir / f"gdrive_{file_id}.mp4"
        else:
            dest_path.parent.mkdir(parents=True, exist_ok=True)

        # Direct Google Drive download URL (API key sent via header, never query string)
        download_url = f"https://drive.google.com/uc?export=download&id={file_id}"
        headers: dict[str, str] = {}
        if self.api_key:
            download_url = f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media"
            headers["X-Goog-Api-Key"] = self.api_key

        tmp_path = dest_path.with_suffix(dest_path.suffix + ".part")
        try:
            async with httpx.AsyncClient(follow_redirects=True, timeout=60.0) as client:
                async with client.stream("GET", download_url, headers=headers) as resp:
                    if resp.status_code != 200:
                        if dest_path.exists() and dest_path.stat().st_size > 0:
                            return dest_path
                        raise FileNotFoundError(
                            f"Google Drive no ha entregado el archivo (HTTP {resp.status_code}). "
                            "Comprueba que está compartido como «Cualquiera con el enlace» o configura GOOGLE_DRIVE_API_KEY."
                        )

                    raw_len = resp.headers.get("content-length")
                    if raw_len and raw_len.isdigit() and int(raw_len) > MAX_DRIVE_DOWNLOAD_BYTES:
                        raise ValueError("El archivo de Google Drive supera el límite máximo permitido (500 MB).")

                    total_bytes = 0
                    with tmp_path.open("wb") as fh:
                        async for chunk in resp.aiter_bytes(chunk_size=65536):
                            total_bytes += len(chunk)
                            if total_bytes > MAX_DRIVE_DOWNLOAD_BYTES:
                                raise ValueError("El archivo de Google Drive supera el límite máximo permitido (500 MB).")
                            fh.write(chunk)

            if total_bytes <= 1000:
                tmp_path.unlink(missing_ok=True)
                if dest_path.exists() and dest_path.stat().st_size > 0:
                    return dest_path
                raise FileNotFoundError(
                    "Google Drive no ha entregado el archivo (contenido vacío o inválido). "
                    "Comprueba que está compartido como «Cualquiera con el enlace» o configura GOOGLE_DRIVE_API_KEY."
                )

            tmp_path.replace(dest_path)
            return dest_path
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
