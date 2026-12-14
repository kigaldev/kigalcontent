"""Media Pipeline, S3 Multipart & Google Drive Ingestion router."""

from __future__ import annotations

import asyncio
import re
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import record_audit
from app.api.ws import broadcaster
from app.core.config import get_settings
from app.core.url_safety import ensure_path_within, sanitize_upstream_error
from app.db.session import get_db
from app.models.entities import ContentProject, Script, VideoAsset
from app.schemas.contracts import (
    FSMState,
    GoogleDriveFileItem,
    GoogleDriveImportRequest,
    GoogleDriveScanRequest,
    GoogleDriveScanResponse,
    MediaProcessRequest,
    MediaQCReport,
    S3MultipartInitRequest,
    S3MultipartInitResponse,
)
from app.services.google_drive import GoogleDriveService
from app.services.storage_s3 import ObjectStorageService
from app.workers.media_pipeline import run_full_media_pipeline

router = APIRouter()


@router.post("/media/s3/multipart-init", response_model=S3MultipartInitResponse)
async def init_s3_multipart(body: S3MultipartInitRequest) -> S3MultipartInitResponse:
    storage = ObjectStorageService()
    res = await asyncio.to_thread(
        storage.initiate_multipart_upload,
        project_id=str(body.project_id),
        filename=body.filename,
        content_type=body.content_type,
        part_count=body.part_count,
    )
    return S3MultipartInitResponse(**res)


@router.post("/media/process", response_model=MediaQCReport)
async def process_media_endpoint(
    body: MediaProcessRequest,
    db: AsyncSession = Depends(get_db),
) -> MediaQCReport:
    project = (await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    script = (
        await db.execute(
            select(Script).where(Script.project_id == project.id).order_by(desc(Script.script_version)).limit(1)
        )
    ).scalar_one_or_none()
    script_hint = None
    if script and script.two_column_blocks:
        script_hint = " ".join(b.get("audio_voiceover", "") for b in script.two_column_blocks[:2]).strip()

    settings = get_settings()
    try:
        report = await asyncio.to_thread(
            run_full_media_pipeline,
            project_id=str(project.id),
            raw_media_url=body.raw_media_url,
            script_text_hint=script_hint,
            silence_noise_db=body.silence_noise_db,
            min_silence_duration_sec=body.min_silence_duration_sec,
            target_lufs=body.target_lufs,
            subtitle_y_percent=body.subtitle_y_percent,
            generate_demo_source_if_missing=body.generate_demo_source_if_missing,
            target_platform_signature=body.target_platform_signature,
            allowed_root=settings.media_workspace_dir / "raw",
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail="No se encuentra el vídeo original. Súbelo o indica una ruta válida antes de procesarlo.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    asset = VideoAsset(
        project_id=project.id,
        raw_media_url=report.raw_media_url,
        master_media_url=report.master_media_url,
        thumbnail_a_url=report.thumbnail_a_url,
        thumbnail_b_url=report.thumbnail_b_url,
        probe_metadata={
            "resolution": report.resolution,
            "fps": report.fps,
            "target_platform_signature": body.target_platform_signature,
        },
        transcription_json=[w.model_dump(mode="json") for w in report.transcription_words],
        silence_segments_json=report.silence_intervals,
        silences_trimmed=report.silences_trimmed,
        measured_lufs=report.measured_lufs,
        true_peak_dbfs=report.true_peak_dbfs,
        ass_subtitles=report.ass_subtitles_preview,
        qc_passed=report.qc_passed,
        qc_report={
            "ebu_r128": "PASS" if report.lufs_within_ebu_r128 else "FAIL",
            "measured_lufs": report.measured_lufs,
            "true_peak_dbfs": report.true_peak_dbfs,
            "silences_trimmed": report.silences_trimmed,
            "native_signature_profile": report.native_signature_profile,
        },
    )
    db.add(asset)
    if project.current_state == FSMState.HITL_PENDING_PRODUCTION.value and report.qc_passed:
        project.current_state = FSMState.PRODUCED_VALIDATED.value

    await record_audit(
        db=db,
        workspace_id=project.workspace_id,
        project_id=project.id,
        action_type="MEDIA_PIPELINE_QC_COMPLETE",
        agent_or_user_id="PostproducerEditor",
        security_tier=1,
        operation_status="SUCCESS" if report.qc_passed else "WARNING",
        payload={"measured_lufs": report.measured_lufs, "silences_trimmed": report.silences_trimmed},
    )
    await db.commit()
    await db.refresh(asset)
    report.video_asset_id = asset.id

    await broadcaster.broadcast(
        "MEDIA_QC_COMPLETED",
        {
            "project_id": str(project.id),
            "measured_lufs": report.measured_lufs,
            "silences_trimmed": report.silences_trimmed,
            "qc_passed": report.qc_passed,
        },
    )
    return report


@router.get("/media/{project_id}/master-file")
async def download_master_media(project_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    asset = (
        await db.execute(
            select(VideoAsset).where(VideoAsset.project_id == project_id).order_by(desc(VideoAsset.created_at)).limit(1)
        )
    ).scalar_one_or_none()
    if not asset or not asset.master_media_url:
        raise HTTPException(status_code=404, detail="Master media not found.")
    settings = get_settings()
    try:
        safe_path = ensure_path_within(Path(asset.master_media_url), settings.media_workspace_dir)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Invalid media asset path.") from exc
    if not safe_path.exists():
        raise HTTPException(status_code=404, detail="Master file is stored in remote S3/R2 bucket.")
    return FileResponse(safe_path, media_type="video/mp4", filename=safe_path.name)


@router.post("/media/google-drive/scan", response_model=GoogleDriveScanResponse)
async def scan_google_drive_folder(body: GoogleDriveScanRequest) -> GoogleDriveScanResponse:
    """Scan a shared Google Drive folder for available video files."""
    service = GoogleDriveService()
    try:
        folder_id = service.extract_resource_id(body.folder_url_or_id)
        files = await service.list_folder_videos(body.folder_url_or_id)
        return GoogleDriveScanResponse(
            folder_id=folder_id,
            files=[GoogleDriveFileItem(**f) for f in files],
        )
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Error al escanear carpeta de Google Drive: {sanitize_upstream_error(exc)}",
        ) from exc


@router.post("/media/google-drive/import", response_model=MediaQCReport)
async def import_video_from_google_drive(
    body: GoogleDriveImportRequest,
    db: AsyncSession = Depends(get_db),
) -> MediaQCReport:
    """Download video from Google Drive and run deterministic FFmpeg/Whisper pipeline."""
    proj = (
        await db.execute(select(ContentProject).where(ContentProject.id == body.project_id))
    ).scalar_one_or_none()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found.")

    settings = get_settings()
    service = GoogleDriveService()
    try:
        local_path = await service.download_file_to_workspace(body.file_url_or_id)
        report = await asyncio.to_thread(
            run_full_media_pipeline,
            project_id=str(proj.id),
            raw_media_url=str(local_path),
            script_text_hint=body.script_text_hint,
            generate_demo_source_if_missing=False,
            allowed_root=settings.media_workspace_dir / "raw",
        )

        asset = (
            await db.execute(select(VideoAsset).where(VideoAsset.project_id == proj.id))
        ).scalar_one_or_none()
        if not asset:
            asset = VideoAsset(
                project_id=proj.id,
                raw_media_url=str(local_path),
                master_media_url=report.master_media_url,
                qc_passed=report.qc_passed,
                qc_report=report.model_dump(mode="json"),
            )
            db.add(asset)
        else:
            asset.raw_media_url = str(local_path)
            asset.master_media_url = report.master_media_url
            asset.qc_passed = report.qc_passed
            asset.qc_report = report.model_dump(mode="json")

        proj.current_state = FSMState.PRODUCED_VALIDATED.value
        await db.commit()

        await broadcaster.broadcast(
            "MEDIA_IMPORTED_FROM_GDRIVE",
            {
                "project_id": str(proj.id),
                "resolution": report.resolution,
                "measured_lufs": report.measured_lufs,
                "silences_trimmed": report.silences_trimmed,
            },
        )
        return report
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=sanitize_upstream_error(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Fallo en la importación y procesamiento de video desde Google Drive: {sanitize_upstream_error(exc)}",
        ) from exc


_ALLOWED_VIDEO_EXTS = {".mp4", ".mov", ".webm", ".mkv", ".m4v"}
_MAX_RAW_VIDEO_BYTES = 500 * 1024 * 1024


async def _save_uploaded_video(
    *,
    dest_dir: Path,
    parsed_pid: uuid.UUID,
    reel_id: str,
    file: UploadFile,
    suffix_tag: str = "",
) -> tuple[Path, str, int]:
    """Validate and stream an uploaded video file safely into dest_dir."""
    orig_name = Path(file.filename or "video.mp4").name
    ext = Path(orig_name).suffix.lower()
    if ext not in _ALLOWED_VIDEO_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Formato no permitido ({ext or 'desconocido'}). Usa MP4, MOV, WEBM o MKV.",
        )

    resolved_dir = dest_dir.resolve()
    resolved_dir.mkdir(parents=True, exist_ok=True)
    safe_reel = re.sub(r"[^a-zA-Z0-9_-]", "", reel_id)[:24] or "reel-1"
    safe_tag = re.sub(r"[^a-zA-Z0-9_-]", "", suffix_tag)[:16]
    tag_part = f"_{safe_tag}" if safe_tag else ""
    dest_name = f"{parsed_pid.hex[:8]}_{safe_reel}{tag_part}_{uuid.uuid4().hex[:6]}{ext}"
    dest_path = ensure_path_within(resolved_dir / dest_name, resolved_dir)

    total = 0
    chunk_size = 1024 * 1024
    try:
        with dest_path.open("wb") as out:
            while True:
                chunk = await file.read(chunk_size)
                if not chunk:
                    break
                total += len(chunk)
                if total > _MAX_RAW_VIDEO_BYTES:
                    out.close()
                    dest_path.unlink(missing_ok=True)
                    raise HTTPException(status_code=413, detail="El vídeo supera el límite de 500 MB.")
                out.write(chunk)
    finally:
        await file.close()
    return dest_path, dest_name, total


@router.post("/media/upload-raw")
async def upload_raw_video_endpoint(
    project_id: str = Form(...),
    reel_id: str = Form(default="reel-1"),
    file: UploadFile = File(...),
) -> dict[str, Any]:
    """Upload a raw recorded video directly into workspace/raw for FFmpeg/Whisper editing."""
    try:
        parsed_pid = uuid.UUID(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="project_id inválido.") from exc

    settings = get_settings()
    dest_path, dest_name, total = await _save_uploaded_video(
        dest_dir=settings.media_workspace_dir / "raw",
        parsed_pid=parsed_pid,
        reel_id=reel_id,
        file=file,
    )
    return {
        "raw_media_url": str(dest_path),
        "filename": dest_name,
        "size_bytes": total,
    }


@router.post("/media/upload-master")
async def upload_master_video_endpoint(
    project_id: str = Form(...),
    reel_id: str = Form(default="reel-1"),
    source_tool: str = Form(default="claude_code"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Upload an externally edited master video (Claude Code, Codex, etc.) into workspace/processed."""
    try:
        parsed_pid = uuid.UUID(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="project_id inválido.") from exc

    project = (
        await db.execute(select(ContentProject).where(ContentProject.id == parsed_pid))
    ).scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    clean_source = re.sub(r"[^a-zA-Z0-9_-]", "", source_tool)[:24] or "external"
    safe_reel = re.sub(r"[^a-zA-Z0-9_-]", "", reel_id)[:24] or "reel-1"
    settings = get_settings()
    dest_path, dest_name, total = await _save_uploaded_video(
        dest_dir=settings.media_workspace_dir / "processed",
        parsed_pid=parsed_pid,
        reel_id=safe_reel,
        file=file,
        suffix_tag=clean_source,
    )

    asset = VideoAsset(
        project_id=parsed_pid,
        raw_media_url=str(dest_path),
        master_media_url=str(dest_path),
        qc_passed=True,
        qc_report={
            "source": clean_source,
            "reel_id": safe_reel,
            "external_edit": True,
            "size_bytes": total,
        },
    )
    db.add(asset)
    if project.current_state in {
        FSMState.CAPTURED.value,
        FSMState.RESEARCHED_TRIAGED.value,
        FSMState.SCRIPTED_PACKAGED.value,
        FSMState.HITL_PENDING_PRODUCTION.value,
    }:
        project.current_state = FSMState.PRODUCED_VALIDATED.value
    await db.commit()

    return {
        "master_media_url": str(dest_path),
        "stream_url": f"/api/v1/media/file/{dest_name}",
        "filename": dest_name,
        "size_bytes": total,
        "source_tool": clean_source,
    }


@router.get("/media/file/{filename}")
async def serve_processed_media_file(filename: str):
    """Stream an edited master video stored inside media_workspace/processed."""
    clean_name = Path(filename).name
    if clean_name != filename:
        raise HTTPException(status_code=400, detail="Nombre de archivo inválido.")
    settings = get_settings()
    processed_dir = (settings.media_workspace_dir / "processed").resolve()
    try:
        safe_path = ensure_path_within(processed_dir / clean_name, processed_dir)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Ruta de archivo no permitida.") from exc
    if not safe_path.exists() or not safe_path.is_file():
        raise HTTPException(status_code=404, detail="Archivo de vídeo no encontrado.")
    return FileResponse(safe_path, media_type="video/mp4", filename=clean_name)
