"""FastAPI Application Entrypoint for Autonomous Content Engine Web."""

from __future__ import annotations

import asyncio
import contextlib
from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_v1_router
from app.api.ws import broadcaster
from app.core.auth import StudioAuthAndSecurityMiddleware, verify_ws_auth
from app.core.config import get_settings
from app.db.session import AsyncSessionLocal, engine, init_db
from app.services.publishing_scheduler import scheduler_background_loop
from app.services.seed import seed_initial_data
from app.services.skill_llm_router import get_llm_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        await init_db()
        async with AsyncSessionLocal() as db:
            await seed_initial_data(db)
            await get_llm_router().sync_from_db(db)
    except Exception as exc:
        import logging
        logging.getLogger("uvicorn.error").warning("DB init deferred/failed on cold-start: %s", exc)

    scheduler_task: asyncio.Task[None] | None = None
    if not os.environ.get("PYTEST_CURRENT_TEST") and not os.environ.get("VERCEL"):
        scheduler_task = asyncio.create_task(scheduler_background_loop(60))
    try:
        yield
    finally:
        if scheduler_task is not None:
            scheduler_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await scheduler_task
        await engine.dispose()


settings = get_settings()
_is_prod = settings.app_env.lower() == "production"
app = FastAPI(
    title=settings.app_name,
    version="2.0.0",
    description="Autonomous Content Engine Web API — Multi-Agent Content OS with Temporal, FFmpeg/Whisper & HITL Security",
    lifespan=lifespan,
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    openapi_url=None if _is_prod else "/openapi.json",
)

# Register auth/security middleware first so CORSMiddleware (added after) wraps it outermost in Starlette LIFO order.
app.add_middleware(StudioAuthAndSecurityMiddleware)

_cors_origins = [origin.strip() for origin in settings.cors_allowed_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=settings.cors_allowed_origin_regex or None,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Studio-Api-Key", "X-Webhook-Secret"],
)

app.include_router(api_v1_router, prefix=settings.api_v1_prefix)


@app.get("/health")
@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.app_name, "version": "2.0.0"}


@app.websocket("/ws/events")
async def websocket_events(websocket: WebSocket) -> None:
    if not verify_ws_auth(websocket):
        await websocket.close(code=1008)
        return
    await broadcaster.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        broadcaster.disconnect(websocket)
