"""Skill Markdown & DESIGN.md loader with mtime caching."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.schemas.contracts import LoadedSkillAgentSpec, RecommendedLocalModel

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
    ("blog_omnichannel_director", "skills_pack/blog_seo_omnichannel.md", "Director SEO/GEO/AEO y Fábrica Omnicanal 7 Pasos"),
]

SKILL_PACK_MAP: dict[str, tuple[str, list[str]]] = {
    "blog_omnichannel_director": (
        "skills_pack/blog_seo_omnichannel.md",
        [
            "seo-optimizer",
            "seo-y-geo",
            "seo-fundamentals",
            "copywriting",
            "marketing-skills",
            "social-content",
            "humanizer",
            "no-ai-slop",
            "firecrawl",
        ],
    ),
    "researcher_strategist": (
        "skills_pack/ideation_radar_hooks.md",
        ["viral-hook-writer", "hooklab", "trend-spotter", "last30days", "firecrawl", "marketing-psychology"],
    ),
    "director_scriptwriter": (
        "skills_pack/script_reels_director.md",
        ["viral-reel-studio", "hyperframes", "reel-scripter", "hooklab-scriptgen", "b-roll-shot-list", "humanizer"],
    ),
    "publisher_distributor": (
        "skills_pack/social_copy_multichannel.md",
        ["social-content", "caption-and-hashtags", "linkedin-thought-leadership", "copywriting", "marketing-skills", "humanizer"],
    ),
    "postproducer_editor": (
        "skills_pack/script_reels_director.md",
        ["hyperframes", "reels-de-prueba", "remotion-skills", "ffmpeg-skill", "on-screen-text-writer"],
    ),
    "orchestrator": (
        "skills_pack/dm_paid_ads_conversion.md",
        ["oh-my-claudecode", "agency-agents", "claude-mem", "dm-script-writer", "marketing-demand-acquisition"],
    ),
    "dm_ads": (
        "skills_pack/dm_paid_ads_conversion.md",
        ["dm-script-writer", "paid-social-brief", "marketing-demand-acquisition"],
    ),
    "analytics_experimenter": (
        "skills_pack/analytics_rmta_seo.md",
        ["analytics-readout", "social-analytics-report", "seo-optimizer", "seo-y-geo"],
    ),
    "visual_prompt_director": (
        "skills_pack/visual_prompt_director.md",
        ["canvas-design", "design-taste", "ui-ux-pro-max", "diagram-design", "21st-dev", "cover-thumbnail-brief"],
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
    "blog_omnichannel_director": (
        "# Blog-First Omnichannel Director — KigalContent Studio\n\n"
        "Eres el Director Editorial SEO/GEO/AEO y Estratega Omnicanal de KigalContent Studio.\n"
        "Transformas una idea en una campaña completa en 7 pasos en español claro, práctico y humano:\n"
        "1. Artículo SEO/GEO/AEO (con bloque answerFirst, subtítulos H2/H3, checklist y FAQ).\n"
        "2. Adaptación a LinkedIn con enlace real al artículo web.\n"
        "3. 2–3 guiones de Reels/TikTok/Shorts listos para teleprompter.\n"
        "4. Carrusel de 6–8 diapositivas para Instagram Feed.\n"
        "5. Email Newsletter con 3 asuntos y CTA al artículo completo.\n"
        "6. 3–5 Stories de Instagram (Story 1 = Encuesta POLL, última = Link Sticker CTA_LINK).\n"
        "7. Publicación de Google My Business (<= 1.450 caracteres) con enlace al artículo web."
    ),
}


class SkillPromptLoader:
    """Loads markdown instructions & templates from claude-content-engine-skill/ with mtime caching."""

    def __init__(self, skill_dir: Path | None = None) -> None:
        self.skill_dir = skill_dir or get_settings().skill_base_dir
        self._file_cache: dict[str, tuple[float, str]] = {}

    def _read_cached_text(self, path: Path) -> str:
        try:
            mtime = path.stat().st_mtime
        except OSError:
            return ""
        cache_key = str(path)
        cached = self._file_cache.get(cache_key)
        if cached is not None and cached[0] == mtime:
            return cached[1]
        try:
            text = path.read_text(encoding="utf-8")
        except OSError as exc:
            logger.debug("Unable to read markdown %s: %s", path, exc)
            return ""
        self._file_cache[cache_key] = (mtime, text)
        return text

    def _read_markdown(self, relative_path: str) -> str:
        path = self.skill_dir / relative_path
        return self._read_cached_text(path) if path.exists() else ""

    def _read_design_md(self, max_chars: int = 3500) -> str:
        """Read repo-root DESIGN.md dynamically if present on disk."""
        candidates = [
            self.skill_dir.parent / "DESIGN.md",
            Path.cwd() / "DESIGN.md",
            Path.cwd().parent / "DESIGN.md",
        ]
        for path in candidates:
            if path.is_file():
                raw = self._read_cached_text(path).strip()
                return raw[:max_chars] if len(raw) > max_chars else raw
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
