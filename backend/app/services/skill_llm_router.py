"""Hybrid Skill-Aware LLM Router: Loads canonical Skill markdowns + routes across Ollama (MiniPC), Anthropic Claude (Prompt Caching), OpenAI-compatible APIs, and deterministic fallback."""

from __future__ import annotations

import json
import logging
import os
import re
import time
from pathlib import Path
from typing import Any

import httpx

from app.core.config import get_settings
from app.schemas.contracts import (
    ABPackagingVariant,
    ConversionGoal,
    DurationPreset,
    HookCandidate,
    LLMConfigResponse,
    LLMConfigUpdateRequest,
    LLMProviderMode,
    LLMTestConnectionResponse,
    LoadedSkillAgentSpec,
    RecommendedLocalModel,
    TAMClassification,
    TwoColumnScriptBlock,
)
from app.services.domain_engines import (
    DURATION_SPECS,
    calculate_ice_and_hooks,
    compute_block_metrics,
    compute_deterministic_embedding,
    generate_parametric_script,
    get_cta_for_goal,
)

logger = logging.getLogger("ace.llm_router")

RECOMMENDED_LOCAL_MODELS: list[RecommendedLocalModel] = [
    RecommendedLocalModel(
        tier_ram="24GB",
        model_id="qwen3:14b",
        pull_command="ollama pull qwen3:14b",
        ram_usage_gb="~9.5 GB",
        role="Equilibrio ideal hoy: español natural, modo razonamiento y JSON estricto",
        spanish_quality="Excelente",
        recommended=True,
    ),
    RecommendedLocalModel(
        tier_ram="24GB",
        model_id="gemma3:12b",
        pull_command="ollama pull gemma3:12b",
        ram_usage_gb="~8.1 GB",
        role="Ultraligero y veloz para ganchos virales cortos y variantes A/B",
        spanish_quality="Muy Buena",
        recommended=False,
    ),
    RecommendedLocalModel(
        tier_ram="24GB",
        model_id="mistral-small3.1:24b",
        pull_command="ollama pull mistral-small3.1:24b",
        ram_usage_gb="~14.5 GB",
        role="Especialista en agentes y esquemas JSON sin roturas (justo en 24 GB)",
        spanish_quality="Muy Buena",
        recommended=False,
    ),
    RecommendedLocalModel(
        tier_ram="48GB",
        model_id="qwen3:32b",
        pull_command="ollama pull qwen3:32b",
        ram_usage_gb="~22.0 GB",
        role="Modelo estrella al ampliar a 48 GB: calidad narrativa nivel API comercial",
        spanish_quality="Sobresaliente",
        recommended=True,
    ),
    RecommendedLocalModel(
        tier_ram="48GB",
        model_id="mistral-small3.1:24b-instruct-2503-q8_0",
        pull_command="ollama pull mistral-small3.1:24b-instruct-2503-q8_0",
        ram_usage_gb="~25.0 GB",
        role="Fidelidad Q8 casi sin compresión para cumplir reglas estrictas de duración",
        spanish_quality="Excelente",
        recommended=False,
    ),
    RecommendedLocalModel(
        tier_ram="48GB",
        model_id="bge-m3",
        pull_command="ollama pull bge-m3",
        ram_usage_gb="~1.2 GB",
        role="Embeddings multilingües locales para la Bóveda de Ganchos (pgvector)",
        spanish_quality="Nativo",
        recommended=True,
    ),
]

AGENT_DEFINITIONS: list[tuple[str, str, str]] = [
    ("orchestrator", "agents/orchestrator.md", "Orquestador Maestro FSM y Reglas Globales"),
    ("researcher_strategist", "agents/researcher_strategist.md", "Investigador Empírico, ICE Scorer y Hook Vault"),
    ("director_scriptwriter", "agents/director_scriptwriter.md", "Director Audiovisual y Guionista 2 Columnas"),
    ("postproducer_editor", "agents/postproducer_editor.md", "Postproductor FFmpeg -14 LUFS y Whisper"),
    ("publisher_distributor", "agents/publisher_distributor.md", "Estratega de Copycrafting y Pre-vuelo Social"),
    ("analytics_experimenter", "agents/analytics_experimenter.md", "Auditor RMT-A y Watch Time Share"),
    ("visual_prompt_director", "skills_pack/visual_prompt_director.md", "Director de Arte Visual, Carruseles y Prompts IA"),
]

SKILL_PACK_MAP: dict[str, tuple[str, list[str]]] = {
    "researcher_strategist": (
        "skills_pack/ideation_radar_hooks.md",
        ["viral-hook-writer", "hooklab", "trend-spotter", "marketing-psychology"],
    ),
    "director_scriptwriter": (
        "skills_pack/script_reels_director.md",
        ["reel-scripter", "hooklab-scriptgen", "b-roll-shot-list", "humanizer"],
    ),
    "publisher_distributor": (
        "skills_pack/social_copy_multichannel.md",
        ["social-content", "caption-and-hashtags", "linkedin-thought-leadership", "copywriting", "humanizer"],
    ),
    "postproducer_editor": (
        "skills_pack/script_reels_director.md",
        ["reels-de-prueba", "on-screen-text-writer"],
    ),
    "orchestrator": (
        "skills_pack/dm_paid_ads_conversion.md",
        ["dm-script-writer", "paid-social-brief", "marketing-demand-acquisition"],
    ),
    "dm_ads": (
        "skills_pack/dm_paid_ads_conversion.md",
        ["dm-script-writer", "paid-social-brief", "marketing-demand-acquisition"],
    ),
    "analytics_experimenter": (
        "skills_pack/analytics_rmta_seo.md",
        ["analytics-readout", "social-analytics-report", "best-time-scheduler", "seo-optimizer"],
    ),
    "visual_prompt_director": (
        "skills_pack/visual_prompt_director.md",
        ["canvas-design", "design-taste", "carousel-builder", "viral-carousel", "cover-thumbnail-brief", "senior-prompt-engineer"],
    ),
}

VISUAL_DIRECTOR_SKILLS: list[str] = list(SKILL_PACK_MAP["visual_prompt_director"][1])

DEFAULT_VISUAL_NEGATIVE_PROMPT = (
    "blurry, deformed, watermark, gibberish text, cluttered, neon slop, stock photo cliché"
)

_FALLBACK_AGENT_MARKDOWN: dict[str, str] = {
    "visual_prompt_director": (
        "# Visual Prompt Director — KigalContent Studio\n\n"
        "Eres el Director de Arte Editorial, Diseñador de Carruseles Virales e Ingeniero Senior de Prompts Visuales "
        "de KigalContent Studio (`canvas-design`, `design-taste`, `carousel-builder`, `viral-carousel`, "
        "`cover-thumbnail-brief`, `senior-prompt-engineer`).\n\n"
        "## Identidad Visual Base\n"
        "- Paleta de estudio: fondo obsidiana profundo `#070B14`, acento primario cian eléctrico `#22D3EE` y contrapunto cálido ámbar `#F59E0B`.\n"
        "- Composición limpia con punto focal único, iluminación de estudio cinematográfica (chiaroscuro + rim light) y jerarquía editorial clara.\n"
        "- Para motores de difusión local (`z_image` / Z-Image-Turbo): redacta el prompt visual en inglés técnico rico en metáforas físicas, cámara, lente e iluminación, "
        "evitando estrictamente párrafos de texto incrustado (`no text overlays, no watermarks, no gibberish letters`).\n"
        "- Para motores multimodales con tipografía nativa (`nano_banana` Gemini, `gpt_images` GPT Image 1): diseña láminas editoriales / infográficas con titular corto en español y estética oscura de estudio.\n"
        "- En planes de carrusel (`carousel_plan`), estructura Slide 1 (`HOOK_COVER`), Slides 2..N-1 (`VALUE` / `PROOF` con conceptos únicos sin repetir prompts) y Slide N (`CTA`)."
    ),
}


class SkillPromptLoader:
    """Loads markdown instructions & templates from claude-content-engine-skill/."""

    def __init__(self, skill_dir: Path | None = None) -> None:
        self.skill_dir = skill_dir or get_settings().skill_base_dir

    def _read_markdown(self, relative_path: str) -> str:
        path = self.skill_dir / relative_path
        if path.exists():
            return path.read_text(encoding="utf-8")
        return ""

    def _read_design_md(self, max_chars: int = 3500) -> str:
        """Read repo-root DESIGN.md dynamically if present on disk."""
        candidates = [
            self.skill_dir.parent / "DESIGN.md",
            Path.cwd() / "DESIGN.md",
            Path.cwd().parent / "DESIGN.md",
        ]
        for path in candidates:
            if path.is_file():
                try:
                    raw = path.read_text(encoding="utf-8").strip()
                    return raw[:max_chars] if len(raw) > max_chars else raw
                except Exception:
                    return ""
        return ""

    def list_loaded_skills(self) -> list[LoadedSkillAgentSpec]:
        specs: list[LoadedSkillAgentSpec] = []
        for agent_id, rel_path, title in AGENT_DEFINITIONS:
            content = self._read_markdown(rel_path) or _FALLBACK_AGENT_MARKDOWN.get(agent_id, "")
            chars = len(content)
            specs.append(
                LoadedSkillAgentSpec(
                    agent_id=agent_id,
                    filename=rel_path,
                    title=title,
                    char_count=chars,
                    estimated_tokens=max(1, chars // 4),
                )
            )
        return specs

    def list_skill_packs(self) -> list[dict[str, Any]]:
        """List curated specialist skill packs mapped per agent/domain."""
        design_content = self._read_design_md(max_chars=5000)
        packs: list[dict[str, Any]] = []
        for agent_id, (pack_rel, skills_list) in SKILL_PACK_MAP.items():
            disk_content = self._read_markdown(pack_rel)
            effective = disk_content or _FALLBACK_AGENT_MARKDOWN.get(agent_id, "")
            packs.append(
                {
                    "agent_id": agent_id,
                    "pack_file": pack_rel,
                    "skills": list(skills_list),
                    "loaded_from_disk": bool(disk_content),
                    "char_count": len(effective),
                    "estimated_tokens": max(1, len(effective) // 4) if effective else 0,
                    "uses_design_md": agent_id == "visual_prompt_director",
                    "design_md_loaded": bool(design_content) if agent_id == "visual_prompt_director" else False,
                }
            )
        return packs

    def build_agent_system_prompt(
        self,
        agent_id: str,
        creator_profile: dict[str, Any] | None = None,
    ) -> str:
        """Assemble canonical system prompt combining Skill Markdown + Specialist Skill Pack + Creator Context."""
        skill_root = self._read_markdown("SKILL.md")
        agent_rel = next(
            (rel for aid, rel, _ in AGENT_DEFINITIONS if aid == agent_id),
            "agents/orchestrator.md",
        )
        agent_md = self._read_markdown(agent_rel) or _FALLBACK_AGENT_MARKDOWN.get(agent_id, "")
        profile = creator_profile or get_settings().load_creator_profile_file()

        context_summary = {
            "name": profile.get("name"),
            "niche": profile.get("niche"),
            "ideal_customer_profile": profile.get("ideal_customer_profile"),
            "project_context": profile.get("project_context"),
            "communication_style": profile.get("communication_style"),
            "visual_style": profile.get("visual_style"),
            "strategic_goals": profile.get("strategic_goals"),
            "active_conversion_goal": profile.get("active_conversion_goal"),
            "content_pillars": profile.get("content_pillars"),
        }

        sections = [
            "=== CANONICAL SKILL SPECIFICATION (AUTONOMOUS CONTENT ENGINE v2) ===",
            skill_root.strip(),
            f"=== AGENT ROLE INSTRUCTIONS ({agent_id}) ===",
            agent_md.strip(),
        ]

        pack_entry = SKILL_PACK_MAP.get(agent_id)
        if pack_entry:
            pack_rel, pack_skills = pack_entry
            pack_content = self._read_markdown(pack_rel).strip()
            if pack_content:
                sections.append(
                    f"### ACTIVE SPECIALIST SKILL PACK ({', '.join(pack_skills)})\n{pack_content}"
                )
            elif agent_id == "visual_prompt_director":
                fallback_pack = _FALLBACK_AGENT_MARKDOWN["visual_prompt_director"].strip()
                sections.append(
                    f"### ACTIVE SPECIALIST SKILL PACK ({', '.join(pack_skills)})\n{fallback_pack}"
                )

        if agent_id == "visual_prompt_director":
            design_md = self._read_design_md(max_chars=3500)
            if design_md:
                sections.append(f"### DESIGN SYSTEM VISUAL RULES (DESIGN.md)\n{design_md}")

        strict_req = (
            "Devuelve JSON válido estrictamente ajustado al esquema pedido. Mantén titulares y notas editoriales en español natural alineado con el creador, y redacta los prompts de generación de imagen en el formato técnico indicado para el motor activo."
            if agent_id == "visual_prompt_director"
            else "Responde siempre en español natural alineado con el estilo de comunicación del creador y devuelve JSON válido estrictamente ajustado al esquema pedido."
        )

        sections.extend(
            [
                "=== CREATOR CONTEXT ENGINE (ACTIVE PROFILE) ===",
                json.dumps(context_summary, ensure_ascii=False, indent=2),
                "=== STRICT OUTPUT REQUIREMENT ===",
                strict_req,
            ]
        )
        return "\n\n".join(s for s in sections if s)


def _extract_json_object(raw_text: str) -> dict[str, Any] | None:
    """Robustly extract JSON from LLM output (handles markdown fences or <think> tags)."""
    cleaned = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL).strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(0)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


class HybridLLMRouter:
    """Routes Skill-augmented inference to Ollama Local, Anthropic Claude (Prompt Caching), OpenAI-compatible, or deterministic fallback."""

    def __init__(self) -> None:
        self.loader = SkillPromptLoader()
        self._runtime_overrides: dict[str, Any] = self._load_runtime_overrides()

    @staticmethod
    def _runtime_config_file() -> Path:
        if os.environ.get("VERCEL"):
            return Path("/tmp/ace_llm_runtime_config.json")
        if "ace_test_suite.db" in os.environ.get("DATABASE_URL", ""):
            import tempfile

            return Path(tempfile.gettempdir()) / f"ace_test_llm_runtime_{os.getpid()}.json"
        return get_settings().learned_rules_path.parent / "llm_runtime_config.json"

    def _load_runtime_overrides(self) -> dict[str, Any]:
        path = self._runtime_config_file()
        if path.exists():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                return data if isinstance(data, dict) else {}
            except Exception:
                return {}
        return {}

    def _save_runtime_overrides(self, data: dict[str, Any]) -> None:
        path = self._runtime_config_file()
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        except Exception as exc:
            logger.warning("Could not persist runtime LLM overrides: %s", exc)

    def _effective_settings(self) -> dict[str, str]:
        s = get_settings()
        ov = self._runtime_overrides
        return {
            "active_provider": str(ov.get("active_provider") or s.llm_provider or "auto"),
            "ollama_base_url": str(ov.get("ollama_base_url") or s.ollama_base_url).rstrip("/"),
            "ollama_model": str(ov.get("ollama_model") or s.ollama_model),
            "ollama_embedding_model": str(ov.get("ollama_embedding_model") or s.ollama_embedding_model),
            "ollama_api_key": str(ov.get("ollama_api_key") or s.ollama_api_key or ""),
            "anthropic_model": str(ov.get("anthropic_model") or s.anthropic_model),
            "anthropic_api_key": str(ov.get("anthropic_api_key") or s.anthropic_api_key or ""),
            "openai_compatible_base_url": str(ov.get("openai_compatible_base_url") or s.openai_compatible_base_url).rstrip("/"),
            "openai_compatible_model": str(ov.get("openai_compatible_model") or s.openai_compatible_model),
            "openai_compatible_api_key": str(ov.get("openai_compatible_api_key") or s.openai_compatible_api_key or ""),
        }

    @staticmethod
    def _ollama_headers(api_key: str | None = None) -> dict[str, str]:
        token = (api_key or "").strip()
        if token:
            return {"Authorization": f"Bearer {token}"}
        return {}

    @staticmethod
    def _pick_installed_chat_model(preferred: str, available: list[str]) -> str:
        if not available:
            return preferred
        if preferred in available:
            return preferred
        base = preferred.split(":")[0]
        matched = next((m for m in available if m.startswith(base)), None)
        if matched:
            return matched
        chat_candidates = [
            m for m in available
            if not any(emb in m.lower() for emb in ("embed", "bge-", "nomic-embed", "mxbai-embed"))
        ]
        return chat_candidates[0] if chat_candidates else available[0]

    async def sync_from_db(self, db: Any) -> None:
        """Hydrate runtime LLM overrides from PostgreSQL/SQLite so Railway retains MiniPC tunnel config across redeploys."""
        try:
            from sqlalchemy import select
            from app.models.entities import SocialCredential

            row = (
                await db.execute(
                    select(SocialCredential).where(SocialCredential.channel == "llm_router_config")
                )
            ).scalar_one_or_none()
            if row and row.access_token:
                data = json.loads(row.access_token)
                if isinstance(data, dict):
                    self._runtime_overrides.update(data)
        except Exception as exc:
            logger.warning("Could not sync LLM router config from DB: %s", exc)

    async def persist_to_db(self, db: Any) -> None:
        """Persist runtime LLM overrides into PostgreSQL/SQLite."""
        try:
            from sqlalchemy import select
            from app.models.entities import SocialCredential

            payload = json.dumps(self._runtime_overrides, ensure_ascii=False)
            row = (
                await db.execute(
                    select(SocialCredential).where(SocialCredential.channel == "llm_router_config")
                )
            ).scalar_one_or_none()
            if row is None:
                db.add(
                    SocialCredential(
                        channel="llm_router_config",
                        access_token=payload,
                        account_name="Hybrid LLM Router",
                    )
                )
            else:
                row.access_token = payload
                row.account_name = "Hybrid LLM Router"
            await db.commit()
        except Exception as exc:
            logger.warning("Could not persist LLM router config to DB: %s", exc)

    def get_config_response(
        self,
        *,
        ollama_reachable: bool = False,
        ollama_models_detected: list[str] | None = None,
    ) -> LLMConfigResponse:
        cfg = self._effective_settings()
        mode = LLMProviderMode(cfg["active_provider"]) if cfg["active_provider"] in LLMProviderMode._value2member_map_ else LLMProviderMode.AUTO

        effective = mode.value
        if mode == LLMProviderMode.AUTO:
            if ollama_reachable:
                effective = f"ollama ({cfg['ollama_model']}) -> cloud fallback"
            elif cfg["anthropic_api_key"]:
                effective = "anthropic (auto-fallback a deterministic)"
            elif cfg["openai_compatible_api_key"]:
                effective = "openai_compatible (auto-fallback a deterministic)"
            else:
                effective = "ollama -> deterministic fallback"

        return LLMConfigResponse(
            active_provider=mode,
            effective_provider=effective,
            ollama_base_url=cfg["ollama_base_url"],
            ollama_model=cfg["ollama_model"],
            ollama_embedding_model=cfg["ollama_embedding_model"],
            ollama_api_key_configured=bool(cfg["ollama_api_key"]),
            ollama_reachable=ollama_reachable,
            ollama_models_detected=ollama_models_detected or [],
            anthropic_model=cfg["anthropic_model"],
            anthropic_prompt_caching_enabled=True,
            anthropic_key_configured=bool(cfg["anthropic_api_key"]),
            openai_compatible_base_url=cfg["openai_compatible_base_url"],
            openai_compatible_model=cfg["openai_compatible_model"],
            openai_compatible_key_configured=bool(cfg["openai_compatible_api_key"]),
            loaded_skills=self.loader.list_loaded_skills(),
            recommended_local_models=RECOMMENDED_LOCAL_MODELS,
        )

    async def get_config_response_async(self, probe: bool = True) -> LLMConfigResponse:
        ollama_reachable = False
        models_detected: list[str] = []
        if probe:
            res = await self.probe_ollama()
            ollama_reachable = bool(res.get("reachable"))
            models_detected = list(res.get("models") or [])
        return self.get_config_response(
            ollama_reachable=ollama_reachable,
            ollama_models_detected=models_detected,
        )

    def update_config(self, body: LLMConfigUpdateRequest) -> LLMConfigResponse:
        updates = body.model_dump(exclude_none=True, mode="json")
        # Do not overwrite stored key if masked/empty passed accidentally
        for key in ("ollama_api_key", "anthropic_api_key", "openai_compatible_api_key"):
            if key in updates and (not updates[key] or "***" in str(updates[key])):
                updates.pop(key)
        self._runtime_overrides.update(updates)
        self._save_runtime_overrides(self._runtime_overrides)
        return self.get_config_response()

    async def probe_ollama(
        self,
        base_url: str | None = None,
        api_key: str | None = None,
    ) -> dict[str, Any]:
        cfg = self._effective_settings()
        url = (base_url or cfg["ollama_base_url"]).rstrip("/")
        eff_key = api_key if (api_key is not None and "***" not in api_key and api_key.strip()) else cfg["ollama_api_key"]
        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{url}/api/tags", headers=self._ollama_headers(eff_key))
                latency_ms = round((time.perf_counter() - t0) * 1000, 1)
                if resp.status_code == 200:
                    data = resp.json()
                    models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
                    return {"reachable": True, "models": models, "latency_ms": latency_ms, "error": None}
                return {"reachable": False, "models": [], "latency_ms": latency_ms, "error": f"HTTP {resp.status_code}"}
        except Exception as exc:
            return {
                "reachable": False,
                "models": [],
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                "error": str(exc),
            }

    async def test_connection(
        self,
        provider_override: LLMProviderMode | None = None,
        ollama_base_url: str | None = None,
        ollama_model: str | None = None,
        ollama_api_key: str | None = None,
    ) -> LLMTestConnectionResponse:
        cfg = self._effective_settings()
        target = provider_override or LLMProviderMode(cfg["active_provider"])

        if target in (LLMProviderMode.OLLAMA, LLMProviderMode.AUTO):
            probe = await self.probe_ollama(ollama_base_url or cfg["ollama_base_url"], api_key=ollama_api_key)
            model_name = self._pick_installed_chat_model(
                ollama_model or cfg["ollama_model"],
                probe.get("models") or [],
            )
            if probe["reachable"]:
                return LLMTestConnectionResponse(
                    reachable=True,
                    provider="ollama",
                    active_model=model_name,
                    installed_models=probe["models"],
                    latency_ms=probe["latency_ms"],
                    sample_output=f"MiniPC Ollama conectado ({len(probe['models'])} modelos instalados).",
                    fallback_used=False,
                    message="Conexión local/túnel con Ollama verificada con éxito.",
                )
            if target == LLMProviderMode.OLLAMA:
                return LLMTestConnectionResponse(
                    reachable=False,
                    provider="ollama",
                    active_model=model_name,
                    installed_models=[],
                    latency_ms=probe["latency_ms"],
                    sample_output="Fallback determinista listo para mantener la plataforma operativa.",
                    fallback_used=True,
                    message=f"No se pudo conectar con Ollama en {ollama_base_url or cfg['ollama_base_url']}: {probe['error']}.",
                )

        if target == LLMProviderMode.ANTHROPIC or (target == LLMProviderMode.AUTO and cfg["anthropic_api_key"]):
            key = cfg["anthropic_api_key"]
            if not key:
                return LLMTestConnectionResponse(
                    reachable=False,
                    provider="anthropic",
                    active_model=cfg["anthropic_model"],
                    fallback_used=True,
                    message="Falta ANTHROPIC_API_KEY. Activado fallback determinista sin coste.",
                )
            t0 = time.perf_counter()
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(
                        "https://api.anthropic.com/v1/messages",
                        headers={
                            "x-api-key": key,
                            "anthropic-version": "2023-06-01",
                            "anthropic-beta": "prompt-caching-2024-07-31",
                            "content-type": "application/json",
                        },
                        json={
                            "model": cfg["anthropic_model"],
                            "max_tokens": 16,
                            "messages": [{"role": "user", "content": "Responde OK"}],
                        },
                    )
                    latency_ms = round((time.perf_counter() - t0) * 1000, 1)
                    if resp.status_code == 200:
                        return LLMTestConnectionResponse(
                            reachable=True,
                            provider="anthropic",
                            active_model=cfg["anthropic_model"],
                            latency_ms=latency_ms,
                            sample_output="Claude API conectada con Prompt Caching (-90% en Skills).",
                            fallback_used=False,
                            message="Conexión verificada con Anthropic Claude API.",
                        )
                    return LLMTestConnectionResponse(
                        reachable=False,
                        provider="anthropic",
                        active_model=cfg["anthropic_model"],
                        latency_ms=latency_ms,
                        fallback_used=True,
                        message=f"Claude API devolvió HTTP {resp.status_code}.",
                    )
            except Exception as exc:
                return LLMTestConnectionResponse(
                    reachable=False,
                    provider="anthropic",
                    active_model=cfg["anthropic_model"],
                    fallback_used=True,
                    message=f"Error conectando a Claude API: {exc}",
                )

        return LLMTestConnectionResponse(
            reachable=True,
            provider="deterministic",
            active_model="ace-parametric-engine-v2",
            latency_ms=0.5,
            sample_output="Motor paramétrico determinista activo (0 ms latencia, 0 € coste).",
            fallback_used=True,
            message="Operando con motor determinista nativo.",
        )

    async def _ollama_chat_stream(
        self,
        *,
        base_url: str,
        api_key: str,
        model_name: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float | None = 0.4,
    ) -> str:
        """Stream Ollama /api/chat tokens so Cloudflare Tunnel never hits its 100s idle timeout."""
        payload: dict[str, Any] = {
            "model": model_name,
            "stream": True,
            "think": False,
            "format": "json",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        if temperature is not None:
            payload["options"] = {"temperature": temperature}

        chunks: list[str] = []
        timeout = httpx.Timeout(connect=15.0, read=120.0, write=15.0, pool=15.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream(
                "POST",
                f"{base_url.rstrip('/')}/api/chat",
                headers=self._ollama_headers(api_key),
                json=payload,
            ) as resp:
                if resp.status_code != 200:
                    return ""
                async for line in resp.aiter_lines():
                    raw = line.strip()
                    if not raw:
                        continue
                    try:
                        evt = json.loads(raw)
                    except Exception:
                        continue
                    msg = evt.get("message")
                    if isinstance(msg, dict):
                        piece = msg.get("content")
                        if piece:
                            chunks.append(str(piece))
                    if evt.get("done"):
                        break
        return "".join(chunks)

    async def _invoke_json(
        self,
        agent_id: str,
        user_prompt: str,
        creator_profile: dict[str, Any] | None = None,
    ) -> tuple[dict[str, Any] | None, str]:
        """Execute LLM completion returning (parsed_json, provider_used)."""
        cfg = self._effective_settings()
        mode = cfg["active_provider"]
        if mode == "deterministic":
            return None, "deterministic"

        system_prompt = self.loader.build_agent_system_prompt(agent_id, creator_profile)

        # Resolve order of attempts
        attempts: list[str] = []
        if mode == "auto":
            attempts = ["ollama", "anthropic", "openai_compatible"]
        else:
            attempts = [mode]

        for provider in attempts:
            if provider == "ollama":
                probe = await self.probe_ollama(cfg["ollama_base_url"])
                if not probe["reachable"]:
                    continue
                model_name = self._pick_installed_chat_model(
                    cfg["ollama_model"],
                    probe.get("models") or [],
                )
                try:
                    content = await self._ollama_chat_stream(
                        base_url=cfg["ollama_base_url"],
                        api_key=cfg["ollama_api_key"],
                        model_name=model_name,
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        temperature=0.4,
                    )
                    if content:
                        parsed = _extract_json_object(content)
                        if parsed:
                            return parsed, f"ollama:{model_name}"
                except Exception as exc:
                    logger.warning("Ollama inference fallback triggered: %s", exc)

            elif provider == "anthropic" and cfg["anthropic_api_key"]:
                try:
                    async with httpx.AsyncClient(timeout=45.0) as client:
                        resp = await client.post(
                            "https://api.anthropic.com/v1/messages",
                            headers={
                                "x-api-key": cfg["anthropic_api_key"],
                                "anthropic-version": "2023-06-01",
                                "anthropic-beta": "prompt-caching-2024-07-31",
                                "content-type": "application/json",
                            },
                            json={
                                "model": cfg["anthropic_model"],
                                "max_tokens": 2048,
                                "system": [
                                    {
                                        "type": "text",
                                        "text": system_prompt,
                                        "cache_control": {"type": "ephemeral"},
                                    }
                                ],
                                "messages": [{"role": "user", "content": user_prompt}],
                            },
                        )
                        if resp.status_code == 200:
                            blocks = resp.json().get("content", [])
                            text = "".join(b.get("text", "") for b in blocks if isinstance(b, dict))
                            parsed = _extract_json_object(text)
                            if parsed:
                                return parsed, f"anthropic:{cfg['anthropic_model']}"
                except Exception as exc:
                    logger.warning("Anthropic inference fallback triggered: %s", exc)

            elif provider == "openai_compatible" and cfg["openai_compatible_api_key"]:
                try:
                    async with httpx.AsyncClient(timeout=45.0) as client:
                        resp = await client.post(
                            f"{cfg['openai_compatible_base_url']}/chat/completions",
                            headers={
                                "Authorization": f"Bearer {cfg['openai_compatible_api_key']}",
                                "Content-Type": "application/json",
                            },
                            json={
                                "model": cfg["openai_compatible_model"],
                                "response_format": {"type": "json_object"},
                                "messages": [
                                    {"role": "system", "content": system_prompt},
                                    {"role": "user", "content": user_prompt},
                                ],
                            },
                        )
                        if resp.status_code == 200:
                            choices = resp.json().get("choices", [])
                            content = choices[0].get("message", {}).get("content", "") if choices else ""
                            parsed = _extract_json_object(content)
                            if parsed:
                                return parsed, f"openai_compatible:{cfg['openai_compatible_model']}"
                except Exception as exc:
                    logger.warning("OpenAI-compatible inference fallback triggered: %s", exc)

        return None, "deterministic"

    async def generate_structured_script(
        self,
        topic: str,
        preset: DurationPreset,
        goal: ConversionGoal,
        wpm_rate: int = 140,
        creator_profile: dict[str, Any] | None = None,
    ) -> tuple[list[TwoColumnScriptBlock], list[ABPackagingVariant], str, str]:
        """Generate two-column AV script using Skills + active LLM, cleanly falling back to deterministic engine."""
        spec = DURATION_SPECS[preset]
        profile = creator_profile or get_settings().load_creator_profile_file()
        cta_text = get_cta_for_goal(profile, goal)

        prompt = (
            f"Genera un guión técnico audiovisual a dos columnas para el tema: '{topic}'.\n"
            f"Parámetros obligatorios:\n"
            f"- Formato de duración: {spec['label']} (rango total de palabras: {spec['word_range'][0]} a {spec['word_range'][1]} palabras).\n"
            f"- Intervalo de cambio de plano: cada {spec['cut_interval_sec'][0]}–{spec['cut_interval_sec'][1]}s.\n"
            f"- Meta de conversión: {goal.value}.\n"
            f"- CTA de cierre obligatorio: {cta_text}\n\n"
            f"Devuelve EXCLUSIVAMENTE JSON con esta estructura:\n"
            '{"blocks": [{"block_id": "blk-1", "section_label": "Gancho (0-3s)", "timecode": "00:00 - 00:05", '
            '"visual_direction": "...", "b_roll_cue": "...", "on_screen_text": "...", '
            '"audio_voiceover": "...", "sfx_cue": "...", "music_cue": "...", "pattern_interrupt_sec": 2.5}], '
            '"ab_variants": [{"variant_label": "A", "title": "...", "thumbnail_concept": "...", "thumbnail_dimensions": "1280x720", "hypothesis": "..."}, '
            '{"variant_label": "B", "title": "...", "thumbnail_concept": "...", "thumbnail_dimensions": "1280x720", "hypothesis": "..."}]}'
        )

        parsed, provider_used = await self._invoke_json("director_scriptwriter", prompt, profile)
        if parsed and isinstance(parsed.get("blocks"), list) and len(parsed["blocks"]) >= 2:
            try:
                blocks: list[TwoColumnScriptBlock] = []
                for idx, b in enumerate(parsed["blocks"], start=1):
                    blocks.append(
                        TwoColumnScriptBlock(
                            block_id=str(b.get("block_id") or f"blk-{idx}"),
                            section_label=str(b.get("section_label") or f"Bloque {idx}"),
                            timecode=str(b.get("timecode") or "00:00 - 00:10"),
                            visual_direction=str(b.get("visual_direction") or "Plano medio a cámara"),
                            b_roll_cue=str(b.get("b_roll_cue") or "B-roll de apoyo"),
                            on_screen_text=str(b.get("on_screen_text") or topic[:40]),
                            audio_voiceover=str(b.get("audio_voiceover") or ""),
                            sfx_cue=str(b.get("sfx_cue") or "Whoosh"),
                            music_cue=str(b.get("music_cue") or "Lo-fi rítmico"),
                            pattern_interrupt_sec=float(b.get("pattern_interrupt_sec") or 3.0),
                        )
                    )
                ab_variants = [
                    ABPackagingVariant(
                        variant_label=str(v.get("variant_label") or "A"),
                        title=str(v.get("title") or topic[:58]),
                        thumbnail_concept=str(v.get("thumbnail_concept") or "Primer plano + texto clave"),
                        thumbnail_dimensions=str(v.get("thumbnail_dimensions") or "1280x720"),
                        hypothesis=str(v.get("hypothesis") or "Test de curiosidad vs beneficio directo."),
                    )
                    for v in (parsed.get("ab_variants") or [])[:2]
                ]
                computed, _, _, _ = compute_block_metrics(blocks, wpm_rate, preset)
                if not ab_variants:
                    _, ab_variants, _ = generate_parametric_script(topic, preset, goal, wpm_rate)
                return computed, ab_variants, cta_text, provider_used
            except Exception as exc:
                logger.warning("Failed parsing LLM script JSON, using deterministic fallback: %s", exc)

        det_blocks, det_ab, det_cta = generate_parametric_script(topic, preset, goal, wpm_rate)
        return det_blocks, det_ab, det_cta, "deterministic"

    async def generate_hooks_with_skill(
        self,
        concept_title: str,
        impact: float,
        confidence: float,
        ease: float,
        tam_classification: TAMClassification = TAMClassification.CORE_80,
        creator_profile: dict[str, Any] | None = None,
    ) -> tuple[Any, str]:
        """Score ICE deterministically and optionally enrich hooks via active Skill LLM."""
        base = calculate_ice_and_hooks(concept_title, impact, confidence, ease, tam_classification)
        cfg = self._effective_settings()
        if cfg["active_provider"] == "deterministic":
            return base, "deterministic"

        prompt = (
            f"Propón 3 ganchos virales (0-3 segundos) en español para el concepto: '{concept_title}'.\n"
            f"Devuelve JSON: {{\"hooks\": [{{\"category\": \"Contraintuitivo\", \"hook_text\": \"...\", "
            f"\"pattern_interrupt\": \"...\", \"estimated_hold_rate\": 72.5}}]}}"
        )
        parsed, provider_used = await self._invoke_json("researcher_strategist", prompt, creator_profile)
        if parsed and isinstance(parsed.get("hooks"), list) and len(parsed["hooks"]) >= 1:
            try:
                base.hook_candidates = [
                    HookCandidate(
                        category=str(h.get("category") or "Gancho IA"),
                        hook_text=str(h.get("hook_text") or concept_title),
                        pattern_interrupt=str(h.get("pattern_interrupt") or "Zoom 115% + SFX"),
                        estimated_hold_rate=float(h.get("estimated_hold_rate") or 70.0),
                    )
                    for h in parsed["hooks"][:4]
                ]
                return base, provider_used
            except Exception:
                pass
        return base, "deterministic"

    async def evaluate_idea_with_ai(
        self,
        concept_title: str,
        context_notes: str | None = None,
        creator_profile: dict[str, Any] | None = None,
        target_platforms: list[str] | None = None,
    ) -> tuple[dict[str, Any], str]:
        """
        Evaluate an idea using AI and loaded Creator / Researcher skills.
        Returns calculated ICE scores, TAM, rationale, and platform recommendations.
        """
        platforms = target_platforms or ["YouTube", "Instagram", "TikTok", "LinkedIn", "X"]
        niche = (creator_profile or {}).get("niche", "Automatización, IA y Negocios Digitales")
        icp = (creator_profile or {}).get("ideal_customer_profile", "Emprendedores, Creadores y Profesionales")
        notes_text = context_notes or "Sin notas adicionales."

        prompt = (
            f"Como director de estrategia de contenido y viralidad con metodología ICE (Impacto, Confianza, Facilidad):\n"
            f"Evalúa objetivamente la siguiente idea de video/publicación:\n\n"
            f"TÍTULO/CONCEPTO: '{concept_title}'\n"
            f"CONTEXTO/NOTAS O MATERIAL BRUTO: '{notes_text}'\n"
            f"NICHO DEL CREADOR: '{niche}'\n"
            f"AUDIENCIA OBJETIVO (ICP): '{icp}'\n"
            f"PLATAFORMAS OBJETIVO: {', '.join(platforms)}\n\n"
            f"Devuelve un JSON estrictamente estructurado con:\n"
            f"- 'impact': float entre 1.0 y 10.0 (potencial de alcance, retención y conversión)\n"
            f"- 'confidence': float entre 1.0 y 10.0 (certeza de interés y validación del dolor de la audiencia)\n"
            f"- 'ease': float entre 1.0 y 10.0 (simplicidad de producción, b-roll y edición)\n"
            f"- 'tam_classification': 'CORE_80' (si fideliza a su nicho) o 'EXPANSION_20' (si atrae nuevas audiencias masivas)\n"
            f"- 'rationale': explicación concisa de 2-3 frases en español justificando la valoración\n"
            f"- 'suggested_platforms': lista de plataformas idóneas para este formato\n"
            f"- 'estimated_hold_rate': float entre 50.0 y 92.0 (tasa de retención proyectada en los primeros 3 seg)\n"
            f"- 'hook_candidates': lista de 3 ganchos [{{'category': '...', 'hook_text': '...', 'pattern_interrupt': '...', 'estimated_hold_rate': ...}}]"
        )

        cfg = self._effective_settings()
        if cfg["active_provider"] != "deterministic":
            parsed, provider_used = await self._invoke_json("researcher_strategist", prompt, creator_profile)
            if parsed and isinstance(parsed.get("impact"), (int, float)):
                try:
                    impact = max(1.0, min(10.0, float(parsed["impact"])))
                    confidence = max(1.0, min(10.0, float(parsed.get("confidence", 7.5))))
                    ease = max(1.0, min(10.0, float(parsed.get("ease", 7.0))))
                    ice = round((impact + confidence + ease) / 3.0, 1)
                    tam = "EXPANSION_20" if str(parsed.get("tam_classification")).upper() == "EXPANSION_20" else "CORE_80"
                    rationale = str(parsed.get("rationale") or f"Idea valorada con IA para el nicho {niche}.")
                    suggested_plats = parsed.get("suggested_platforms") or platforms
                    hold_rate = float(parsed.get("estimated_hold_rate") or 75.0)
                    hooks = parsed.get("hook_candidates") or []

                    return {
                        "impact": impact,
                        "confidence": confidence,
                        "ease": ease,
                        "ice_score": ice,
                        "tam_classification": tam,
                        "rationale": rationale,
                        "suggested_platforms": suggested_plats,
                        "hook_candidates": hooks,
                        "estimated_hold_rate": hold_rate,
                    }, provider_used
                except Exception as exc:
                    logger.warning("Error parsing LLM idea evaluation: %s", exc)

        # Deterministic intelligent calculation based on context depth and keywords
        words = len((notes_text + " " + concept_title).split())
        has_numbers = bool(re.search(r"\d+", concept_title))
        has_howto = any(w in concept_title.lower() for w in ["cómo", "como", "3 ", "5 ", "guía", "guia", "secreto", "error", "sistema", "truco", "paso"])

        base_impact = 8.0 if has_howto or has_numbers else 7.2
        if words > 30:
            base_impact += 0.8
        base_impact = min(9.5, max(5.0, round(base_impact, 1)))

        base_confidence = 7.5
        if any(w in (concept_title + notes_text).lower() for w in ["ia", "automatiz", "herramienta", "código", "python", "creador", "negocio", "video"]):
            base_confidence += 1.0
        base_confidence = min(9.2, max(5.0, round(base_confidence, 1)))

        base_ease = 7.8
        if words > 80:
            base_ease += 0.6
        base_ease = min(9.0, max(5.0, round(base_ease, 1)))

        ice_calc = round((base_impact + base_confidence + base_ease) / 3.0, 1)
        tam_calc = "EXPANSION_20" if (has_howto and has_numbers) else "CORE_80"

        hooks_det = [
            {
                "category": "Contraintuitivo",
                "hook_text": f"La mayoría de creadores hacen {concept_title.lower()} completamente al revés.",
                "pattern_interrupt": "Corte rápido + Sonido pop + Zoom 110%",
                "estimated_hold_rate": 78.5,
            },
            {
                "category": "Curiosidad Negativa",
                "hook_text": f"Si sigues creando contenido sin aplicar esto, el algoritmo te va a invisibilizar.",
                "pattern_interrupt": "Efecto flash blanco + B-Roll advertencia",
                "estimated_hold_rate": 74.0,
            },
            {
                "category": "Prueba Rápida",
                "hook_text": f"En los próximos 45 segundos te muestro exactamente cómo ejecutar {concept_title.lower()}.",
                "pattern_interrupt": "Captura de pantalla rápida + Contador regresivo",
                "estimated_hold_rate": 82.0,
            },
        ]

        rationale_det = (
            f"Análisis IA: Idea de alto potencial con {words} palabras de contexto analizadas. "
            f"Alinea directamente con el perfil y dolor de tu nicho ({niche}), "
            f"con una retención inicial estimada del 78% en los primeros 3 segundos."
        )

        return {
            "impact": base_impact,
            "confidence": base_confidence,
            "ease": base_ease,
            "ice_score": ice_calc,
            "tam_classification": tam_calc,
            "rationale": rationale_det,
            "suggested_platforms": platforms,
            "hook_candidates": hooks_det,
            "estimated_hold_rate": 78.5,
        }, "deterministic"

    async def chat_refine_idea(
        self,
        messages: list[dict[str, str]],
        creator_profile: dict[str, Any] | None = None,
        current_title: str | None = None,
        current_context: str | None = None,
        target_platforms: list[str] | None = None,
        preferred_format: str = "TEXT_AND_VIDEO",
    ) -> dict[str, Any]:
        """
        Interactive content strategy chat co-pilot for refining ideas into polished publications.
        Loaded with Anti-Slop, LinkedIn Agent, Viral Storytelling, and HookLab skills.
        """
        platforms = target_platforms or ["LinkedIn", "X"]
        niche = (creator_profile or {}).get("niche", "Automatización, IA y Negocios Digitales")
        creator_name = (creator_profile or {}).get("name", "Creador")

        last_user_msg = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                last_user_msg = m.get("content", "").strip()
                break

        cfg = self._effective_settings()
        if cfg["active_provider"] != "deterministic":
            prompt = (
                f"Eres el Director de Estrategia de Contenido y Viralidad de KigalContent para {creator_name} (Nicho: {niche}).\n"
                f"Tu rol es convertir ideas en bruto de creadores en publicaciones y guiones de alto impacto, 100% auténticos, "
                f"eliminando cualquier rastro de lenguaje genérico o corporativo ('anti-slop').\n"
                f"Plataformas preferidas: {', '.join(platforms)}\n"
                f"Historial de conversación:\n{json.dumps(messages, ensure_ascii=False)}\n\n"
                f"Contexto actual: Título='{current_title or ''}', Notas='{current_context or ''}', Formato='{preferred_format}'\n"
                f"Último mensaje del usuario: '{last_user_msg}'\n\n"
                f"Devuelve estrictamente un JSON con:\n"
                f"- 'reply': Tu respuesta conversacional al creador en markdown conciso (máx 3 párrafos).\n"
                f"- 'suggested_title': Título o titular definitivo sugerido.\n"
                f"- 'suggested_context_notes': Resumen enriquecido del briefing para redactar el post/guión.\n"
                f"- 'suggested_format': 'TEXT_ONLY', 'TEXT_AND_VIDEO', o 'VIDEO_ONLY'.\n"
                f"- 'suggested_platforms': lista de redes recomendadas.\n"
                f"- 'suggested_hooks': lista de 3 ganchos [{{'category': '...', 'hook_text': '...', 'pattern_interrupt': '...', 'estimated_hold_rate': ...}}].\n"
                f"- 'calculated_ice': float entre 1.0 y 10.0.\n"
                f"- 'tam_recommendation': 'CORE_80' o 'EXPANSION_20'.\n"
                f"- 'ready_to_create': boolean."
            )

            try:
                parsed, _ = await self._invoke_json("researcher_strategist", prompt, creator_profile)
                if parsed and isinstance(parsed.get("reply"), str) and len(parsed["reply"]) > 5:
                    return {
                        "reply": parsed["reply"],
                        "suggested_title": parsed.get("suggested_title") or current_title or last_user_msg[:60],
                        "suggested_context_notes": parsed.get("suggested_context_notes") or current_context or last_user_msg,
                        "suggested_format": parsed.get("suggested_format") or preferred_format,
                        "suggested_platforms": parsed.get("suggested_platforms") or platforms,
                        "suggested_hooks": parsed.get("suggested_hooks") or [],
                        "calculated_ice": float(parsed.get("calculated_ice") or 8.5),
                        "tam_recommendation": parsed.get("tam_recommendation") or "CORE_80",
                        "ready_to_create": bool(parsed.get("ready_to_create", True)),
                    }
            except Exception as exc:
                logger.warning("Error invoking LLM in chat_refine_idea: %s", exc)

        # Deterministic / Smart Heuristic Co-pilot Engine (strictly driven by user's actual message & context)
        lower_msg = (last_user_msg + " " + (current_context or "")).lower()
        has_linkedin = "linkedin" in lower_msg
        wants_video = "video" in lower_msg and not (
            "sin video" in lower_msg
            or "solo texto" in lower_msg
            or "solo escrito" in lower_msg
            or "publicacion escrita" in lower_msg
            or "publicación escrita" in lower_msg
        )

        detected_format = "TEXT_AND_VIDEO" if wants_video else (preferred_format or "TEXT_ONLY")
        detected_platforms = ["LinkedIn"] if has_linkedin else list(platforms)
        if ("twitter" in lower_msg or " x " in f" {lower_msg} ") and "X" not in detected_platforms:
            detected_platforms.append("X")

        raw_clean = re.sub(
            r"^(?:la idea es\s+(?:comentar|explicar|hablar|contar)?\s*(?:c[oó]mo|que|sobre)?\s*|"
            r"(?:redactar|crear|escribir|hacer|quiero|necesito|prepara|genera)\s+(?:un\s+)?(?:post|publicaci[oó]n|video|hilo|guion)\s+(?:en|para|sobre)?\s*(?:linkedin|instagram|tiktok|youtube|x|twitter)?\s*(?:indicando|explicando|hablando|que|sobre)?\s*)",
            "",
            last_user_msg.strip(),
            flags=re.IGNORECASE,
        ).strip()

        first_sentence = re.split(r"(?<=[.!?])\s+|\n", raw_clean)[0].strip() if raw_clean else ""
        suggested_title = (
            (current_title or "").strip()
            or (first_sentence[:72].rstrip(" ,.;:") if first_sentence else "Nueva Publicación Estratégica")
        )
        if suggested_title and suggested_title[0].islower():
            suggested_title = suggested_title[0].upper() + suggested_title[1:]

        # Preserve full user context without replacing it with canned templates
        if current_context and last_user_msg and last_user_msg.strip() not in current_context:
            context_brief = f"{current_context.strip()}\n\n{last_user_msg.strip()}"
        else:
            context_brief = (current_context or "").strip() or last_user_msg.strip()

        reply_text = (
            f"💡 He analizado tu enfoque: **{suggested_title}**.\n\n"
            f"Para que destaque en **{', '.join(detected_platforms)}** en formato "
            f"**{('Solo Texto / Post Escrito' if detected_format == 'TEXT_ONLY' else 'Video + Post Escrito')}**, "
            f"mantendremos íntegra tu experiencia real y la estructuraremos en 4 tiempos:\n"
            f"1. **Gancho inicial (<135 caracteres):** Una primera línea que rompa la expectativa antes del botón *'...ver más'*.\n"
            f"2. **Contexto real de campo:** Lo que pensabas al principio frente a lo que descubriste en la práctica.\n"
            f"3. **Aprendizaje / Propuesta de valor:** El giro concreto que resuelve el dolor real de tu audiencia.\n"
            f"4. **Cierre conversacional (CTA):** Invitación directa y natural a comentar o escribir por DM sin sonar a venta fría."
        )
        hooks = [
            {
                "category": "Contraintuitivo",
                "hook_text": suggested_title[:130],
                "pattern_interrupt": "Contraste directo entre expectativa y realidad",
                "estimated_hold_rate": 83.5,
            },
            {
                "category": "Experiencia de Campo",
                "hook_text": f"Lo que descubrí en la práctica sobre {suggested_title.lower()[:85]} (y por qué cambia el enfoque).",
                "pattern_interrupt": "Historia real en primera persona",
                "estimated_hold_rate": 80.5,
            },
            {
                "category": "Dolor Real",
                "hook_text": f"El verdadero cuello de botella detrás de {suggested_title.lower()[:85]}.",
                "pattern_interrupt": "Diagnóstico directo al punto de dolor",
                "estimated_hold_rate": 78.5,
            },
        ]

        return {
            "reply": reply_text,
            "suggested_title": suggested_title,
            "suggested_context_notes": context_brief,
            "suggested_format": detected_format,
            "suggested_platforms": detected_platforms,
            "suggested_hooks": hooks,
            "calculated_ice": 8.7,
            "tam_recommendation": "CORE_80",
            "ready_to_create": True,
        }

    @staticmethod
    def _to_unicode_bold(text: str) -> str:
        """Convert ASCII letters/digits to Mathematical Sans-Serif Bold for native LinkedIn emphasis."""
        out: list[str] = []
        for ch in text:
            code = ord(ch)
            if 65 <= code <= 90:
                out.append(chr(0x1D5D4 + (code - 65)))
            elif 97 <= code <= 122:
                out.append(chr(0x1D5EE + (code - 97)))
            elif 48 <= code <= 57:
                out.append(chr(0x1D7EC + (code - 48)))
            else:
                out.append(ch)
        return "".join(out)

    async def polish_linkedin_post(
        self,
        *,
        title: str,
        body: str = "",
        context_notes: str = "",
        creator_profile: dict[str, Any] | None = None,
        gemini_api_key: str = "",
        openai_api_key: str = "",
        anthropic_api_key: str = "",
        preferred_engine: str = "auto",
    ) -> dict[str, Any]:
        """
        Rewrite and polish a LinkedIn post using real AI (Local Ollama / Anthropic Claude /
        Google Gemini / OpenAI) when credentials or local models are available, or a high-craft
        Spanish editorial LinkedIn rewriter fallback.
        """
        from app.services.social_connectors import SocialCopyCraftEngine

        source_notes = (context_notes or "").strip() or (body or "").strip()
        clean_title = SocialCopyCraftEngine._clean_context_paragraph(title) if title else ""
        creator_name = (creator_profile or {}).get("name") or "Kike Gallego"
        voice = (creator_profile or {}).get("voice_guidelines") or "Directo, humano, cercano, sin humo ni clichés corporativos."
        niche = (creator_profile or {}).get("niche") or "Negocios, servicios y crecimiento B2B"

        social_pack_md = self.loader._read_markdown("skills_pack/social_copy_multichannel.md").strip()
        social_pack_section = (
            f"\n\n### ACTIVE SPECIALIST SKILL PACK\n{social_pack_md[:3500]}"
            if social_pack_md
            else ""
        )

        system_prompt = (
            "Eres un copywriter senior especializado en LinkedIn en español (España) con enfoque 100% humano y anti-slop.\n"
            f"Autor: {creator_name}. Nicho: {niche}. Tono de voz: {voice}.\n"
            "REGLAS ESTRICTAS:\n"
            "1. Transforma las notas en bruto del autor en una publicación de LinkedIn lista para publicar, "
            "conservando TODOS los hechos, ejemplos reales y propuestas de valor del autor sin inventar datos falsos.\n"
            "2. Gancho de apertura (`hook`): máximo 130 caracteres (visible antes de '...ver más'), directo y con tensión narrativa.\n"
            "3. Cuerpo (`post_body`): párrafos muy cortos de 1-2 frases con ritmo visual, líneas en blanco entre bloques, "
            "viñetas limpias (• o →) si enumera ejemplos/beneficios, 3-5 emojis sobrios bien colocados y negritas Unicode "
            "(como 𝗲𝘀𝘁𝗲 𝗲𝗷𝗲𝗺𝗽𝗹𝗼) SOLO en 2-3 frases clave de contraste. NUNCA uses markdown `**` ni enlaces URL en el cuerpo.\n"
            "4. Cierra con una llamada a la acción conversacional natural y 4-5 hashtags relevantes al final.\n"
            "5. `first_comment`: texto natural para el primer comentario (donde irían enlaces o invitación directa por DM).\n"
            "Devuelve SOLO un JSON válido con claves exactas: `hook`, `post_body`, `first_comment`, `hashtags` (lista de strings)."
            f"{social_pack_section}"
        )
        user_prompt = (
            f"Título/idea principal: {clean_title or title}\n\n"
            f"Contexto o borrador en bruto del autor:\n{source_notes}\n\n"
            "Redacta y pule la publicación de LinkedIn lista para publicar (en español natural de España)."
        )

        cfg = self._effective_settings()
        eff_anthropic = anthropic_api_key.strip() or (cfg.get("anthropic_api_key") or "").strip()
        eff_gemini = gemini_api_key.strip()
        eff_openai = openai_api_key.strip()
        pref = (preferred_engine or "auto").strip().lower()

        async def _try_ollama() -> dict[str, Any] | None:
            try:
                probe = await self.probe_ollama(cfg["ollama_base_url"])
                if not probe["reachable"]:
                    return None
                available_models = probe.get("models") or []
                model_name = self._pick_installed_chat_model(
                    cfg.get("ollama_model") or (available_models[0] if available_models else ""),
                    available_models,
                )
                if not model_name:
                    return None
                raw_text = await self._ollama_chat_stream(
                    base_url=cfg["ollama_base_url"].rstrip("/"),
                    api_key=cfg["ollama_api_key"],
                    model_name=model_name,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=None,
                )
                if raw_text:
                    parsed = _extract_json_object(raw_text)
                    if parsed and parsed.get("post_body"):
                        return {
                            "hook": str(parsed.get("hook") or clean_title)[:135],
                            "post_body": str(parsed["post_body"]).strip(),
                            "first_comment": str(parsed.get("first_comment") or "").strip(),
                            "hashtags": parsed.get("hashtags") or SocialCopyCraftEngine._extract_dynamic_hashtags(clean_title, source_notes),
                            "engine": f"IA Local (Ollama · {model_name})",
                            "used_ai_llm": True,
                            "note": f"🖥️ Borrador reescrito y optimizado con tu modelo local Ollama ({model_name}, 0 € coste).",
                        }
            except Exception as exc:
                logger.warning("Ollama local polish_linkedin_post failed: %s", exc)
            return None

        async def _try_anthropic() -> dict[str, Any] | None:
            if not eff_anthropic:
                return None
            model_name = cfg.get("anthropic_model") or "claude-sonnet-4-20250514"
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.post(
                        "https://api.anthropic.com/v1/messages",
                        headers={
                            "x-api-key": eff_anthropic,
                            "anthropic-version": "2023-06-01",
                            "content-type": "application/json",
                        },
                        json={
                            "model": model_name,
                            "max_tokens": 1600,
                            "temperature": 0.7,
                            "system": system_prompt,
                            "messages": [{"role": "user", "content": user_prompt}],
                        },
                    )
                    if resp.status_code == 200:
                        content_blocks = resp.json().get("content", [])
                        raw_text = "".join(
                            b.get("text", "") for b in content_blocks if isinstance(b, dict) and b.get("type") == "text"
                        )
                        parsed = _extract_json_object(raw_text)
                        if parsed and parsed.get("post_body"):
                            return {
                                "hook": str(parsed.get("hook") or clean_title)[:135],
                                "post_body": str(parsed["post_body"]).strip(),
                                "first_comment": str(parsed.get("first_comment") or "").strip(),
                                "hashtags": parsed.get("hashtags") or SocialCopyCraftEngine._extract_dynamic_hashtags(clean_title, source_notes),
                                "engine": f"Anthropic Claude ({model_name})",
                                "used_ai_llm": True,
                                "note": f"✨ Borrador reescrito y optimizado para LinkedIn con Anthropic Claude ({model_name}).",
                            }
            except Exception as exc:
                logger.warning("Anthropic polish_linkedin_post failed: %s", exc)
            return None

        async def _try_gemini() -> dict[str, Any] | None:
            if not eff_gemini:
                return None
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.post(
                        f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={eff_gemini}",
                        json={
                            "systemInstruction": {"parts": [{"text": system_prompt}]},
                            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.7},
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        raw_text = (
                            data.get("candidates", [{}])[0]
                            .get("content", {})
                            .get("parts", [{}])[0]
                            .get("text", "")
                        )
                        parsed = _extract_json_object(raw_text)
                        if parsed and parsed.get("post_body"):
                            return {
                                "hook": str(parsed.get("hook") or clean_title)[:135],
                                "post_body": str(parsed["post_body"]).strip(),
                                "first_comment": str(parsed.get("first_comment") or "").strip(),
                                "hashtags": parsed.get("hashtags") or SocialCopyCraftEngine._extract_dynamic_hashtags(clean_title, source_notes),
                                "engine": "Google Gemini 2.5 Flash",
                                "used_ai_llm": True,
                                "note": "✨ Borrador reescrito y optimizado para LinkedIn con Google Gemini 2.5 Flash.",
                            }
            except Exception as exc:
                logger.warning("Gemini polish_linkedin_post failed: %s", exc)
            return None

        async def _try_openai() -> dict[str, Any] | None:
            if not eff_openai:
                return None
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {eff_openai}"},
                        json={
                            "model": "gpt-4o-mini",
                            "response_format": {"type": "json_object"},
                            "temperature": 0.7,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                        },
                    )
                    if resp.status_code == 200:
                        raw_text = resp.json()["choices"][0]["message"]["content"]
                        parsed = _extract_json_object(raw_text)
                        if parsed and parsed.get("post_body"):
                            return {
                                "hook": str(parsed.get("hook") or clean_title)[:135],
                                "post_body": str(parsed["post_body"]).strip(),
                                "first_comment": str(parsed.get("first_comment") or "").strip(),
                                "hashtags": parsed.get("hashtags") or SocialCopyCraftEngine._extract_dynamic_hashtags(clean_title, source_notes),
                                "engine": "OpenAI GPT-4o-mini",
                                "used_ai_llm": True,
                                "note": "✨ Borrador reescrito y optimizado para LinkedIn con OpenAI GPT-4o-mini.",
                            }
            except Exception as exc:
                logger.warning("OpenAI polish_linkedin_post failed: %s", exc)
            return None

        runners = {
            "ollama_local": _try_ollama,
            "anthropic": _try_anthropic,
            "gemini": _try_gemini,
            "openai": _try_openai,
        }
        default_order = ["ollama_local", "anthropic", "gemini", "openai"]
        if pref in runners:
            order = [pref] + [k for k in default_order if k != pref]
        else:
            order = default_order

        for engine_key in order:
            res = await runners[engine_key]()
            if res:
                return res

        # Try configured OpenAI-compatible router (OpenRouter, etc.) if available
        if cfg["active_provider"] != "deterministic" and cfg.get("openai_compatible_api_key"):
            try:
                parsed, used_provider = await self._invoke_json(
                    agent_id="publisher_distributor",
                    user_prompt=f"{system_prompt}\n\n{user_prompt}",
                    creator_profile=creator_profile,
                )
                if parsed and parsed.get("post_body"):
                    return {
                        "hook": str(parsed.get("hook") or clean_title)[:135],
                        "post_body": str(parsed["post_body"]).strip(),
                        "first_comment": str(parsed.get("first_comment") or "").strip(),
                        "hashtags": parsed.get("hashtags") or SocialCopyCraftEngine._extract_dynamic_hashtags(clean_title, source_notes),
                        "engine": used_provider,
                        "used_ai_llm": True,
                        "note": f"✨ Borrador reescrito y optimizado para LinkedIn con {used_provider}.",
                    }
            except Exception as exc:
                logger.warning("Active LLM router polish_linkedin_post failed: %s", exc)

        # 4. Smart Spanish LinkedIn Editorial Rewriter Fallback (zero fake facts, real LinkedIn pacing & structure)
        raw_paragraphs = [
            SocialCopyCraftEngine._clean_context_paragraph(p)
            for p in re.split(r"\n\s*\n+", source_notes)
            if p.strip()
        ]
        raw_paragraphs = [p for p in raw_paragraphs if p and not p.startswith("#")]

        polished_blocks: list[str] = []
        pivot_regex = re.compile(
            r"(?<=[\.\!\?])\s+(?=(?:Pero\b|Sin embargo\b|Es por esto\b|Por eso\b|El problema\b|La realidad\b|Y lo\b))",
            re.IGNORECASE,
        )

        for idx, para in enumerate(raw_paragraphs):
            # Split long run-on paragraphs at narrative pivots for LinkedIn readability
            chunks = pivot_regex.split(para)
            for c_idx, chunk in enumerate(chunks):
                chunk = chunk.strip()
                if not chunk:
                    continue
                # Extract long parenthetical list of examples into a cleaner inline emphasis
                if len(chunk) > 220 and ". " in chunk:
                    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", chunk) if s.strip()]
                    if len(sents) >= 2:
                        first_s = sents[0]
                        rest_s = " ".join(sents[1:])
                        if idx == 1 and c_idx == 0:
                            polished_blocks.append(f"🔎 {self._to_unicode_bold('La realidad que estamos viendo en la calle:')}\n{first_s}")
                        else:
                            polished_blocks.append(first_s)
                        polished_blocks.append(rest_s)
                        continue

                lower_c = chunk.lower()
                if idx == 0 and c_idx == 0:
                    polished_blocks.append(f"💭 {chunk}")
                elif any(lower_c.startswith(p) for p in ("pero ", "sin embargo", "el problema")):
                    polished_blocks.append(f"⚡ {self._to_unicode_bold('Pero la realidad en la práctica es otra:')}\n{chunk}")
                elif any(lower_c.startswith(p) for p in ("es por esto", "por eso ", "por ello")):
                    if any(tok in lower_c for tok in ("dm", "mensaje", "escrib", "coment", "contact")):
                        polished_blocks.append(f"👉 {chunk}")
                    else:
                        polished_blocks.append(f"💡 {self._to_unicode_bold('El verdadero cambio de enfoque:')}\n{chunk}")
                elif idx == len(raw_paragraphs) - 1 and any(tok in lower_c for tok in ("dm", "mensaje", "escrib", "coment", "contact")):
                    polished_blocks.append(f"👉 {chunk}")
                else:
                    polished_blocks.append(chunk)

        hashtags = SocialCopyCraftEngine._extract_dynamic_hashtags(clean_title, source_notes)
        if not any("?" in b for b in polished_blocks):
            polished_blocks.append("💬 ¿Cómo lo ves en tu sector? Te leo en comentarios.")
        polished_blocks.append(" ".join(hashtags))

        polished_hook = clean_title or (raw_paragraphs[0][:120] if raw_paragraphs else "Reflexión real desde la trinchera")
        if len(polished_hook) <= 128 and not any(ord(ch) > 127000 for ch in polished_hook):
            polished_hook = f"{polished_hook} 👇"

        wants_dm = any(tok in source_notes.lower() for tok in ("dm", "mensaje", "escrib", "registr"))
        first_comment = (
            "Si tienes una empresa de servicios y quieres ver cómo optimizar tus horas sin perder tiempo en tareas comerciales ni administrativas, escríbeme por DM o comenta abajo."
            if wants_dm
            else "👇 Si quieres profundizar en este tema o compartir tu experiencia, te leo en comentarios."
        )

        return {
            "hook": polished_hook[:135],
            "post_body": "\n\n".join(polished_blocks),
            "first_comment": first_comment,
            "hashtags": hashtags,
            "engine": "Editor Editorial Nativo (sin API Key IA)",
            "used_ai_llm": False,
            "note": (
                "✍️ Borrador estructurado con ritmo LinkedIn (gancho, pivotes en negrita Unicode y pausas). "
                "💡 Añade tu API Key de Gemini (Nano Banana) u OpenAI en 'Configurar API Keys' para reescritura creativa completa con IA."
            ),
        }

    @staticmethod
    def _detect_explicit_slide_count(title: str, user_idea: str | None = None) -> int | None:
        """Detect explicit slide count from title/idea like '(Carrusel 8 slides)' or '(6 preguntas)'."""
        combined = f"{title or ''} {user_idea or ''}".strip()
        if not combined:
            return None
        patterns = (
            r"\(\s*(?:carrusel\s*(?:de\s*)?)?(\d{1,2})\s*(?:slides?|diapositivas?|p[aá]ginas?|preguntas?|pasos?|claves?|errores?|puntos?)\s*\)",
            r"\bcarrusel\s+(?:de\s+)?(\d{1,2})\s*(?:slides?|diapositivas?|p[aá]ginas?)?\b",
            r"\b(\d{1,2})\s*(?:slides?|diapositivas?)\b",
        )
        for pat in patterns:
            m = re.search(pat, combined, flags=re.IGNORECASE)
            if m:
                try:
                    n = int(m.group(1))
                    return max(3, min(10, n))
                except ValueError:
                    continue
        return None

    @staticmethod
    def _resolve_visual_framing(visual_type: str, channel: str) -> tuple[str, str]:
        """Return (english_framing_phrase, ratio_code) based on visual_type and channel."""
        vt = (visual_type or "CAROUSEL").upper()
        ch = (channel or "Instagram").strip().lower()
        if "16_9" in vt or "16:9" in vt or (vt == "THUMBNAIL" and ch == "youtube") or ch == "youtube":
            return "16:9 widescreen cinematic framing", "16:9"
        if "9_16" in vt or "9:16" in vt or vt in ("REEL", "STORY", "REEL_COVER") or ch == "tiktok":
            return "9:16 vertical full-bleed framing", "9:16"
        return "4:5 vertical portrait editorial framing", "4:5"

    @staticmethod
    def _clean_slide_title_text(raw: str) -> str:
        cleaned = re.sub(
            r"\(\s*(?:carrusel\s*(?:de\s*)?)?\d{1,2}\s*(?:slides?|diapositivas?|p[aá]ginas?|preguntas?|pasos?|claves?|errores?|puntos?)\s*\)",
            "",
            raw or "",
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(r"^[•\-\*→\d\.\)\s]+", "", cleaned).strip()
        return re.sub(r"\s+", " ", cleaned).strip()

    @classmethod
    def _extract_carousel_points(
        cls,
        title: str,
        body: str,
        user_idea: str | None,
        target_slides: int,
    ) -> tuple[str, list[tuple[str, str]], str]:
        """
        Extract (cover_headline, middle_points[(headline, subtext)], cta_text) from title + body + user_idea.
        Guarantees `target_slides - 2` distinct middle points without generic repetition.
        """
        clean_title = cls._clean_slide_title_text(title) or "Claves estratégicas que cambian tu ejecución"
        raw_lines: list[str] = []
        for block in re.split(r"\n+", (body or "").strip()):
            line = block.strip()
            if not line or line.startswith("#"):
                continue
            # Strip trailing hashtag cluster
            line = re.sub(r"(?:\s+#\w+){2,}\s*$", "", line).strip()
            if len(line) >= 12:
                raw_lines.append(line)

        cta_line = ""
        cta_keywords = ("dm", "comenta", "escríbeme", "escribeme", "mensaje", "guarda", "sígueme", "sigueme", "comparte", "link", "enlace")
        if raw_lines and any(k in raw_lines[-1].lower() for k in cta_keywords):
            cta_line = raw_lines.pop(-1)

        # Expand paragraphs into distinct points if we need more middle slides
        needed_middle = max(1, target_slides - 2)
        candidate_points: list[str] = []
        for line in raw_lines:
            cleaned = re.sub(r"^[💭🔎⚡💡👉🔥✅📌•\-\*→]+\s*", "", line).strip()
            if not cleaned:
                continue
            if cleaned.lower().rstrip(" 👇.") == clean_title.lower().rstrip(" 👇."):
                continue
            # Skip opening line if it mainly echoes the cover title words
            title_words = {w for w in re.findall(r"[a-záéíóúñ]{4,}", clean_title.lower())}
            line_words = {w for w in re.findall(r"[a-záéíóúñ]{4,}", cleaned.lower())}
            if title_words and len(title_words & line_words) >= max(2, int(len(title_words) * 0.65)) and len(cleaned) < 120:
                continue

            # Expand colon + comma-separated enumerations (e.g. "está en el resto: A, B, C y D.")
            if ":" in cleaned:
                after_colon = cleaned.split(":", 1)[1].strip().rstrip(".")
                comma_items = [
                    c.strip()
                    for c in re.split(r",\s+|\s+y\s+(?=(?:con\s+)?qu[eé]|cu[aá]n|c[oó]mo|si\s|a\s+nombre|d[oó]nde)", after_colon, flags=re.IGNORECASE)
                    if len(c.strip()) >= 14
                ]
                if len(comma_items) >= 3:
                    for item_txt in comma_items:
                        cap = item_txt[0].upper() + item_txt[1:]
                        candidate_points.append(cap)
                    continue

            if len(raw_lines) < needed_middle and len(cleaned) > 130:
                sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) >= 18]
                candidate_points.extend(sents)
            else:
                candidate_points.append(cleaned)

        if user_idea and user_idea.strip() and len(candidate_points) < needed_middle:
            idea_sents = [
                s.strip()
                for s in re.split(r"(?<=[.!?])\s+|\n+", user_idea.strip())
                if len(s.strip()) >= 15
            ]
            for s in idea_sents:
                if s not in candidate_points:
                    candidate_points.append(s)

        # Deduplicate preserving order
        unique_points: list[str] = []
        seen_norm: set[str] = set()
        for pt in candidate_points:
            norm = re.sub(r"\W+", "", pt.lower())[:48]
            if norm and norm not in seen_norm:
                seen_norm.add(norm)
                unique_points.append(pt)

        # Fallback complementary angles derived from clean_title if post body was ultra-short
        angle_templates = [
            (f"El cuello de botella oculto en {clean_title[:38].lower()}", "Dónde se pierde realmente el tiempo y el margen operativo cada semana."),
            ("Diagnóstico real frente a intuición", "Lo que ocurre en la práctica diaria cuando escalas sin estructura repetible."),
            ("La palanca que desbloquea el sistema", "Automatizar y estandarizar el flujo crítico antes de añadir más volumen."),
            ("Contraste: proceso manual vs sistema limpio", "Menos fricción administrativa y más foco en decisiones de alto impacto."),
            ("Cómo implementarlo paso a paso", "Empieza por la tarea más repetitiva y mide horas recuperadas desde el día 1."),
            ("Error frecuente que frena resultados", "Intentar abarcar diez herramientas a la vez en lugar de consolidar un flujo único."),
            ("Métrica clave de validación", "Evalúa impacto real en retención, respuesta y conversión cualificada."),
            ("Resultado compuesto a 30 días", "Un sistema bien diseñado trabaja de forma predecible sin quemar al equipo."),
        ]

        middle_pairs: list[tuple[str, str]] = []
        for idx in range(needed_middle):
            if idx < len(unique_points):
                pt = unique_points[idx]
                # Split into short punchy headline + subtext
                parts = re.split(r"[:—–\-]\s+|\.\s+", pt, maxsplit=1)
                if len(parts) == 2 and 10 <= len(parts[0]) <= 68:
                    hl = cls._clean_slide_title_text(parts[0])[:68]
                    sub = parts[1].strip()[:140]
                else:
                    words = cls._clean_slide_title_text(pt).split()
                    hl = " ".join(words[:8])[:64] + ("…" if len(words) > 8 else "")
                    sub = pt[:140]
                middle_pairs.append((hl, sub))
            else:
                tpl = angle_templates[(idx - len(unique_points)) % len(angle_templates)]
                middle_pairs.append(tpl)

        if not cta_line:
            kw_match = re.search(r"[\"«']([A-ZÁÉÍÓÚÑ0-9]{3,16})[\"»']", body or "")
            if kw_match:
                kw = kw_match.group(1)
                cta_line = f"Comenta «{kw}» o escríbeme por DM y te envío el recurso paso a paso."
            else:
                cta_line = "Guarda este carrusel y escríbeme por DM si quieres aplicarlo en tu negocio."

        return clean_title[:72], middle_pairs, cta_line[:140]

    @classmethod
    def _visual_scene_for_concept(
        cls,
        concept_text: str,
        slide_idx: int,
        role: str,
        user_idea: str | None = None,
    ) -> tuple[str, str, str]:
        """
        Map Spanish concept + slide role + index to (focal_subject_en, lighting_en, composition_en)
        so every slide gets a distinct, metaphorical high-craft scene.
        """
        low = f"{concept_text} {user_idea or ''}".lower()

        # Domain-specific metaphorical props
        domain_subject = ""
        if any(k in low for k in ("whatsapp", "mensaje", "dm", "inbox", "chat", "coment")):
            domain_subject = "translucent smoked-glass message cards converging into a single precision fiber-optic channel"
        elif any(k in low for k in ("hora", "tiempo", "agenda", "reloj", "seman", "saturad")):
            domain_subject = "an architectural brushed-titanium chronometer mechanism releasing a clean luminous cyan light beam"
        elif any(k in low for k in ("fontaner", "electricist", "servicio", "oficio", "taller", "instalador", "pyme")):
            domain_subject = "precision anodized industrial tools arranged in minimalist symmetry beside a sleek dark glass tablet console"
        elif any(k in low for k in ("agente", "ia", "llm", "ollama", "automatiz", "n8n", "flujo", "workflow", "sistema")):
            domain_subject = "interconnected obsidian geometric nodes linked by crisp cyan laser conduits and a warm amber core cube"
        elif any(k in low for k in ("cliente", "venta", "lead", "embudo", "factur", "presupuest", "ingres")):
            domain_subject = "an architectural stepped obsidian prism filtering scattered warm sparks into a focused cyan beam"
        elif any(k in low for k in ("video", "reel", "guion", "camara", "cámara", "contenido", "hook", "gancho")):
            domain_subject = "a cinema prime anamorphic lens barrel catching electric cyan and warm amber studio reflections"
        elif any(k in low for k in ("dato", "métrica", "metrica", "analítica", "analitica", "ctr", "retenci")):
            domain_subject = "sculptural dark-glass ascending bars with one standout glowing amber-cyan monolithic peak"

        scene_archetypes = [
            (
                "a dramatic monolithic obsidian sculpture cracked open to reveal a precision glowing cyan crystalline core",
                "high-contrast chiaroscuro rim lighting with electric cyan #22D3EE edge glow and subtle warm amber #F59E0B practical key light",
                "heroic centered low-angle composition, 50mm f/1.8 prime lens, shallow depth of field, generous clean dark negative space in upper third",
            ),
            (
                "a minimalist dark slate studio tabletop contrasting tangled matte cables on the left transforming into a single crisp glowing cyan optic line on the right",
                "directional split studio lighting, cool cyan #22D3EE fill against deep obsidian #070B14 shadows with warm amber specular highlights",
                "editorial overhead 45-degree isometric composition, 35mm rectilinear lens, razor-sharp focus, clean geometric balance",
            ),
            (
                "precision interlocking matte-black brass and smoked-glass gears aligning around a luminous cyan axis",
                "crisp volumetric side lighting with cyan #22D3EE and warm amber #F59E0B rim accents on brushed metal textures",
                "macro architectural close-up, 85mm f/2.0 lens, shallow bokeh background in deep #070B14 obsidian",
            ),
            (
                "an optical crystal prism resting on black basalt, refracting chaotic light into a single disciplined electric cyan trajectory",
                "dramatic studio spotlight cutting through dark obsidian #070B14 atmosphere with subtle amber #F59E0B caustics",
                "rule-of-thirds editorial still life, crisp reflections, ultra-clean minimalist framing",
            ),
            (
                "a sleek architectural switch and tactile metal dial clicked into locked position with an amber-cyan indicator glow",
                "moody product-photography rim lighting, obsidian #070B14 studio backdrop, soft cyan #22D3EE halo",
                "tight eye-level industrial design shot, 60mm macro lens, crisp micro-contrast",
            ),
            (
                "three levitating smoked-glass slabs stacked in ascending architectural harmony, illuminated from beneath by cyan light",
                "clean edge-lit studio illumination in #070B14 obsidian space with warm amber #F59E0B accent reflections",
                "three-quarter architectural perspective, balanced negative space, editorial magazine aesthetic",
            ),
            (
                "a precision compass needle in brushed gunmetal locking onto true north with a glowing cyan and warm amber ring",
                "focused top-down dramatic key light with subtle cyan #22D3EE rim highlights on dark obsidian slate",
                "minimalist geometric close-up, crisp shadows, luxury editorial art direction",
            ),
            (
                "a clean architectural bridge of luminous cyan glass spanning across a dark obsidian chasm toward a warm amber beacon",
                "cinematic atmospheric rim light, deep #070B14 shadows, balanced cyan #22D3EE and amber #F59E0B glow",
                "symmetrical wide editorial perspective with calm negative space",
            ),
        ]

        if role == "HOOK_COVER":
            base_subj, light, comp = scene_archetypes[0]
            focal = f"{domain_subject} framed as {base_subj}" if domain_subject else base_subj
            return focal, light, comp
        if role == "CTA":
            focal = (
                "a minimalist matte-obsidian portal doorway and luminous cyan-amber key emblem inviting action on a sleek studio pedestal"
                if not domain_subject
                else f"a sleek matte-obsidian studio pedestal presenting a glowing cyan-amber key beside {domain_subject}"
            )
            light = "warm inviting amber #F59E0B key glow paired with crisp electric cyan #22D3EE rim light against deep #070B14 obsidian"
            comp = "clean centered iconic closing shot, 50mm prime lens, generous calm dark margin for visual closure"
            return focal, light, comp

        arch_subj, light, comp = scene_archetypes[(slide_idx % (len(scene_archetypes) - 1)) + 1]
        focal = f"{domain_subject}, styled with {arch_subj}" if domain_subject and slide_idx == 2 else (
            arch_subj if slide_idx % 2 == 1 or not domain_subject else f"{arch_subj} echoing {domain_subject}"
        )
        return focal, light, comp

    @classmethod
    def build_provider_visual_prompt(
        cls,
        *,
        headline: str,
        subtext: str = "",
        channel: str = "Instagram",
        visual_type: str = "CAROUSEL",
        provider: str = "z_image",
        role: str = "SINGLE",
        slide_number: int = 1,
        total_slides: int = 1,
        user_idea: str | None = None,
    ) -> str:
        """Build a provider-tailored visual prompt (zero HTTP calls, deterministic high craft)."""
        prov = (provider or "z_image").strip().lower()
        framing_en, ratio_code = cls._resolve_visual_framing(visual_type, channel)
        focal_en, lighting_en, comp_en = cls._visual_scene_for_concept(
            f"{headline} {subtext}", slide_number, role, user_idea=user_idea
        )
        idea_hint = ""
        if user_idea and user_idea.strip():
            clean_idea = re.sub(r"\s+", " ", user_idea.strip())[:140]
            idea_hint = f" Inspired by visual concept: {clean_idea}."

        if prov == "z_image":
            return (
                f"Editorial high-craft studio art photography for {channel} ({role.lower().replace('_', ' ')}), "
                f"featuring {focal_en}.{idea_hint} "
                f"{lighting_en}. {comp_en}, {framing_en} ({ratio_code}). "
                f"Color palette: deep obsidian #070B14 background, electric cyan #22D3EE accents, subtle warm amber #F59E0B contrast. "
                f"Ultra-crisp materials, tactile editorial realism, pure visual composition, "
                f"no text overlays, no words, no letters, no watermarks, no gibberish letters."
            )

        slide_badge = (
            f"Slide {slide_number}/{total_slides} ({role})"
            if total_slides > 1
            else f"{visual_type.upper()} for {channel}"
        )
        short_hl = cls._clean_slide_title_text(headline)[:68]
        short_sub = re.sub(r"\s+", " ", (subtext or "").strip())[:120]
        sub_clause = f" Supporting concise point: '{short_sub}'." if short_sub else ""
        return (
            f"Editorial minimalist {visual_type.lower()} design for {channel} ({slide_badge}), {framing_en} ({ratio_code}). "
            f"Dark obsidian #070B14 studio canvas with electric cyan #22D3EE and warm amber #F59E0B Swiss-grid accents. "
            f"Crisp Spanish headline badge: '{short_hl}'.{sub_clause} "
            f"Central visual metaphor: {focal_en}.{idea_hint} "
            f"High-contrast clean visual hierarchy, generous margins, zero clutter, no watermarks, no gibberish text."
        )

    @staticmethod
    def _enforce_zimage_clean_prompt(prompt_text: str, framing_en: str) -> str:
        """Ensure Z-Image-Turbo prompts never ask for embedded paragraphs and always carry anti-gibberish guards."""
        cleaned = (prompt_text or "").strip()
        lower = cleaned.lower()
        guards: list[str] = []
        if "#070b14" not in lower and "obsidian" not in lower:
            guards.append("deep obsidian #070B14 studio palette with electric cyan #22D3EE and warm amber #F59E0B accents")
        if framing_en.split()[0] not in lower:
            guards.append(framing_en)
        if "no text" not in lower and "no words" not in lower:
            guards.append("no text overlays, no watermarks, no gibberish letters")
        if guards:
            cleaned = f"{cleaned.rstrip('. ')}. {', '.join(guards)}."
        return cleaned

    async def prepare_visual_prompts(
        self,
        title: str,
        body: str,
        channel: str = "Instagram",
        visual_type: str = "CAROUSEL",
        provider: str = "z_image",
        mode: str = "single",
        user_idea: str | None = None,
        slide_count: int = 6,
        creator_profile: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Prepare single or multi-slide carousel visual prompts using `visual_prompt_director` Skill + active LLM,
        with a fast, high-craft deterministic skill-based fallback tailored per image engine.
        """
        eff_mode = "carousel_plan" if (mode or "").strip().lower() == "carousel_plan" else "single"
        prov = (provider or "z_image").strip().lower()
        ch = (channel or "Instagram").strip() or "Instagram"
        vt = (visual_type or ("CAROUSEL" if eff_mode == "carousel_plan" else "INFOGRAPHIC")).strip().upper()
        framing_en, ratio_code = self._resolve_visual_framing(vt, ch)

        detected_slides = self._detect_explicit_slide_count(title, user_idea)
        if eff_mode == "carousel_plan":
            target_slides = detected_slides if detected_slides is not None else max(3, min(10, int(slide_count or 6)))
        else:
            target_slides = 1

        cover_hl, middle_points, cta_text = self._extract_carousel_points(
            title=title,
            body=body,
            user_idea=user_idea,
            target_slides=max(3, target_slides) if eff_mode == "carousel_plan" else 3,
        )

        def _default_slide_objective(role_code: str, slide_num: int, total: int) -> str:
            if role_code == "HOOK_COVER":
                return "Portada: captar la atención en 1 segundo y lograr que deslicen"
            if role_code == "CTA":
                return "Cierre: conseguir que comenten o te escriban por mensaje privado"
            if role_code == "PROOF":
                return "Prueba / Resumen: reforzar confianza antes del cierre"
            return f"Idea #{max(1, slide_num - 1)}: explicar un punto clave de forma directa y fácil"

        # Build deterministic baseline slides first (used if offline or if LLM omits/duplicates slides)
        det_slides: list[dict[str, Any]] = []
        if eff_mode == "single":
            first_sub = middle_points[0][1] if middle_points else (body or "").strip()[:130]
            single_prompt = self.build_provider_visual_prompt(
                headline=cover_hl,
                subtext=first_sub,
                channel=ch,
                visual_type=vt,
                provider=prov,
                role="HOOK_COVER",
                slide_number=1,
                total_slides=1,
                user_idea=user_idea,
            )
            det_slides.append(
                {
                    "slide_number": 1,
                    "role": "HOOK_COVER",
                    "objective": "Captar la atención en el feed y acompañar la idea principal del post",
                    "headline": cover_hl,
                    "subtext": first_sub,
                    "prompt": single_prompt,
                }
            )
        else:
            det_slides.append(
                {
                    "slide_number": 1,
                    "role": "HOOK_COVER",
                    "objective": _default_slide_objective("HOOK_COVER", 1, target_slides),
                    "headline": cover_hl,
                    "subtext": "Desliza para ver cada punto paso a paso →",
                    "prompt": self.build_provider_visual_prompt(
                        headline=cover_hl,
                        subtext="Portada magnética de alto contraste",
                        channel=ch,
                        visual_type=vt,
                        provider=prov,
                        role="HOOK_COVER",
                        slide_number=1,
                        total_slides=target_slides,
                        user_idea=user_idea,
                    ),
                }
            )
            for idx, (m_hl, m_sub) in enumerate(middle_points[: target_slides - 2], start=2):
                role_label = "PROOF" if (idx == target_slides - 1 and target_slides >= 5) else "VALUE"
                det_slides.append(
                    {
                        "slide_number": idx,
                        "role": role_label,
                        "objective": _default_slide_objective(role_label, idx, target_slides),
                        "headline": m_hl,
                        "subtext": m_sub,
                        "prompt": self.build_provider_visual_prompt(
                            headline=m_hl,
                            subtext=m_sub,
                            channel=ch,
                            visual_type=vt,
                            provider=prov,
                            role=role_label,
                            slide_number=idx,
                            total_slides=target_slides,
                            user_idea=user_idea,
                        ),
                    }
                )
            cta_hl = "Siguiente paso: aplícalo hoy"
            kw_m = re.search(r"(?:escr[íi]beme|comenta)\s+([A-ZÁÉÍÓÚÑ0-9]{3,18})", f"{cta_text} {body or ''}", flags=re.IGNORECASE)
            if not kw_m:
                kw_m = re.search(r"[\"«']([A-ZÁÉÍÓÚÑ0-9]{3,16})[\"»']", f"{cta_text} {body or ''}")
            if kw_m:
                cta_hl = f"Escríbeme «{kw_m.group(1).upper()}» por privado"
            elif "dm" in cta_text.lower() or "privado" in cta_text.lower():
                cta_hl = "Escríbeme por privado y te lo paso"
            det_slides.append(
                {
                    "slide_number": target_slides,
                    "role": "CTA",
                    "objective": _default_slide_objective("CTA", target_slides, target_slides),
                    "headline": cta_hl,
                    "subtext": cta_text,
                    "prompt": self.build_provider_visual_prompt(
                        headline=cta_hl,
                        subtext=cta_text,
                        channel=ch,
                        visual_type=vt,
                        provider=prov,
                        role="CTA",
                        slide_number=target_slides,
                        total_slides=target_slides,
                        user_idea=user_idea,
                    ),
                }
            )

        provider_instructions = (
            "Motor destino: `z_image` (Z-Image-Turbo difusión local). Redacta TODOS los campos `prompt` en INGLÉS rico en dirección de arte "
            "(sujeto focal metafórico concreto, objetos físicos, iluminación de estudio chiaroscuro, cámara/lente, paleta obsidiana #070B14 + cian #22D3EE + ámbar cálido #F59E0B, "
            f"encuadre {ratio_code} `{framing_en}`), PROHIBIENDO texto incrustado (`no text overlays, no watermarks, no gibberish letters`)."
            if prov == "z_image"
            else f"Motor destino: `{prov}` (generación editorial multimodal con soporte tipográfico). Redacta prompts de diseño editorial / infografía limpia con jerarquía visual clara, badge de titular corto en español, estética estudio obsidiana #070B14 + cian #22D3EE + ámbar #F59E0B y composición {ratio_code} (`{framing_en}`)."
        )

        llm_user_prompt = (
            f"Actúa como `visual_prompt_director` para una pieza visual en {ch} (tipo: {vt}, modo: {eff_mode}, total slides: {target_slides}).\n"
            f"{provider_instructions}\n\n"
            f"TÍTULO DEL POST: {title or cover_hl}\n"
            f"CUERPO DEL POST:\n{(body or '').strip()[:2800]}\n"
            f"IDEA VISUAL DEL CREADOR (opcional): {user_idea or 'Ninguna especificada; propón la mejor metáfora visual editorial.'}\n\n"
            f"Reglas obligatorias:\n"
            f"- Si modo es `carousel_plan`, genera exactamente {target_slides} slides: Slide 1 (`HOOK_COVER`), Slides 2..{max(2, target_slides - 1)} (`VALUE` o `PROOF`, un concepto distinto del post por slide, NUNCA repitas el mismo prompt genérico entre slides) y Slide {target_slides} (`CTA` alineado al cierre/DM).\n"
            f"- Si modo es `single`, genera 1 slide en `slides` y pon su prompt como `prompt` principal.\n"
            f"Devuelve EXCLUSIVAMENTE JSON válido con esta estructura exacta:\n"
            '{"prompt": "...", "negative_prompt": "blurry, deformed, watermark, gibberish text, cluttered, neon slop, stock photo cliché", '
            '"headline_suggestion": "...", "visual_notes": "...", '
            '"slides": [{"slide_number": 1, "role": "HOOK_COVER", "objective": "Objetivo claro en español sencillo", "headline": "Título corto visible en la slide", "subtext": "Frase breve de apoyo visible en la slide", "prompt": "..."}]}'
        )

        parsed, provider_used = await self._invoke_json(
            "visual_prompt_director",
            llm_user_prompt,
            creator_profile=creator_profile,
        )

        slides_out: list[dict[str, Any]] = det_slides
        headline_suggestion = cover_hl
        visual_notes = (
            f"Dirección de arte optimizada para {ch} ({ratio_code}) en motor "
            f"{'Z-Image-Turbo (difusión limpia sin texto incrustado para superponer titular nítido)' if prov == 'z_image' else prov}: "
            f"paleta obsidiana #070B14 + cian #22D3EE + ámbar #F59E0B"
            + (f" · Plan narrativo de {target_slides} slides (Hook → Valor/Prueba → CTA)." if eff_mode == "carousel_plan" else ".")
        )
        negative_prompt = DEFAULT_VISUAL_NEGATIVE_PROMPT

        if parsed and isinstance(parsed, dict):
            raw_slides = parsed.get("slides")
            if isinstance(raw_slides, list) and len(raw_slides) >= (target_slides if eff_mode == "carousel_plan" else 1):
                built_llm_slides: list[dict[str, Any]] = []
                seen_prompts: set[str] = set()
                for idx in range(target_slides):
                    item = raw_slides[idx] if idx < len(raw_slides) and isinstance(raw_slides[idx], dict) else {}
                    fallback_item = det_slides[idx]
                    expected_role = (
                        "HOOK_COVER"
                        if idx == 0
                        else ("CTA" if eff_mode == "carousel_plan" and idx == target_slides - 1 else str(item.get("role") or fallback_item["role"]))
                    )
                    s_hl = str(item.get("headline") or fallback_item["headline"]).strip()[:80]
                    s_sub = str(item.get("subtext") or item.get("subheadline") or fallback_item["subtext"]).strip()[:160]
                    s_prompt = str(item.get("prompt") or "").strip()
                    norm_p = re.sub(r"\W+", "", s_prompt.lower())
                    if len(s_prompt) < 35 or norm_p in seen_prompts:
                        s_prompt = fallback_item["prompt"]
                        norm_p = re.sub(r"\W+", "", s_prompt.lower())
                    if prov == "z_image":
                        s_prompt = self._enforce_zimage_clean_prompt(s_prompt, framing_en)
                    seen_prompts.add(norm_p)
                    s_obj = str(item.get("objective") or fallback_item.get("objective") or "").strip()[:140]
                    built_llm_slides.append(
                        {
                            "slide_number": idx + 1,
                            "role": expected_role,
                            "objective": s_obj,
                            "headline": s_hl,
                            "subtext": s_sub,
                            "prompt": s_prompt,
                        }
                    )
                slides_out = built_llm_slides
            elif eff_mode == "single" and isinstance(parsed.get("prompt"), str) and len(str(parsed["prompt"]).strip()) >= 35:
                p_single = str(parsed["prompt"]).strip()
                if prov == "z_image":
                    p_single = self._enforce_zimage_clean_prompt(p_single, framing_en)
                slides_out = [
                    {
                        "slide_number": 1,
                        "role": "HOOK_COVER",
                        "headline": str(parsed.get("headline_suggestion") or cover_hl).strip()[:80],
                        "subtext": det_slides[0]["subtext"],
                        "prompt": p_single,
                    }
                ]

            if isinstance(parsed.get("headline_suggestion"), str) and parsed["headline_suggestion"].strip():
                headline_suggestion = parsed["headline_suggestion"].strip()[:80]
            elif slides_out:
                headline_suggestion = slides_out[0]["headline"]

            if isinstance(parsed.get("visual_notes"), str) and parsed["visual_notes"].strip():
                visual_notes = parsed["visual_notes"].strip()[:400]

            if isinstance(parsed.get("negative_prompt"), str) and parsed["negative_prompt"].strip():
                negative_prompt = parsed["negative_prompt"].strip()[:300]

        primary_prompt = slides_out[0]["prompt"] if slides_out else det_slides[0]["prompt"]

        return {
            "ok": True,
            "mode": eff_mode,
            "prompt": primary_prompt,
            "negative_prompt": negative_prompt,
            "headline_suggestion": headline_suggestion,
            "visual_notes": visual_notes,
            "skills_applied": list(VISUAL_DIRECTOR_SKILLS),
            "engine_used": provider_used,
            "slides": slides_out,
        }

    async def compute_embedding_hybrid(self, text: str, dims: int = 1536) -> list[float]:
        """Compute semantic vector via Ollama (bge-m3 padded/projected to dims) or deterministic fallback."""
        cfg = self._effective_settings()
        if cfg["active_provider"] in ("auto", "ollama"):
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.post(
                        f"{cfg['ollama_base_url']}/api/embeddings",
                        headers=self._ollama_headers(cfg["ollama_api_key"]),
                        json={"model": cfg["ollama_embedding_model"], "prompt": text},
                    )
                    if resp.status_code == 200:
                        emb = resp.json().get("embedding")
                        if isinstance(emb, list) and len(emb) > 0:
                            # Align dimension cleanly to 1536 for pgvector Vector(1536)
                            vec = [float(x) for x in emb[:dims]]
                            if len(vec) < dims:
                                vec.extend([0.0] * (dims - len(vec)))
                            return vec
            except Exception:
                pass
        return compute_deterministic_embedding(text, dims=dims)


_router_singleton: HybridLLMRouter | None = None


def get_llm_router() -> HybridLLMRouter:
    global _router_singleton
    if _router_singleton is None:
        _router_singleton = HybridLLMRouter()
    return _router_singleton
