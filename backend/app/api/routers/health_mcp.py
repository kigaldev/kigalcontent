"""Healthcheck & MCP governance router."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from app.core.security import get_permissions_summary
from app.services.domain_engines import DURATION_SPECS
from app.services.mcp_hub import MCPClientHub

router = APIRouter()


@router.get("/health")
async def api_v1_health() -> dict[str, str]:
    return {"status": "ok", "service": "KigalContent Studio API", "version": "3.0.0"}


@router.get("/mcp/healthcheck")
async def mcp_healthcheck() -> dict[str, Any]:
    hub = MCPClientHub()
    return {
        "mcp": hub.healthcheck(),
        "permissions_matrix": get_permissions_summary(),
        "duration_specs": {k.value: v for k, v in DURATION_SPECS.items()},
    }


@router.post("/mcp/jsonrpc-preview")
async def mcp_jsonrpc_preview(server_name: str, tool_name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    hub = MCPClientHub()
    try:
        return hub.build_jsonrpc_call(server_name, tool_name, arguments)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
