"""Hybrid Skill-Aware LLM Router facade delegating to modular `app.services.llm.*` components."""

from __future__ import annotations

import logging
import os
import time
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.url_safety import sanitize_upstream_error
from app.schemas.contracts import (
    ABPackagingVariant,
    ConversionGoal,
    DurationPreset,
    LLMConfigResponse,
    LLMConfigUpdateRequest,
    LLMProviderMode,
    LLMTestConnectionResponse,
    TAMClassification,
    TwoColumnScriptBlock,
)
from app.services.llm.content_tasks import (
    chat_refine_idea_task,
    evaluate_idea_with_ai_task,
    generate_hooks_with_skill_task,
    generate_structured_script_task,
)
from app.services.llm.linkedin_polisher import polish_linkedin_post_task, to_unicode_bold
from app.services.llm.social_optimizer import optimize_platform_copy_task
from app.services.llm.skill_loader import (
    AGENT_DEFINITIONS,
    DEFAULT_VISUAL_NEGATIVE_PROMPT,
    RECOMMENDED_LOCAL_MODELS,
    SKILL_PACK_MAP,
    VISUAL_DIRECTOR_SKILLS,
    SkillPromptLoader,
)
from app.services.llm.transport import (
    extract_json_object as _extract_json_object,
    invoke_anthropic_json,
    invoke_gemini_json,
    invoke_openai_compatible_json,
    load_runtime_overrides,
    ollama_headers,
    persist_overrides_to_db,
    pick_installed_chat_model,
    probe_ollama_endpoint,
    save_runtime_overrides,
    stream_ollama_chat,
    sync_overrides_from_db,
)
from app.services.llm.visual_director import (
    build_provider_visual_prompt_text,
    clean_slide_title_text,
    detect_explicit_slide_count,
    enforce_zimage_clean_prompt,
    extract_carousel_points,
    prepare_visual_prompts_task,
    resolve_visual_framing,
    visual_scene_for_concept,
)

logger = logging.getLogger("ace.llm_router")

__all__ = [
    "AGENT_DEFINITIONS",
    "DEFAULT_VISUAL_NEGATIVE_PROMPT",
    "HybridLLMRouter",
    "RECOMMENDED_LOCAL_MODELS",
    "SKILL_PACK_MAP",
    "SkillPromptLoader",
    "VISUAL_DIRECTOR_SKILLS",
    "get_llm_router",
]


class HybridLLMRouter:
    """Routes Skill-augmented inference to Ollama Local, Anthropic Claude, OpenAI-compatible, or deterministic fallback."""

    def __init__(self) -> None:
        self.loader = SkillPromptLoader()
        self._runtime_overrides: dict[str, Any] = load_runtime_overrides()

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
            "gemini_api_key": str(
                ov.get("gemini_api_key")
                or os.environ.get("GEMINI_API_KEY")
                or os.environ.get("GOOGLE_API_KEY")
                or ""
            ),
        }

    @staticmethod
    def _ollama_headers(api_key: str | None = None) -> dict[str, str]:
        return ollama_headers(api_key)

    @staticmethod
    def _pick_installed_chat_model(preferred: str, available: list[str]) -> str:
        return pick_installed_chat_model(preferred, available)

    async def sync_from_db(self, db: Any) -> None:
        await sync_overrides_from_db(db, self._runtime_overrides)

    async def persist_to_db(self, db: Any) -> None:
        await persist_overrides_to_db(db, self._runtime_overrides)

    def get_config_response(
        self,
        *,
        ollama_reachable: bool = False,
        ollama_models_detected: list[str] | None = None,
    ) -> LLMConfigResponse:
        cfg = self._effective_settings()
        mode = (
            LLMProviderMode(cfg["active_provider"])
            if cfg["active_provider"] in LLMProviderMode._value2member_map_
            else LLMProviderMode.AUTO
        )

        effective = mode.value
        if mode == LLMProviderMode.AUTO:
            if cfg.get("gemini_api_key") and ollama_reachable:
                effective = f"gemini (gemini-2.5-flash) -> ollama ({cfg['ollama_model']}) fallback"
            elif cfg.get("gemini_api_key"):
                effective = "gemini (gemini-2.5-flash) -> cloud/deterministic fallback"
            elif ollama_reachable:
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
            gemini_key_configured=bool(cfg.get("gemini_api_key")),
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
        for key in ("ollama_api_key", "anthropic_api_key", "openai_compatible_api_key"):
            if key in updates and (not updates[key] or "***" in str(updates[key]) or "••••" in str(updates[key])):
                updates.pop(key)
        self._runtime_overrides.update(updates)
        save_runtime_overrides(self._runtime_overrides)
        return self.get_config_response()

    async def probe_ollama(
        self,
        base_url: str | None = None,
        api_key: str | None = None,
    ) -> dict[str, Any]:
        cfg = self._effective_settings()
        url = (base_url or cfg["ollama_base_url"]).rstrip("/")
        if api_key is None:
            eff_key = cfg["ollama_api_key"]
        elif "***" in api_key or not api_key.strip():
            eff_key = ""
        else:
            eff_key = api_key.strip()
        return await probe_ollama_endpoint(url, eff_key)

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
                    message=f"Error conectando a Claude API: {sanitize_upstream_error(exc)}",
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
        num_predict: int | None = None,
    ) -> str:
        return await stream_ollama_chat(
            base_url=base_url,
            api_key=api_key,
            model_name=model_name,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            num_predict=num_predict or 1600,
        )

    async def _invoke_json(
        self,
        agent_id: str,
        user_prompt: str,
        creator_profile: dict[str, Any] | None = None,
        max_tokens: int | None = None,
    ) -> tuple[dict[str, Any] | None, str]:
        cfg = self._effective_settings()
        mode = cfg["active_provider"]
        if mode == "deterministic":
            return None, "deterministic"

        system_prompt = self.loader.build_agent_system_prompt(agent_id, creator_profile)
        attempts = ["gemini", "ollama", "anthropic", "openai_compatible"] if mode == "auto" else [mode]

        for provider in attempts:
            if provider == "ollama":
                probe = await self.probe_ollama(cfg["ollama_base_url"])
                if not probe["reachable"]:
                    continue
                model_name = self._pick_installed_chat_model(cfg["ollama_model"], probe.get("models") or [])
                try:
                    content = await self._ollama_chat_stream(
                        base_url=cfg["ollama_base_url"],
                        api_key=cfg["ollama_api_key"],
                        model_name=model_name,
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        temperature=0.4,
                        num_predict=max_tokens or 1600,
                    )
                    if content:
                        parsed = _extract_json_object(content)
                        if parsed:
                            return parsed, f"ollama:{model_name}"
                except Exception as exc:
                    logger.warning("Ollama inference fallback triggered: %s", sanitize_upstream_error(exc))

            elif provider == "gemini" and cfg.get("gemini_api_key"):
                try:
                    parsed = await invoke_gemini_json(
                        api_key=cfg["gemini_api_key"],
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        max_output_tokens=max_tokens or 4096,
                    )
                    if parsed:
                        return parsed, "gemini:gemini-2.5-flash"
                except Exception as exc:
                    logger.warning("Gemini inference fallback triggered: %s", sanitize_upstream_error(exc))

            elif provider == "anthropic" and cfg["anthropic_api_key"]:
                try:
                    parsed = await invoke_anthropic_json(
                        api_key=cfg["anthropic_api_key"],
                        model=cfg["anthropic_model"],
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        max_tokens=max_tokens or 4096,
                    )
                    if parsed:
                        return parsed, f"anthropic:{cfg['anthropic_model']}"
                except Exception as exc:
                    logger.warning("Anthropic inference fallback triggered: %s", sanitize_upstream_error(exc))

            elif provider == "openai_compatible" and cfg["openai_compatible_api_key"]:
                try:
                    parsed = await invoke_openai_compatible_json(
                        base_url=cfg["openai_compatible_base_url"],
                        api_key=cfg["openai_compatible_api_key"],
                        model=cfg["openai_compatible_model"],
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                    )
                    if parsed:
                        return parsed, f"openai_compatible:{cfg['openai_compatible_model']}"
                except Exception as exc:
                    logger.warning("OpenAI-compatible inference fallback triggered: %s", sanitize_upstream_error(exc))

        return None, "deterministic"

    async def generate_structured_script(
        self,
        topic: str,
        preset: DurationPreset,
        goal: ConversionGoal,
        wpm_rate: int = 140,
        creator_profile: dict[str, Any] | None = None,
    ) -> tuple[list[TwoColumnScriptBlock], list[ABPackagingVariant], str, str]:
        return await generate_structured_script_task(
            self._invoke_json,
            topic=topic,
            preset=preset,
            goal=goal,
            wpm_rate=wpm_rate,
            creator_profile=creator_profile,
        )

    async def generate_hooks_with_skill(
        self,
        concept_title: str,
        impact: float,
        confidence: float,
        ease: float,
        tam_classification: TAMClassification = TAMClassification.CORE_80,
        creator_profile: dict[str, Any] | None = None,
    ) -> tuple[Any, str]:
        cfg = self._effective_settings()
        return await generate_hooks_with_skill_task(
            self._invoke_json,
            active_provider=cfg["active_provider"],
            concept_title=concept_title,
            impact=impact,
            confidence=confidence,
            ease=ease,
            tam_classification=tam_classification,
            creator_profile=creator_profile,
        )

    async def evaluate_idea_with_ai(
        self,
        concept_title: str,
        context_notes: str | None = None,
        creator_profile: dict[str, Any] | None = None,
        target_platforms: list[str] | None = None,
    ) -> tuple[dict[str, Any], str]:
        cfg = self._effective_settings()
        return await evaluate_idea_with_ai_task(
            self._invoke_json,
            active_provider=cfg["active_provider"],
            concept_title=concept_title,
            context_notes=context_notes,
            creator_profile=creator_profile,
            target_platforms=target_platforms,
        )

    async def chat_refine_idea(
        self,
        messages: list[dict[str, str]],
        creator_profile: dict[str, Any] | None = None,
        current_title: str | None = None,
        current_context: str | None = None,
        target_platforms: list[str] | None = None,
        preferred_format: str = "TEXT_AND_VIDEO",
    ) -> dict[str, Any]:
        cfg = self._effective_settings()
        return await chat_refine_idea_task(
            self._invoke_json,
            active_provider=cfg["active_provider"],
            messages=messages,
            creator_profile=creator_profile,
            current_title=current_title,
            current_context=current_context,
            target_platforms=target_platforms,
            preferred_format=preferred_format,
        )

    @staticmethod
    def _to_unicode_bold(text: str) -> str:
        return to_unicode_bold(text)

    async def polish_linkedin_post(self, **kwargs: Any) -> dict[str, Any]:
        return await polish_linkedin_post_task(self, **kwargs)

    async def optimize_platform_copy(self, **kwargs: Any) -> dict[str, Any]:
        return await optimize_platform_copy_task(self, **kwargs)

    @staticmethod
    def _detect_explicit_slide_count(title: str, user_idea: str | None = None) -> int | None:
        return detect_explicit_slide_count(title, user_idea)

    @staticmethod
    def _resolve_visual_framing(visual_type: str, channel: str) -> tuple[str, str]:
        return resolve_visual_framing(visual_type, channel)

    @staticmethod
    def _clean_slide_title_text(raw: str) -> str:
        return clean_slide_title_text(raw)

    @classmethod
    def _extract_carousel_points(cls, title: str, body: str, user_idea: str | None, target_slides: int) -> tuple[str, list[tuple[str, str]], str]:
        return extract_carousel_points(title, body, user_idea, target_slides)

    @classmethod
    def _visual_scene_for_concept(cls, concept_text: str, slide_idx: int, role: str, user_idea: str | None = None) -> tuple[str, str, str]:
        return visual_scene_for_concept(concept_text, slide_idx, role, user_idea=user_idea)

    @classmethod
    def build_provider_visual_prompt(cls, **kwargs: Any) -> str:
        return build_provider_visual_prompt_text(**kwargs)

    @staticmethod
    def _enforce_zimage_clean_prompt(prompt_text: str, framing_en: str) -> str:
        return enforce_zimage_clean_prompt(prompt_text, framing_en)

    async def prepare_visual_prompts(self, **kwargs: Any) -> dict[str, Any]:
        return await prepare_visual_prompts_task(self._invoke_json, **kwargs)


_router_singleton: HybridLLMRouter | None = None


def get_llm_router() -> HybridLLMRouter:
    global _router_singleton
    if _router_singleton is None:
        _router_singleton = HybridLLMRouter()
    return _router_singleton
