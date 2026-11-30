# SKILLS.md — KigalContent

> Skills universales del workspace → ver [`c:\Repos\SKILLS.md`](file:///c:/Repos/SKILLS.md)  
> Sistema visual y tokens de diseño → ver [`c:\Repos\kigalcontent\DESIGN.md`](file:///c:/Repos/kigalcontent/DESIGN.md)  
> Este archivo documenta únicamente el catálogo activo de skills, mapeo de funcionalidades, pipelines visuales/IA y checklist específicos de **KigalContent**.

---

## 1 · Arquitectura de Skills en KigalContent (3 Capas)

KigalContent opera con tres niveles complementarios de skills para separar la inferencia en vivo del producto web, las capacidades globales de ingeniería/diseño del agente y el flujo editorial aislado de cuentas de Instagram:

| Capa | Ruta | Cuándo actúa |
|------|------|--------------|
| **1. Skill Packs de Producción (Runtime & Agente)** | [`claude-content-engine-skill/skills_pack/`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack) + [`agents/`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/agents) | Reglas condensadas de alta señal (ES/EN) para Kike Gallego (`@kikegallego_`), cargadas por `HybridLLMRouter` (`Ollama` / `Claude` / `OpenAI-compat`) y por agentes al generar prompts visuales, ganchos, guiones AV, copy multicanal, flujos DM/Ads y auditorías RMT-A. |
| **2. Skills Globales del Agente** | [`C:\Users\Usuario\.agents\skills\`](file:///C:/Users/Usuario/.agents/skills) | Activas en sesiones de desarrollo y curación sobre la raíz del monorepo (`frontend/`, `backend/`, `DESIGN.md`, `gemini-api-dev`, `design-taste`, `humanizer`, `reels-de-prueba`, etc.). |
| **3. Skills Aisladas de Instagram Studio** | [`studio/.agents/skills/`](file:///c:/Repos/kigalcontent/studio/.agents/skills) (66 skills) | Cargadas a propósito cuando Claude Code abre sesión en `c:\Repos\kigalcontent\studio\` para operar lotes semanales (`/semana`, `/publicar`, `HookLab`, suite Ootto) por cuenta en `studio/proyectos/<cuenta>/`. |

---

## 2 · Mapa Completo: Funcionalidad de KigalContent → Skills Activas

| Módulo / Herramienta en KigalContent | Componentes / Servicios Clave | Skill Pack (`skills_pack/`) | Skills Base (`.agents/skills/` y `studio/.agents/skills/`) |
|--------------------------------------|-------------------------------|-----------------------------|------------------------------------------------------------|
| **Radar de Tendencias, Triaje PYME & ICE Scoring** | `KanbanPipelineBoard.tsx`, `domain_engines.py`, `ice_scorer.py`, `HookLab/ingest.py` | [`ideation_radar_hooks.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/ideation_radar_hooks.md) | `trend-spotter`, `viral-hook-writer`, `hooklab`, `hook-mining`, `ab-hook-tester`, `marketing-psychology`, `competitor-teardown` |
| **Script Studio AV (2 Columnas), Teleprompter & B-Roll** | `ScriptStudioView.tsx`, `MasterScriptVisor.tsx`, `TeleprompterModal.tsx`, `MobileSafeZoneSimulator.tsx` | [`script_reels_director.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/script_reels_director.md) | `reel-scripter`, `hooklab-scriptgen`, `on-screen-text-writer`, `b-roll-shot-list`, `humanizer` |
| **Reels de Prueba (Huella Única Anti-Penalización)** | `media_pipeline.py` (FFmpeg `-14 LUFS`, `silencedetect`), `RemotionShortComposition.tsx`, `studio/` | [`script_reels_director.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/script_reels_director.md) | `reels-de-prueba`, `reel-builder`, `reel-analyzer`, `video-downloader` |
| **Thumbnail & Cover Studio + Carruseles 4:5 + IA Visual** | `ThumbnailCoverStudio.tsx`, `zimage_service.py`, `studio/open-carrusel/` (Puppeteer) | [`visual_prompt_director.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/visual_prompt_director.md) | `canvas-design`, `design-taste`, `design-taste-frontend`, `carousel-builder`, `viral-carousel`, `cover-thumbnail-brief`, `senior-prompt-engineer`, `gemini-api-dev`, `algorithmic-art`, `theme-factory`, `brand-guidelines` |
| **Visores Multicanal, Copy & Publicación HITL Tier 2/3** | `*PlatformVisor.tsx` (IG, LI, TT, YT, X), `PublishingAndHitlView.tsx`, `MetricoolPostComposerModal.tsx`, `studio/meta/ig.mjs` | [`social_copy_multichannel.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/social_copy_multichannel.md) | `social-content`, `caption-and-hashtags`, `linkedin-thought-leadership`, `copywriting`, `humanizer`, `cross-platform-reformatter`, `publicar`, `semana` |
| **KigalChat Auto-DM, Paid Social B2B & Outbound** | `KigalChatDMAutomationHub.tsx`, `bot/`, `AdsCampaignStudioView.tsx`, `LinkedInB2BAdsPanel.tsx`, `linkedin_ads.py` | [`dm_paid_ads_conversion.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/dm_paid_ads_conversion.md) | `dm-script-writer`, `comment-responder`, `paid-social-brief`, `utm-campaign-plan`, `marketing-demand-acquisition`, `cold-email` |
| **Bucle Cerrado RMT-A, Calendario Calor & SEO** | `ClosedLoopAnalyticsView.tsx`, `MetricoolCalendarView.tsx`, `metrics_analyzer.py`, `publishing_scheduler.py` | [`analytics_rmta_seo.md`](file:///c:/Repos/kigalcontent/claude-content-engine-skill/skills_pack/analytics_rmta_seo.md) | `analytics-readout`, `social-analytics-report`, `best-time-scheduler`, `seo-optimizer`, `hooklab-seo`, `hooklab-dashboard`, `content-audit` |
| **UI/UX Pro NLE & Prototipado Frontend** | `globals.css`, `AstryxPrimitives.tsx`, `StudioNavigationDrawer.tsx`, `StudioTopBar.tsx` | — (regido por [`DESIGN.md`](file:///c:/Repos/kigalcontent/DESIGN.md)) | `design-taste`, `design-taste-frontend`, `frontend-design`, `web-design-guidelines`, `tailwind-patterns`, `vercel-react-best-practices`, `web-artifacts-builder` |

---

## 3 · Skills Globales Recién Auditadas e Instaladas (`.agents/skills/`)

Auditadas en texto plano bajo el protocolo de seguridad **Snyk ToxicSkills** (ver [`c:\Repos\SKILLS.md#L721-L724`](file:///c:/Repos/SKILLS.md#L721-L724): cero prompt injection, cero lectura de credenciales `.env`/`~/.ssh`, cero exfiltración de red y limpieza de hooks de shell no verificados):

| Skill | Ruta local | Fuente oficial | Uso concreto en KigalContent |
|-------|------------|----------------|------------------------------|
| **`gemini-api-dev`** | `C:\Users\Usuario\.agents\skills\gemini-api-dev\SKILL.md` | `google-gemini/gemini-skills` (Oficial Google) | Integración actualizada del SDK `google-genai` / `@google/genai` (>= 3.2.0), Interactions API, **Gemini Nano Banana 2.1 (`gemini-nano-banana-2.1`)** / `gemini-3-pro-image` para infografías y portadas, `gemini-3.5-transcribe` y `gemini-decision-1`. |
| **`algorithmic-art`** | `C:\Users\Usuario\.agents\skills\algorithmic-art\SKILL.md` | `anthropics/skills` (Oficial Anthropic) | Fondos generativos deterministas con semilla (`p5.js` / flow fields / sistemas geométricos técnicos) para activos visuales abstractos sin clichés de difusión. |
| **`web-artifacts-builder`** | `C:\Users\Usuario\.agents\skills\web-artifacts-builder\SKILL.md` | `anthropics/skills` (Oficial Anthropic) | Prototipado rápido de artefactos interactivos autocontenidos (React + Tailwind + Radix/shadcn) para previsualizar calculadoras, slides o micro-herramientas de `kigaldev.com`. |
| **`design-taste-frontend`** | `C:\Users\Usuario\.agents\skills\design-taste-frontend\SKILL.md` | `Leonxlnx/taste-skill` v2.5.1 *(sanitizada sin bloque `hooks:`)* | Reglas anti-slop de maquetación, bordes simétricos, jerarquía de una sección por pantalla y prohibición de violeta/lavanda IA; complementa `design-taste`. |

---

## 4 · Pipeline Visual Dual y Actores Apify — Patrones del Proyecto

### A. Selección de Motor Visual (`visual_prompt_director.md` + `zimage_service.py`)

```python
# Regla de enrutamiento de prompts visuales en KigalContent:
# 1. Z-Image-Turbo (GPU local Radeon 780M Vulkan / Túnel MiniPC — 0,00 €/img)
#    Modelo: z_image_turbo-Q8_0.gguf + Qwen3-4B-Instruct-2507-Q8_0.gguf (cfg=1.0, steps=8)
#    -> Usar escena física descriptiva en inglés (60-110 palabras), paleta #070B14 + #22D3EE + #F59E0B,
#       40% espacio negativo oscuro. PROHIBIDO pedir frases/párrafos en español dentro de la difusión.
#
# 2. Gemini Nano Banana 2.1 (gemini-nano-banana-2.1) / GPT Images / Open Carrusel (Puppeteer)
#    -> Usar para composición editorial 4:5 (1080x1350), diagramas estructurados y slides con jerarquía
#       tipográfica Space Grotesk + IBM Plex Sans + IBM Plex Mono.
```

### B. Regla CSS para Liquid Glass (`globals.css`)

```css
/* Derivar tintes translúcidos SIEMPRE en oklab (nunca en oklch con neutros puros) */
--kc-panel-elevated: color-mix(in oklab, var(--kc-surface) 86%, var(--kc-panel));
--kc-accent-border: color-mix(in oklab, var(--kc-accent) 44%, var(--kc-border));
```

### C. Actores de Automatización Apify e Ingesta Empírica

| Actor / Herramienta | Identificador / Ruta | Uso en KigalContent |
|---------------------|----------------------|---------------------|
| **HookLab URL Ingest** | `studio/HookLab/ingest.py` (`APIFY_TOKEN`) | Extrae transcripción, miniatura y KPIs reales (`views`, `likes`, `comments`, `shares`) de Reels/TikTok/Shorts referentes para puntuar checklist `7/7` y extraer activos reutilizables en `hooks.db`. |
| **Google Search Scraper** | `apify/google-search-scraper` | Investigación en vivo de SERPs, AI Overviews y preguntas frecuentes de gerentes de PYME en España (`hooklab-seo` + `ideation_radar_hooks`). |
| **Meta Brand Collaboration** | `apify/meta-brand-collaboration-scraper` | Inteligencia competitiva de creatividades y colaboraciones activas en Meta Ad Library antes de armar un `paid-social-brief`. |
| **Link Prospecting Tool** | `apify/link-prospecting-tool` | Detección de medios y directorios B2B del nicho industrial/tecnológico español para autoridad orgánica de `kikegallego.com` y `kigaldev.com`. |

---

## Integraciones y Credenciales (referencias, no valores)

> Nunca escribir valores reales en el chat, commits ni archivos fuera de `.env` / `studio/proyectos/<cuenta>/.env` (ignorados en git). Si las credenciales sociales están vacías, el backend opera automáticamente en **Modo Sandbox / Studio Local** sin caídas.

| Servicio / Subsistema | Variable de Entorno | Dónde se consume |
|-----------------------|---------------------|------------------|
| **API Backend URL (Frontend)** | `NEXT_PUBLIC_API_URL` | `frontend/src/lib/api.ts` (Vercel → Railway/Cloud Run/Local) |
| **Supabase PostgreSQL + pgvector** | `DATABASE_URL` | `backend/app/db/session.py`, `bot/` (tablas `bot_*`) |
| **Cloudflare R2 Media Vault (S3)** | `S3_ENDPOINT_URL`, `S3_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_REGION` | `backend/app/services/storage_s3.py` |
| **Upstash Redis (Caché / Colas)** | `REDIS_URL` | `backend/app/workers/celery_app.py` |
| **Inferencia Local MiniPC / Túnel** | `LLM_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_EMBEDDING_MODEL`, `OLLAMA_API_KEY` | `backend/app/services/skill_llm_router.py`, `zimage_service.py` |
| **Z-Image-Turbo Vulkan Local** | `ZIMAGE_DIR` *(default `C:\ai\stable-diffusion`)* | `backend/app/services/zimage_service.py` |
| **Modelos Cloud (Anthropic / Gemini / OpenAI-compat)** | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `GEMINI_API_KEY`, `OPENAI_COMPATIBLE_BASE_URL`, `OPENAI_COMPATIBLE_API_KEY` | `backend/app/services/skill_llm_router.py`, `studio/` |
| **Seguridad HITL Tier 2/3 & Auth** | `HITL_HMAC_SECRET`, `JWT_SECRET_KEY` | `backend/app/core/security.py` |
| **Instagram / Meta Graph API Oficial** | `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_BUSINESS_ACCOUNT_ID` | `backend/app/services/social_connectors.py`, `studio/meta/ig.mjs`, `bot/` |
| **YouTube / TikTok / LinkedIn APIs** | `YOUTUBE_ACCESS_TOKEN`, `TIKTOK_ACCESS_TOKEN`, `LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_PERSON_URN` | `backend/app/services/social_connectors.py`, `linkedin_ads.py` |
| **Ingesta Google Drive & Apify** | `GOOGLE_DRIVE_API_KEY`, `APIFY_TOKEN` | `backend/app/services/google_drive.py`, `studio/HookLab/ingest.py` |

---

## Checklist antes de deploy

- [ ] **Build Frontend limpio:** `cd frontend && npm run build` pasa sin errores de TypeScript ni roturas de `@remotion/player` / `@astryxdesign/core` (`.npmrc` con `legacy-peer-deps=true` intacto).
- [ ] **Suite Backend y Motor Canónico en verde:** `cd backend && ./.venv/Scripts/pytest tests -v` y `python -m unittest discover -s claude-content-engine-skill/tests -p "test_*.py" -v`.
- [ ] **Seguridad HITL y Secretos:** Confirmar que `HITL_HMAC_SECRET` y `JWT_SECRET_KEY` usan valores aleatorios de producción (≥ 32 caracteres) y que ningún `.env`, `.ollama_tunnel_token` ni `studio/proyectos/*/.env` aparece en `git status`.
- [ ] **Cumplimiento Meta / Instagram Anti-Baneo:** Verificar que toda publicación o respuesta automática pasa exclusivamente por la API oficial (`social_connectors.py` / `studio/meta/ig.mjs` / `bot/`) con aprobación humana explícita de Kike; cero automatización de navegador sobre `instagram.com`.
- [ ] **Control Anti-Slop Visual y Editorial (`DESIGN.md` + `skills_pack/`):**
  - Prompts hacia `z_image` sin párrafos en español incrustados y respetando zona segura `9:16` (12% sup. / 20% inf.) o `4:5` (`1080x1350`).
  - Textos pasados por reglas `humanizer`: cero rayas largas (`—`), cero *«no es X, es Y»*, cero promesas financieras y declaración explícita de *«enlace de afiliado»* en piezas del Pilar 3.
- [ ] **Auditoría Snyk ToxicSkills en nuevas skills:** Cualquier `SKILL.md` externo añadido en el futuro ha sido leído en texto plano verificando ausencia de prompt injection, lectura de credenciales o hooks de shell no autorizados.
