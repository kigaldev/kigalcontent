import type { InspirationReferenceItem } from "@/lib/api";
import type {
  BlogTargetSite,
  CampaignKit,
  CampaignStepId,
  CreatorProfile,
  IdeaStudyPayload,
} from "@/types/engine";

export type TargetAiTool = "claude_code" | "codex";
export type VideoEditEngineOption = "hyperframes" | "ffmpeg_whisper" | "remotion";

export interface SiteServiceItem {
  path: string;
  label: string;
  ctaLabel: string;
}

export interface SiteRuntimeMeta {
  siteId: "kikegallego" | "kigaldev";
  domain: string;
  brandName: string;
  subtitle: string;
  publicBase: string;
  localRepoPath: string;
  stackSummary: string;
  contentPathRule: string;
  editorialTone: string;
  services: SiteServiceItem[];
}

export const SITE_SERVICES_CATALOG: Record<"kikegallego" | "kigaldev", SiteRuntimeMeta> = {
  kikegallego: {
    siteId: "kikegallego",
    domain: "kikegallego.com",
    brandName: "Kike Gallego",
    subtitle: "Estrategia empresarial, criterio directivo y pymes",
    publicBase: "https://kikegallego.com/guias",
    localRepoPath: "C:\\Repos\\kigalweb",
    stackSummary: "React 19 + Vite 6 (web personal estratégica / dirección)",
    contentPathRule:
      "Revisa la colección de guías/artículos existente en `C:\\Repos\\kigalweb` manteniendo exactamente la estética, tipografía y componentes de la web.",
    editorialTone:
      "Dirección estratégica, criterio ejecutivo, rentabilidad, gobierno tecnológico y toma de decisiones para gerentes de pymes españolas.",
    services: [
      {
        path: "/analisis-ejecutivo",
        label: "Análisis Ejecutivo (Diagnóstico estratégico)",
        ctaLabel: "Solicitar Análisis Ejecutivo en kikegallego.com →",
      },
      {
        path: "/mapa-estrategico",
        label: "Mapa Estratégico Tecnológico",
        ctaLabel: "Ver Mapa Estratégico en kikegallego.com →",
      },
      {
        path: "/direccion-tecnologica",
        label: "Dirección Tecnológica (CTO Part-time)",
        ctaLabel: "Conocer Dirección Tecnológica en kikegallego.com →",
      },
      {
        path: "/consejero-de-cabecera",
        label: "Consejero de Cabecera",
        ctaLabel: "Ver Consejero de Cabecera en kikegallego.com →",
      },
      {
        path: "/formacion",
        label: "Formación para Equipos y Directivos",
        ctaLabel: "Solicitar Formación en kikegallego.com →",
      },
      {
        path: "/contacto",
        label: "Contacto directo",
        ctaLabel: "Hablar con Kike Gallego →",
      },
    ],
  },
  kigaldev: {
    siteId: "kigaldev",
    domain: "kigaldev.com",
    brandName: "Kigaldev",
    subtitle: "Automatización de operaciones, IA aplicada y web",
    publicBase: "https://kigaldev.com/recursos",
    localRepoPath: "C:\\Repos\\kigaldevWeb",
    stackSummary: "Next.js 16 + Tailwind CSS + GSAP (automatización, IA aplicada y web)",
    contentPathRule:
      "Crea el artículo Markdown en `C:\\Repos\\kigaldevWeb\\content\\blog\\<slug>.md` con el frontmatter oficial (`title`, `seoTitle`, `description`, `answerFirst`, `keyword`, `date`, `servicioRelacionado`, `casoRelacionado`).",
    editorialTone:
      "Implementación práctica, flujos automatizados, arquitectura limpia, tiempos reales de ejecución y conversión web sin humo.",
    services: [
      {
        path: "/servicios/automatizacion-operaciones",
        label: "Automatización de Operaciones e IA",
        ctaLabel: "Ver Automatización de Operaciones en kigaldev.com →",
      },
      {
        path: "/servicios/conversion-web",
        label: "Web, CRO y Captación B2B",
        ctaLabel: "Ver Conversión Web en kigaldev.com →",
      },
      {
        path: "/recursos/checklist-automatizacion",
        label: "Checklist de Automatización (Recurso)",
        ctaLabel: "Abrir Checklist de Automatización en kigaldev.com →",
      },
      {
        path: "/presupuesto",
        label: "Calculadora / Solicitud de Presupuesto",
        ctaLabel: "Calcular presupuesto en kigaldev.com →",
      },
      {
        path: "/contacto",
        label: "Contacto técnico Kigaldev",
        ctaLabel: "Contactar con Kigaldev →",
      },
    ],
  },
};

export function recommendTargetSiteClient(
  title: string,
  notes = ""
): "kikegallego" | "kigaldev" {
  const hay = `${title} ${notes}`.toLowerCase();
  const stratTerms = [
    "empresas españolas",
    "grandes compañías",
    "pyme",
    "pymes",
    "estrateg",
    "dirección",
    "directivo",
    "gerente",
    "ceo",
    "cto",
    "madurez",
    "competitividad",
    "adopción",
    "brecha",
    "mercado",
    "consejero",
    "formación",
    "presupuesto",
    "rentabilidad",
    "estudio",
    "informe",
    "%",
  ];
  const techTerms = [
    "automatiz",
    "onboarding",
    "n8n",
    "make.com",
    "webhook",
    "api",
    "código",
    "codigo",
    "software",
    "cro",
    "landing",
    "claude",
    "openai",
    "gemini",
    "ollama",
    "qwen",
    "workflow",
    "arquitectura",
    "fastapi",
    "next.js",
    "herramienta",
  ];
  const stratScore = stratTerms.reduce((acc, term) => acc + (hay.includes(term) ? 2 : 0), 0);
  let techScore = techTerms.reduce((acc, term) => acc + (hay.includes(term) ? 2 : 0), 0);
  if (hay.includes("inteligencia artificial") || /\bia\b/.test(hay)) {
    techScore += 1;
  }
  return stratScore > techScore ? "kikegallego" : "kigaldev";
}

export function slugifyBlogClient(text: string): string {
  const clean = (text || "articulo")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return clean || "articulo";
}

export interface TargetSitesResolution {
  mode: BlogTargetSite;
  primary: SiteRuntimeMeta;
  secondary: SiteRuntimeMeta | null;
  displayDomain: string;
  shortLabel: string;
  editorialAdaptation: string;
}

export function resolveSiteMeta(
  kit?: CampaignKit | null,
  explicitSite?: BlogTargetSite
): SiteRuntimeMeta {
  const resolved = resolveTargetSites(kit, explicitSite);
  return resolved.primary;
}

export function resolveTargetSites(
  kit?: CampaignKit | null,
  explicitSite?: BlogTargetSite
): TargetSitesResolution {
  const rawMode =
    explicitSite ??
    kit?.article_payload?.target_site ??
    kit?.article_payload?.idea_study?.target_site;

  let mode: BlogTargetSite;
  if (rawMode === "both" || rawMode === "kikegallego" || rawMode === "kigaldev") {
    mode = rawMode;
  } else {
    const probeUrl = (kit?.article_url || "").toLowerCase();
    mode = probeUrl.includes("kikegallego.com") ? "kikegallego" : "kigaldev";
  }

  if (mode === "both") {
    return {
      mode: "both",
      primary: SITE_SERVICES_CATALOG.kigaldev,
      secondary: SITE_SERVICES_CATALOG.kikegallego,
      displayDomain: "kikegallego.com + kigaldev.com",
      shortLabel: "Ambas webs",
      editorialAdaptation:
        "Publicación dual coordinada con cross-linking: en kikegallego.com se enfoca en criterio directivo, ROI y gestión de cambio; en kigaldev.com se enfoca en arquitectura técnica, automatización y ejecución práctica sin duplicar contenido (cero canibalización SEO).",
    };
  }

  if (mode === "kikegallego") {
    return {
      mode: "kikegallego",
      primary: SITE_SERVICES_CATALOG.kikegallego,
      secondary: null,
      displayDomain: "kikegallego.com",
      shortLabel: "kikegallego.com",
      editorialAdaptation:
        "Enfoque estratégico y de negocio para kikegallego.com: prioridad a rentabilidad, criterio de dirección, decisiones de equipo y competitividad de pymes (evitando jerga de programación innecesaria).",
    };
  }

  return {
    mode: "kigaldev",
    primary: SITE_SERVICES_CATALOG.kigaldev,
    secondary: null,
    displayDomain: "kigaldev.com",
    shortLabel: "kigaldev.com",
    editorialAdaptation:
      "Enfoque técnico aplicado para kigaldev.com: prioridad a automatización operativa, flujos conectados (n8n/APIs/IA), arquitectura limpia, tiempos reales y conversión web.",
  };
}

export interface ChannelPromptSpec {
  id: CampaignStepId;
  num: number;
  shortTitle: string;
  channelTitle: string;
  analyticsChannelLabel: string;
  mission: string;
  agents: Array<{ name: string; role: string }>;
  skills: string[];
  connectors: string[];
  deliverable: string;
  qualityChecklist: string[];
}

export interface ResolvedChannelSpec extends ChannelPromptSpec {
  activeSummaryChips: string[];
}

export const CHANNEL_PROMPT_SPECS: Record<CampaignStepId, ChannelPromptSpec> = {
  article: {
    id: "article",
    num: 1,
    shortTitle: "Blog Web",
    channelTitle: "Artículo Blog Web (SEO + GEO + AEO + Publicación)",
    analyticsChannelLabel: "Blog Web",
    mission:
      "Investigar datos reales, redactar el artículo pilar (>= 750 palabras, zero AI slop) e integrarlo en el repositorio web elegido.",
    agents: [
      {
        name: "Agente 1 — Investigador SEO / GEO / AEO",
        role: "Valida intención de búsqueda real con Firecrawl, fija keyword principal y redacta answerFirst (40–60 palabras).",
      },
      {
        name: "Agente 2 — Redactor Editorial Humano",
        role: "Redacta >= 750 palabras sin clichés de IA, con casos reales, bloque CTA al servicio y ## Preguntas frecuentes.",
      },
      {
        name: "Agente 3 — Integrador Web, Portada & QA",
        role: "Publica en el repositorio destino manteniendo la estética y valida build/typecheck.",
      },
    ],
    skills: [
      "seo-optimizer",
      "SEO y GEO",
      "seo-fundamentals",
      "copywriting",
      "humanizer",
      "No AI Slop (/no-ai-slop)",
      "design-taste",
      "Web design guidelines",
    ],
    connectors: ["Firecrawl (MCP)", "Context7 (MCP)", "Chrome MCP", "claude-mem", "Canvas design", "RTK"],
    deliverable:
      "Artículo publicado en el repositorio destino + portada 16:9 coherente + URL canónica confirmada.",
    qualityChecklist: [
      "Extensión mínima >= 750 palabras reales (cero relleno ni frases cortadas).",
      "answerFirst entre 40 y 60 palabras en la apertura.",
      "Bloque CTA natural enlazando al servicio seleccionado.",
      "Sección ## Preguntas frecuentes con 3–5 Q&A reales dentro del cuerpo.",
      "Build/typecheck en verde en el repositorio web destino.",
    ],
  },
  linkedin: {
    id: "linkedin",
    num: 2,
    shortTitle: "LinkedIn",
    channelTitle: "Publicación B2B de Autoridad en LinkedIn",
    analyticsChannelLabel: "LinkedIn",
    mission:
      "Transformar la tesis del artículo en un post de LinkedIn de alta retención listo para copiar y pegar que lleve tráfico al artículo web.",
    agents: [
      {
        name: "Agente 1 — Estratega de Hook & Copywriter B2B",
        role: "Diseña 1 hook <= 135 caracteres antes de '...ver más' + cuerpo con ritmo claro y viñetas •.",
      },
      {
        name: "Agente 2 — Editor Anti-Slop & Auditor de Formato",
        role: "Pasa humanizer y /no-ai-slop, elimina Markdown crudo (** / ##) y valida enlace y CTA.",
      },
    ],
    skills: ["copywriting", "Marketing Skills", "social-content", "marketing-psychology", "humanizer", "No AI Slop (/no-ai-slop)", "Agency agents"],
    connectors: ["Firecrawl (MCP)", "claude-mem"],
    deliverable:
      "1) Hook <= 135c, 2) Cuerpo limpio listo para copiar, 3) 1er Comentario con enlace y 4) 3–4 hashtags sobrios.",
    qualityChecklist: [
      "Hook <= 135 caracteres completos.",
      "Cero símbolos Markdown (** o ##); usar texto plano + viñetas •.",
      "Enlace exacto al artículo colocado según la opción elegida.",
      "140–240 palabras con ritmo escaneable para móvil.",
    ],
  },
  reels: {
    id: "reels",
    num: 3,
    shortTitle: "Reels (x3)",
    channelTitle: "Guiones & Postproducción de Reels 9:16 (IG + TikTok + Shorts)",
    analyticsChannelLabel: "Reels / Vídeo",
    mission:
      "Generar guiones grabables de alto impacto y/o editar grabaciones en bruto a vertical 9:16 con subtítulos dinámicos.",
    agents: [
      {
        name: "Agente 1 — Guionista de Ganchos 0–3s & Ritmo Oral",
        role: "Redacta guiones hablados naturales en bloques de 2 columnas.",
      },
      {
        name: "Agente 2 — Postproductor Audio & Director Visual 9:16",
        role: "Monta vídeo vertical 1080×1920 con subtítulos y zona segura.",
      },
    ],
    skills: ["Hyperframes", "viral-reel-studio", "reels-de-prueba", "design-taste", "humanizer", "Last30days"],
    connectors: ["HyperFrames CLI", "FFmpeg / ffprobe", "Faster-Whisper", "Higgsfield", "yt-dlp", "RTK"],
    deliverable:
      "Guiones grabables + captions IG/TikTok/YT Shorts o MP4 editado 1080×1920.",
    qualityChecklist: [
      "Gancho 0–3s directo sin intros genéricas.",
      "Zona segura 9:16 respetada (15% sup / 25% inf / 18% der libre).",
      "Captions específicos para IG Reels, TikTok y YT Shorts.",
    ],
  },
  carousel: {
    id: "carousel",
    num: 4,
    shortTitle: "Carrusel IG",
    channelTitle: "Carrusel Editorial 4:5 (1080×1350) para Instagram",
    analyticsChannelLabel: "Instagram Carrusel",
    mission:
      "Convertir las claves del artículo en un carrusel exportado en archivos PNG 1080×1350 + caption de Instagram.",
    agents: [
      {
        name: "Agente 1 — Estratega de Retención por Slides",
        role: "Diseña Cover + Slides de Valor + CTA final.",
      },
      {
        name: "Agente 2 — Diseñador Editorial & Infográfico (1080×1350)",
        role: "Maqueta las láminas en formato 4:5 siguiendo el Banco de Inspiración.",
      },
      {
        name: "Agente 3 — Auditor Visual & Exportación",
        role: "Verifica cada PNG con Chrome MCP / Playwright y entrega el caption.",
      },
    ],
    skills: ["canvas-design", "design-taste", "UI UX Pro Max", "frontend-design", "social-content", "humanizer"],
    connectors: ["Chrome MCP", "Playwright", "21st.dev", "RTK"],
    deliverable:
      "Carpeta con PNG 1080×1350 verificados + Caption de Instagram.",
    qualityChecklist: [
      "Láminas exactamente a 1080×1350 px (ratio 4:5) sin cortes.",
      "Slide 1 <= 8 palabras de impacto.",
      "Última slide CTA hacia la guía web.",
    ],
  },
  email: {
    id: "email",
    num: 5,
    shortTitle: "Email",
    channelTitle: "Newsletter Resumen para Base de Datos (Hostinger / Airtable / Brevo)",
    analyticsChannelLabel: "Email Newsletter",
    mission:
      "Escribir un email breve y cercano de persona a persona que consiga apertura y clics o respuestas reales.",
    agents: [
      {
        name: "Agente 1 — Especialista en Asuntos y Entregabilidad",
        role: "Crea 3 asuntos <= 55c y preview text <= 90c sin spam.",
      },
      {
        name: "Agente 2 — Copywriter de Newsletter Personal",
        role: "Redacta 150–220 palabras en texto plano y HTML limpio.",
      },
    ],
    skills: ["email-composer", "copywriting", "Marketing Skills", "marketing-psychology", "humanizer", "No AI Slop (/no-ai-slop)"],
    connectors: ["claude-mem"],
    deliverable:
      "3 Asuntos, Preview text, versión Texto plano + HTML responsive limpio.",
    qualityChecklist: [
      "Asuntos <= 55 caracteres completos y naturales.",
      "Cuerpo entre 140 y 220 palabras de tú a tú.",
      "HTML compatible con Hostinger Webmail / Brevo.",
    ],
  },
  stories: {
    id: "stories",
    num: 6,
    shortTitle: "Stories IG",
    channelTitle: "Secuencia de Stories Interactivas (1080×1920)",
    analyticsChannelLabel: "Instagram Stories",
    mission:
      "Secuencia corta que arranca con interacción real en Story 1 y termina llevando tráfico con sticker de Enlace hacia el artículo.",
    agents: [
      {
        name: "Agente 1 — Estratega de Retención en Stories",
        role: "Diseña Story 1 interactiva + Stories intermedias + Story final CTA_LINK.",
      },
      {
        name: "Agente 2 — Director Visual 9:16",
        role: "Prepara textos y fondos 1080×1920 respetando huecos para stickers nativos.",
      },
    ],
    skills: ["canvas-design", "design-taste", "UI UX Pro Max", "social-content", "copywriting", "humanizer"],
    connectors: ["Chrome MCP", "Playwright"],
    deliverable:
      "Secuencia numerada de Stories + textos de stickers + fondos PNG 1080×1920.",
    qualityChecklist: [
      "Story 1 obligatoriamente interactiva.",
      "Máximo 18–22 palabras por Story.",
      "Última Story obligatoriamente CTA_LINK con URL exacta.",
    ],
  },
  gmb: {
    id: "gmb",
    num: 7,
    shortTitle: "Google Maps",
    channelTitle: "Novedad Local en Google My Business (< 1.500 caracteres)",
    analyticsChannelLabel: "Google Business",
    mission:
      "Novedad enfocada a SEO local y negocio real para Google Business Profile (< 1.500 caracteres) con llamada a la acción y enlace.",
    agents: [
      {
        name: "Agente 1 — Especialista en SEO Local (GBP)",
        role: "Orienta la novedad a búsquedas locales de empresas.",
      },
      {
        name: "Agente 2 — Auditor de Longitud & Anti-Slop",
        role: "Asegura 600–1.380 caracteres reales sin cortes.",
      },
    ],
    skills: ["seo-optimizer", "SEO y GEO", "copywriting", "humanizer", "No AI Slop (/no-ai-slop)"],
    connectors: ["claude-mem"],
    deliverable:
      "Texto exacto de Novedad para Google My Business listo para copiar y pegar.",
    qualityChecklist: [
      "Longitud entre 600 y 1.380 caracteres reales.",
      "Cero frases truncadas; cierra con CTA y enlace.",
    ],
  },
  twitter: {
    id: "twitter",
    num: 8,
    shortTitle: "X / Twitter",
    channelTitle: "Post o Hilo en X / Twitter (<= 275 caracteres por tuit)",
    analyticsChannelLabel: "X / Twitter",
    mission:
      "Condensar la tesis principal en 1 tweet o hilo de 2–3 tweets contundentes sin relleno y con enlace al artículo.",
    agents: [
      {
        name: "Agente 1 — Estratega de X / Twitter",
        role: "Extrae el dato o ángulo más potente para abrir debate.",
      },
      {
        name: "Agente 2 — Auditor Estricto de 275 Caracteres",
        role: "Verifica carácter a carácter que cada tuit mida <= 275c reales.",
      },
    ],
    skills: ["social-content", "copywriting", "Last30days", "humanizer", "No AI Slop (/no-ai-slop)"],
    connectors: ["Firecrawl (MCP)", "claude-mem"],
    deliverable:
      "Tweet simple o Hilo listo para copiar con conteo verificado por tweet.",
    qualityChecklist: [
      "Cada tweet <= 275 caracteres reales.",
      "1–2 hashtags sobrios máximo.",
    ],
  },
};

export interface ChannelPromptOptions {
  targetTool: TargetAiTool;
  targetSite?: BlogTargetSite;
  servicePath?: string;
  secondaryServicePath?: string;
  linkedinLinkPlacement?: "body" | "first_comment";
  linkedinFormat?: "narrative" | "actionable_list" | "visual_diagram";
  reelsMode?: "scripts_only" | "edit_recording";
  reelsEngine?: VideoEditEngineOption;
  reelsCount?: 2 | 3;
  carouselSlides?: 6 | 7 | 8;
  carouselStyle?: "editorial_clean" | "diagram_infographic";
  emailGoal?: "article_traffic" | "direct_reply";
  storiesCount?: 3 | 4 | 5;
  storiesFirstType?: "poll" | "question_box";
  gmbPostType?: "article_update" | "local_tip";
  gmbCtaType?: "LEARN_MORE" | "BOOK" | "CALL";
  twitterMode?: "single" | "thread";
  twitterThreadCount?: 2 | 3;
  extraInstructions?: string;
}

export function resolveDynamicChannelSpec(
  step: CampaignStepId,
  options: ChannelPromptOptions,
  kit?: CampaignKit | null
): ResolvedChannelSpec {
  const base = CHANNEL_PROMPT_SPECS[step];
  const sites = resolveTargetSites(kit, options.targetSite);
  const toolLabel = options.targetTool === "codex" ? "Codex" : "Claude Code";
  const extraChip = (options.extraInstructions || "").trim() ? ["Matiz extra activo"] : [];

  switch (step) {
    case "article": {
      if (sites.mode === "both") {
        const kdevSrv =
          SITE_SERVICES_CATALOG.kigaldev.services.find((s) => s.path === options.servicePath)?.label ||
          SITE_SERVICES_CATALOG.kigaldev.services[0].label;
        const kikeSrv =
          SITE_SERVICES_CATALOG.kikegallego.services.find(
            (s) => s.path === options.secondaryServicePath
          )?.label || SITE_SERVICES_CATALOG.kikegallego.services[0].label;
        return {
          ...base,
          channelTitle: "Doble Artículo Web (kikegallego.com + kigaldev.com · Cross-Linking)",
          mission:
            "Crear 2 piezas complementarias sin canibalización SEO: enfoque directivo en kikegallego.com (C:\\Repos\\kigalweb) y guía técnica de implantación en kigaldev.com (C:\\Repos\\kigaldevWeb) enlazadas entre sí.",
          agents: [
            {
              name: "Agente 1 — Estratega SEO Dual & Anti-Canibalización",
              role: "Asigna keywords y search intent distintos para kikegallego.com (dirección/ROI) vs kigaldev.com (implementación/automatización) apoyado en Firecrawl.",
            },
            {
              name: "Agente 2 — Redactor Directivo (kikegallego.com)",
              role: `Redacta >= 750 palabras con tono ejecutivo y CTA hacia ${kikeSrv}, enlazando al caso técnico en kigaldev.com.`,
            },
            {
              name: "Agente 3 — Redactor Técnico (kigaldev.com)",
              role: `Redacta >= 750 palabras prácticas con flujo/arquitectura y CTA hacia ${kdevSrv}, referenciando el análisis directivo en kikegallego.com.`,
            },
            {
              name: "Agente 4 — Integrador Dual & Build QA",
              role: "Publica en C:\\Repos\\kigalweb y C:\\Repos\\kigaldevWeb, genera portadas coherentes y verifica ambos builds.",
            },
          ],
          activeSummaryChips: [
            `Motor: ${toolLabel}`,
            "Web: Ambas (kikegallego + kigaldev)",
            `CTA Kigaldev: ${kdevSrv.split("(")[0].trim()}`,
            `CTA Kike: ${kikeSrv.split("(")[0].trim()}`,
            ...extraChip,
          ],
          deliverable:
            "2 artículos complementarios integrados en C:\\Repos\\kigalweb y C:\\Repos\\kigaldevWeb con cross-linking y builds verificados.",
          qualityChecklist: [
            "Keywords principales diferenciadas entre kikegallego.com y kigaldev.com (cero canibalización).",
            "Cada artículo >= 750 palabras con answerFirst (40–60 palabras) y ## Preguntas frecuentes.",
            "Enlace cruzado contextual entre ambos artículos + CTA al servicio correcto en cada web.",
            "Typecheck/build en verde en ambos repositorios.",
          ],
        };
      }

      const srvLabel =
        sites.primary.services.find((s) => s.path === options.servicePath)?.label ||
        sites.primary.services[0].label;
      return {
        ...base,
        channelTitle: `Artículo Web para ${sites.primary.domain} (SEO + GEO + AEO)`,
        mission:
          sites.mode === "kikegallego"
            ? `Adaptar la idea al enfoque estratégico y directivo de kikegallego.com, redactar >= 750 palabras e integrarlo en C:\\Repos\\kigalweb.`
            : `Adaptar la idea al enfoque práctico de automatización e IA de kigaldev.com, redactar >= 750 palabras e integrarlo en C:\\Repos\\kigaldevWeb.`,
        agents: [
          {
            name: "Agente 1 — Investigador SEO / GEO / AEO",
            role: `Valida datos con Firecrawl, fija keyword para ${sites.primary.domain} y redacta answerFirst (40–60 palabras).`,
          },
          {
            name: `Agente 2 — Redactor Editorial (${sites.primary.brandName})`,
            role: `Escribe >= 750 palabras con tono de ${sites.primary.domain}, CTA hacia ${srvLabel} y sección ## Preguntas frecuentes.`,
          },
          {
            name: `Agente 3 — Integrador ${sites.primary.localRepoPath}`,
            role: `Guarda el artículo manteniendo el diseño de ${sites.primary.domain}, genera portada 16:9 y verifica el build.`,
          },
        ],
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          `Web: ${sites.primary.domain}`,
          `Repo: ${sites.primary.localRepoPath}`,
          `CTA: ${srvLabel.split("(")[0].trim()}`,
          ...extraChip,
        ],
        deliverable: `Artículo integrado en ${sites.primary.localRepoPath} con portada 16:9 y CTA a ${srvLabel}.`,
      };
    }

    case "linkedin": {
      const linkMode = options.linkedinLinkPlacement || "body";
      const fmt = options.linkedinFormat || "narrative";
      const fmtLabels = {
        narrative: "Narrativo B2B",
        actionable_list: "Lista práctica (•)",
        visual_diagram: "Con Diagrama visual",
      };
      const linkLabel = linkMode === "first_comment" ? "Enlace: 1er comentario" : "Enlace: en cuerpo";
      const isDiagram = fmt === "visual_diagram";
      return {
        ...base,
        mission: isDiagram
          ? `Crear un post de LinkedIn (${fmtLabels[fmt]}) + generar un esquema visual limpio con Diagram Design/Canvas design y colocar el enlace ${linkMode === "first_comment" ? "en el 1er comentario" : "al cierre del cuerpo"}.`
          : `Crear un post de LinkedIn (${fmtLabels[fmt]}) sin Markdown crudo con el enlace ${linkMode === "first_comment" ? "en el 1er comentario (cuerpo limpio para mayor alcance)" : "directo en el cuerpo del post"}.`,
        agents: isDiagram
          ? [
              ...base.agents,
              {
                name: "Agente 3 — Diseñador de Diagrama B2B",
                role: "Maqueta un esquema visual limpio (1200×1500 PNG) con Diagram Design / Archify sin texto recargado.",
              },
            ]
          : base.agents,
        skills: isDiagram
          ? [...base.skills, "Diagram Design", "Archify", "canvas-design"]
          : base.skills,
        connectors: isDiagram
          ? [...base.connectors, "Chrome MCP", "Playwright"]
          : base.connectors,
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          linkLabel,
          `Formato: ${fmtLabels[fmt]}`,
          `Web: ${sites.shortLabel}`,
          ...extraChip,
        ],
        deliverable: isDiagram
          ? `1) Hook <=135c, 2) Cuerpo formato ${fmtLabels[fmt]}, 3) ${linkMode === "first_comment" ? "1er Comentario con enlace (cuerpo sin URL)" : "Enlace en cuerpo + 1er Comentario refuerzo"}, 4) PNG del Diagrama visual.`
          : `1) Hook <=135c, 2) Cuerpo formato ${fmtLabels[fmt]}, 3) ${linkMode === "first_comment" ? "Cuerpo SIN URL + 1er Comentario con enlace" : "Enlace en cuerpo + 1er Comentario refuerzo"} y 4) Hashtags.`,
        qualityChecklist: [
          "Hook <= 135 caracteres completos sin cortar palabras.",
          linkMode === "first_comment"
            ? "Cuerpo SIN URL externa (el enlace va exclusivamente en el 1er comentario)."
            : "Cuerpo incluye la URL canónica del artículo con llamada clara a la lectura.",
          fmt === "actionable_list"
            ? "Desarrolla 3–5 pasos concretos con viñetas • (cero párrafos largos)."
            : fmt === "visual_diagram"
              ? "Incluye archivo PNG del diagrama limpio 1200×1500 listo para adjuntar."
              : "Tesis narrativa de problema real -> quiebre -> aprendizaje aplicable.",
          "Cero Markdown crudo (** o ##) ni clichés de IA.",
        ],
      };
    }

    case "reels": {
      const mode = options.reelsMode || "scripts_only";
      const engine = options.reelsEngine || "hyperframes";
      const count = options.reelsCount || 3;
      const engineNameMap: Record<VideoEditEngineOption, string> = {
        hyperframes: "Hyperframes + Whisper",
        ffmpeg_whisper: "FFmpeg + Faster-Whisper",
        remotion: "Remotion + GSAP",
      };
      const engineSkills: Record<VideoEditEngineOption, string[]> = {
        hyperframes: ["Hyperframes [Instalada]", "viral-reel-studio", "reels-de-prueba", "design-taste", "humanizer"],
        ffmpeg_whisper: ["FFmpeg Skill", "viral-reel-studio", "reels-de-prueba", "explainroo", "humanizer"],
        remotion: ["Remotion Skills", "Suite oficial de GSAP", "viral-reel-studio", "UI UX Pro Max", "humanizer"],
      };
      const engineConns: Record<VideoEditEngineOption, string[]> = {
        hyperframes: ["HyperFrames CLI", "FFmpeg / ffprobe", "Faster-Whisper", "Higgsfield", "yt-dlp", "RTK"],
        ffmpeg_whisper: ["FFmpeg / ffprobe", "Faster-Whisper", "yt-dlp", "RTK"],
        remotion: ["Remotion CLI", "FFmpeg / ffprobe", "Faster-Whisper", "21st.dev", "RTK"],
      };

      const isEdit = mode === "edit_recording";
      return {
        ...base,
        mission: isEdit
          ? `Ajustar guion y EDITAR tu grabación en bruto usando ${engineNameMap[engine]} para entregar ${count} Reels 9:16 listos para IG/TikTok/Shorts.`
          : `Generar ${count} guiones grabables en 1 toma optimizados para ${engineNameMap[engine]} + copys de publicación para IG, TikTok y YouTube Shorts.`,
        agents: isEdit
          ? [
              {
                name: "Agente 1 — Editor de Audio y Ritmo (Faster-Whisper + FFmpeg)",
                role: "Transcribe palabra a palabra, corta silencios > 280 ms y normaliza a -14 LUFS.",
              },
              {
                name: `Agente 2 — Director Visual 9:16 (${engineNameMap[engine]})`,
                role: "Aplica subtítulos dinámicos, zoom 105–112% en 0–3s y respeta zona segura 9:16.",
              },
              {
                name: "Agente 3 — Auditor QA & Variantes Reels de Prueba",
                role: "Valida con ffprobe (1080×1920, H.264, AAC) y entrega variantes listas para testear.",
              },
            ]
          : [
              {
                name: "Agente 1 — Estratega de Ganchos 0–3s",
                role: `Diseña ${count} ángulos complementarios apoyados en Last30days y reels-de-prueba.`,
              },
              {
                name: "Agente 2 — Guionista de 2 Columnas (Teleprompter + Plano)",
                role: `Escribe los ${count} guiones hablados naturales con marcas de rótulos compatibles con ${engineNameMap[engine]}.`,
              },
            ],
        skills: engineSkills[engine],
        connectors: isEdit ? engineConns[engine] : ["Last30days", "claude-mem"],
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          isEdit ? "Modo: Editar Grabación" : "Modo: Solo Guiones",
          `Pipeline: ${engineNameMap[engine]}`,
          `Cantidad: ${count} Reels`,
          ...extraChip,
        ],
        deliverable: isEdit
          ? `Archivo(s) MP4 1080×1920 editados con ${engineNameMap[engine]} + ${count} copys para IG, TikTok y YT Shorts.`
          : `${count} guiones completos (bloques con timecode, voz, texto en pantalla y plano) + copys para IG Reels, TikTok y YT Shorts.`,
        qualityChecklist: [
          `Exactamente ${count} ángulos/Reels diferenciados con gancho en 0–3 segundos.`,
          "Zona segura 9:16 respetada (15% sup / 25% inf / 18% der libre).",
          isEdit
            ? `Render verificado con ffprobe usando ${engineNameMap[engine]} a 1080×1920 y -14 LUFS.`
            : "Locución escrita en español hablado natural listo para leer en teleprompter.",
        ],
      };
    }

    case "carousel": {
      const slides = options.carouselSlides || 7;
      const style = options.carouselStyle || "editorial_clean";
      const isDiagram = style === "diagram_infographic";
      return {
        ...base,
        mission: isDiagram
          ? `Diseñar ${slides} láminas PNG 1080×1350 estilo Infografía / Esquemas visuales (Diagram Design + UI UX Pro Max) + caption de Instagram.`
          : `Diseñar ${slides} láminas PNG 1080×1350 estilo Editorial Sobrio (Canvas design + design-taste) con alta jerarquía tipográfica + caption de Instagram.`,
        agents: [
          {
            name: "Agente 1 — Estratega de Carrusel",
            role: `Estructura ${slides} slides (Slide 1 COVER <= 8 palabras -> Slides 2–${slides - 1} VALUE -> Slide ${slides} CTA web).`,
          },
          {
            name: isDiagram
              ? "Agente 2 — Diseñador de Infografías y Diagramas (4:5)"
              : "Agente 2 — Diseñador Editorial Minimalista (4:5)",
            role: isDiagram
              ? "Maqueta diagramas de flujo, comparativas y cajas de proceso limpias en 1080×1350."
              : "Maqueta tipografía de alto contraste, aire generoso y acento único en 1080×1350.",
          },
          {
            name: "Agente 3 — Auditor Visual & Exportador PNG",
            role: `Renderiza slide-01.png .. slide-0${slides}.png y verifica visualmente con Chrome MCP / Playwright.`,
          },
        ],
        skills: isDiagram
          ? ["Diagram Design", "Archify", "UI UX Pro Max", "design-taste", "social-content", "humanizer"]
          : ["canvas-design", "design-taste", "frontend-design", "social-content", "humanizer"],
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          `Láminas: ${slides} slides (1080×1350)`,
          isDiagram ? "Estilo: Infografía / Esquemas" : "Estilo: Editorial Sobrio",
          ...extraChip,
        ],
        deliverable: `Carpeta con ${slides} imágenes PNG (slide-01.png a slide-0${slides}.png) 1080×1350 + Caption IG.`,
        qualityChecklist: [
          `Exactamente ${slides} láminas PNG exportadas a 1080×1350 px.`,
          isDiagram
            ? "Al menos 3 slides incluyen esquemas/comparativas visuales claras y sin sobrecarga."
            : "Máximo 28 palabras por slide de valor, sin ruido visual.",
          `Slide ${slides} invita a leer la guía completa en la web.`,
        ],
      };
    }

    case "email": {
      const goal = options.emailGoal || "article_traffic";
      const isReply = goal === "direct_reply";
      return {
        ...base,
        mission: isReply
          ? "Escribir una newsletter personal enfocada en provocar RESPUESTAS DIRECTAS y conversaciones 1-a-1 (con enlace secundario al artículo)."
          : "Escribir una newsletter resumen atractiva y cercana enfocada en generar CLICS cualificados hacia el artículo completo.",
        agents: [
          {
            name: "Agente 1 — Especialista en Asuntos y Entregabilidad",
            role: "Crea 3 asuntos naturales <= 55c y preview text <= 90c orientados a apertura real.",
          },
          {
            name: isReply
              ? "Agente 2 — Copywriter Conversacional (Objetivo: Respuesta)"
              : "Agente 2 — Copywriter Editorial (Objetivo: Clic al Artículo)",
            role: isReply
              ? "Redacta 150–200 palabras terminando en una pregunta directa para que respondan al email."
              : "Redacta 150–220 palabras con 3 claves abiertas y botón CTA fuerte hacia el artículo web.",
          },
        ],
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          isReply ? "Objetivo: Respuesta directa / Lead" : "Objetivo: Clics al artículo",
          `Web: ${sites.shortLabel}`,
          ...extraChip,
        ],
        deliverable: isReply
          ? "3 Asuntos, Preview text y cuerpo Texto plano + HTML optimizado para conseguir respuestas directas."
          : "3 Asuntos, Preview text y cuerpo Texto plano + HTML con botón CTA al artículo.",
        qualityChecklist: [
          "Asuntos <= 55 caracteres completos y cero spam.",
          isReply
            ? "Cierra con pregunta única que invite a responder el correo en 1 frase."
            : "Botón CTA único y bien visible apuntando a la URL canónica del artículo.",
          "Versión Texto plano + HTML limpia lista para Hostinger / Brevo.",
        ],
      };
    }

    case "stories": {
      const count = options.storiesCount || 4;
      const firstType = options.storiesFirstType || "poll";
      const isQ = firstType === "question_box";
      return {
        ...base,
        mission: `Secuencia de ${count} Stories (1080×1920) abriendo con ${isQ ? "Caja de Preguntas" : "Encuesta (POLL)"} en Story 1 y cerrando con sticker de Enlace en Story ${count}.`,
        agents: [
          {
            name: "Agente 1 — Estratega de Stories 9:16",
            role: `Story 1 ${isQ ? "QUESTION_BOX" : "POLL"} -> Stories 2–${count - 1} de Valor -> Story ${count} CTA_LINK al artículo.`,
          },
          base.agents[1],
        ],
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          `Secuencia: ${count} Stories`,
          isQ ? "Story 1: Caja de Preguntas" : "Story 1: Encuesta (POLL)",
          ...extraChip,
        ],
        deliverable: `Guion exacto de ${count} Stories + textos de stickers + fondos PNG opcionales 1080×1920.`,
        qualityChecklist: [
          `Secuencia exacta de ${count} Stories numeradas.`,
          isQ
            ? "Story 1 lleva Caja de Preguntas directa (<= 65c) que invite a responder."
            : "Story 1 lleva Encuesta (<= 65c) con 2–3 opciones fáciles de pulsar.",
          `Story ${count} lleva sticker de enlace hacia la URL del artículo.`,
        ],
      };
    }

    case "gmb": {
      const postType = options.gmbPostType || "article_update";
      const ctaType = options.gmbCtaType || "LEARN_MORE";
      const ctaLabelMap = {
        LEARN_MORE: "Más información",
        BOOK: "Reservar",
        CALL: "Llamar",
      };
      const isTip = postType === "local_tip";
      return {
        ...base,
        mission: isTip
          ? `Redactar un Consejo Práctico Local para Google Business Profile con botón "${ctaLabelMap[ctaType]}" y enlace al artículo.`
          : `Redactar una Novedad Resumen de Artículo para Google Business Profile con botón "${ctaLabelMap[ctaType]}" y enlace al artículo.`,
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          isTip ? "Tipo: Consejo práctico local" : "Tipo: Resumen de artículo",
          `Botón CTA: ${ctaLabelMap[ctaType]}`,
          ...extraChip,
        ],
        deliverable: `Texto listo de Novedad para Google Maps (600–1.380 caracteres) con botón ${ctaLabelMap[ctaType]}.`,
        qualityChecklist: [
          "Longitud entre 600 y 1.380 caracteres completos (nunca >= 1.500).",
          `Coherencia con el botón CTA elegido (${ctaLabelMap[ctaType]}).`,
          "Incluye URL del artículo sin cortes.",
        ],
      };
    }

    case "twitter": {
      const mode = options.twitterMode || "thread";
      const count = options.twitterThreadCount || 3;
      const isSingle = mode === "single";
      return {
        ...base,
        mission: isSingle
          ? "Condensar la tesis en 1 único Tweet contundente (<= 275c reales) con enlace al artículo."
          : `Desarrollar un Hilo ágil de exactamente ${count} Tweets (<= 275c cada uno) sin paja ni cortes.`,
        activeSummaryChips: [
          `Motor: ${toolLabel}`,
          isSingle ? "Formato: 1 Tweet simple" : `Formato: Hilo de ${count} Tweets`,
          `Web: ${sites.shortLabel}`,
          ...extraChip,
        ],
        deliverable: isSingle
          ? "1 Tweet único <= 275 caracteres reales listo para publicar con contador."
          : `Hilo numerado de exactamente ${count} Tweets (<= 275c cada uno) con contador.`,
        qualityChecklist: [
          isSingle
            ? "Entrega exactamente 1 tweet (<= 275 caracteres incluyendo URL)."
            : `Entrega exactamente ${count} tweets, cada uno <= 275 caracteres reales.`,
          "Cero clichés de IA ni hilos robóticos; 1–2 hashtags máximo.",
        ],
      };
    }
  }
}

export function formatInspirationBlock(inspirations?: InspirationReferenceItem[]): string {
  const list = (inspirations || []).filter(Boolean);
  if (list.length === 0) {
    return "Sin referencias específicas marcadas: aplica estilo editorial limpio de alto contraste (fondo pizarra oscuro o marfil limpio, tipografía sans geométrica nítida y cero sobrecarga visual).";
  }

  return list
    .map((item, idx) => {
      const bd = item.ai_breakdown || {};
      const lines = [
        `${idx + 1}. **${item.title}** (${item.media_type})`,
        item.source_url ? `   - Referencia: ${item.source_url}` : "",
        item.what_i_like ? `   - Qué replicar exactamente: ${item.what_i_like}` : "",
        bd.hook_pattern ? `   - Patrón de gancho: ${bd.hook_pattern}` : "",
        bd.editing_pace ? `   - Ritmo de edición: ${bd.editing_pace}` : "",
        bd.visual_style ? `   - Estética visual: ${bd.visual_style}` : "",
        bd.subtitle_style ? `   - Subtítulos/Tipografía: ${bd.subtitle_style}` : "",
        bd.replicable_formula ? `   - Fórmula replicable: ${bd.replicable_formula}` : "",
      ].filter(Boolean);
      return lines.join("\n");
    })
    .join("\n");
}

function buildExecutionEnvironmentBlock(tool: TargetAiTool, spec: ResolvedChannelSpec): string {
  if (tool === "claude_code") {
    return [
      `<execution_environment tool="Claude Code">`,
      `- Orquesta esta tarea usando Claude Code (\`oh-my-claudecode (OMC)\` / subagentes, \`Agency agents\`, memoria \`claude-mem\` y compresión \`RTK\`).`,
      `- Conectores MCP / CLI activos: ${spec.connectors.map((c) => `\`${c}\``).join(", ")}.`,
      `- Skills prioritarias: ${spec.skills.map((s) => `\`${s}\``).join(", ")}.`,
      `- Modo de entrega: completa todas las fases del equipo de agentes sin dejar huecos \`[POR COMPLETAR]\` y valida el checklist final antes de entregar.`,
      `</execution_environment>`,
    ].join("\n");
  }

  return [
    `<execution_environment tool="Codex">`,
    `- Ejecuta esta tarea en Codex organizando subtareas claras por agente (investigación/redacción/verificación) y trabajando directamente sobre el entorno o archivos indicados si aplica.`,
    `- Herramientas y conectores disponibles: ${spec.connectors.map((c) => `\`${c}\``).join(", ")}.`,
    `- Skills y metodologías: ${spec.skills.map((s) => `\`${s}\``).join(", ")}.`,
    `- Modo de entrega: verifica determinísticamente límites de caracteres, enlaces, sintaxis o build y entrega el resultado final listo para publicar sin retoques.`,
    `</execution_environment>`,
  ].join("\n");
}

function buildBrandVoiceBlock(
  creatorProfile: CreatorProfile | null | undefined,
  sites: TargetSitesResolution
): string {
  const name = creatorProfile?.name || "Kike Gallego";
  const niche = creatorProfile?.niche || "Digitalización, automatización e IA aplicada a pymes";
  const icp = creatorProfile?.ideal_customer_profile || "Dueños, directivos y gerentes de pymes";
  const commStyle =
    creatorProfile?.communication_style ||
    "Directo, práctico, cercano y con criterio de negocio real en pymes españolas.";
  const pillars = (creatorProfile?.content_pillars || []).filter(Boolean).join(" · ");
  const customCtx = (creatorProfile?.project_context || "").trim();

  return [
    `<brand_voice_and_anti_slop>`,
    `- Autor / Marca: ${name} · Web destino: **${sites.displayDomain}**`,
    `- Adaptación editorial: ${sites.editorialAdaptation}`,
    `- Nicho: ${niche}`,
    `- Cliente Ideal (ICP): ${icp}`,
    `- Estilo de comunicación: ${commStyle}`,
    pillars ? `- Pilares de contenido: ${pillars}` : "",
    customCtx ? `- Contexto adicional de marca: ${customCtx}` : "",
    `- REGLAS HUMANIZER + /NO-AI-SLOP OBLIGATORIAS:`,
    `  1. Español de España natural y conversacional; alterna frases cortas de impacto con datos/tiempos reales.`,
    `  2. PROHIBIDO usar clichés de IA: "en el dinámico mundo actual", "en la era digital", "revoluciona tu negocio", "lleva tu empresa al siguiente nivel", "sin lugar a dudas", "cabe destacar", "es fundamental", "es crucial", "descubramos", "desbloquea el potencial", "soluciones innovadoras", "transformación digital integral", "game changer", "no te quedes atrás", "en conclusión", "en un mundo donde".`,
    `  3. PROHIBIDO abusar de rayas largas (\`—\`), muletillas tipo *"no es X, es Y"* y adjetivos huecos.`,
    `  4. CERO frases cortadas ni preposiciones sueltas al final.`,
    `</brand_voice_and_anti_slop>`,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildIdeaDossierBlock(params: {
  projectTitle: string;
  assetCode: string;
  contextNotes: string;
  kit?: CampaignKit | null;
  sites: TargetSitesResolution;
  study?: IdeaStudyPayload;
  primaryService: SiteServiceItem;
  secondaryService?: SiteServiceItem | null;
  articleUrl: string;
  secondaryArticleUrl?: string;
  slug: string;
}): string {
  const {
    projectTitle,
    assetCode,
    contextNotes,
    kit,
    sites,
    study,
    primaryService,
    secondaryService,
    articleUrl,
    secondaryArticleUrl,
    slug,
  } = params;

  const lines = [
    `<idea_dossier_and_context>`,
    `- Código de campaña: **${assetCode || "KC"}**`,
    `- Idea / Título base: **${projectTitle}**`,
    `- Destino web elegido: **${sites.displayDomain}**`,
    sites.mode === "both" && sites.secondary
      ? `- Repositorios locales: \`${sites.secondary.localRepoPath}\` (${sites.secondary.domain}) y \`${sites.primary.localRepoPath}\` (${sites.primary.domain})`
      : `- Repositorio local: \`${sites.primary.localRepoPath}\` (${sites.primary.stackSummary})`,
    `- Slug canónico: \`${slug}\``,
    `- URL principal del artículo: ${articleUrl}`,
    secondaryArticleUrl ? `- URL complementaria (kikegallego.com): ${secondaryArticleUrl}` : "",
    `- Servicio CTA principal (${sites.primary.domain}): **${primaryService.label}** (\`https://${sites.primary.domain}${primaryService.path}\`)`,
    sites.mode === "both" && secondaryService && sites.secondary
      ? `- Servicio CTA secundario (${sites.secondary.domain}): **${secondaryService.label}** (\`https://${sites.secondary.domain}${secondaryService.path}\`)`
      : "",
  ].filter(Boolean);

  if (study) {
    lines.push(`- **Estudio Estratégico previo:**`);
    if (study.thesis) lines.push(`  - Tesis central: ${study.thesis}`);
    if (study.keyword) lines.push(`  - Keyword SEO principal: \`${study.keyword}\``);
    if (study.aeo_question) lines.push(`  - Pregunta AEO (ChatGPT/Perplexity): "${study.aeo_question}"`);
    if (study.dual_angles?.kikegallego) {
      lines.push(`  - Ángulo kikegallego.com: ${study.dual_angles.kikegallego}`);
    }
    if (study.dual_angles?.kigaldev) {
      lines.push(`  - Ángulo kigaldev.com: ${study.dual_angles.kigaldev}`);
    }
    if (study.audience_pain_points?.length) {
      lines.push(`  - Dolores reales del ICP: ${study.audience_pain_points.join(" | ")}`);
    }
    if (study.key_takeaways?.length) {
      lines.push(`  - Claves accionables extraídas: ${study.key_takeaways.join(" | ")}`);
    }
    if (study.reel_angles?.length) {
      lines.push(`  - Ángulos sugeridos para Reels: ${study.reel_angles.join(" | ")}`);
    }
  }

  if (contextNotes.trim()) {
    lines.push(``);
    lines.push(`### Notas del usuario e investigación recopilada`);
    lines.push(contextNotes.trim().slice(0, 4500));
  }

  const draftBody = (kit?.article_payload?.body_markdown || "").trim();
  if (draftBody) {
    lines.push(``);
    lines.push(`### Extracto del artículo actual (si existe)`);
    lines.push(draftBody.slice(0, 1400));
  }

  lines.push(`</idea_dossier_and_context>`);
  return lines.join("\n");
}

function buildChannelSpecificSpec(params: {
  step: CampaignStepId;
  options: ChannelPromptOptions;
  sites: TargetSitesResolution;
  primaryService: SiteServiceItem;
  secondaryService?: SiteServiceItem | null;
  articleUrl: string;
  secondaryArticleUrl?: string;
  slug: string;
  projectTitle: string;
}): string {
  const {
    step,
    options,
    sites,
    primaryService,
    secondaryService,
    articleUrl,
    secondaryArticleUrl,
    slug,
    projectTitle,
  } = params;

  const primaryCtaUrl = `https://${sites.primary.domain}${primaryService.path}`;
  const extra = (options.extraInstructions || "").trim();
  let body: string[] = [];

  switch (step) {
    case "article":
      if (sites.mode === "both" && sites.secondary) {
        const secSrv = secondaryService || sites.secondary.services[0];
        const secCtaUrl = `https://${sites.secondary.domain}${secSrv.path}`;
        body = [
          `- **MODO PUBLICACIÓN DUAL (2 ARTÍCULOS COMPLEMENTARIOS SIN CANIBALIZACIÓN SEO):**`,
          `  1. **Artículo 1 (Enfoque Estratégico/Directivo) -> \`${sites.secondary.domain}\`:**`,
          `     - Repo local: \`${sites.secondary.localRepoPath}\``,
          `     - Regla: ${sites.secondary.contentPathRule.replace("<slug>", slug)}`,
          `     - Enfoque: ROI, impacto en margen, gobierno tecnológico y toma de decisiones de dirección.`,
          `     - CTA obligatorio: [${secSrv.ctaLabel}](${secCtaUrl}) + enlace contextual hacia la guía técnica en ${articleUrl}.`,
          `  2. **Artículo 2 (Enfoque Técnico/Implementación) -> \`${sites.primary.domain}\`:**`,
          `     - Repo local: \`${sites.primary.localRepoPath}\``,
          `     - Regla: ${sites.primary.contentPathRule.replace("<slug>", slug)}`,
          `     - Enfoque: flujo operativo paso a paso, arquitectura, herramientas y tiempos medibles.`,
          `     - CTA obligatorio: [${primaryService.ctaLabel}](${primaryCtaUrl}) + enlace contextual hacia la visión directiva en ${secondaryArticleUrl || `${sites.secondary.publicBase}/${slug}`}.`,
          `- **Estándar SEO + GEO + AEO para AMBOS (>= 750 palabras cada uno):** \`title\` (H1 distinto), \`seoTitle\` <= 60c, \`description\` <= 155c, \`answerFirst\` (40–60 palabras), 3–5 H2 y \`## Preguntas frecuentes\` (3–5 Q&A).`,
          `- **Validación final:** ejecuta typecheck/build en ambos repositorios (\`${sites.secondary.localRepoPath}\` y \`${sites.primary.localRepoPath}\`).`,
        ];
      } else {
        body = [
          `- **Web destino seleccionada:** **${sites.primary.domain}** (\`${sites.primary.localRepoPath}\`).`,
          `- **Adaptación editorial obligatoria:** ${sites.editorialAdaptation}`,
          `- **Regla de guardado:** ${sites.primary.contentPathRule.replace("<slug>", slug)}`,
          `- **SEO + GEO + AEO:** optimiza \`title\` (H1), \`seoTitle\` (<= 60c con keyword al inicio), \`description\` (<= 155c) y \`answerFirst\` (40–60 palabras citables por ChatGPT/Perplexity/Google).`,
          `- **Estructura editorial:** mínimo **750–1.050 palabras** útiles, 3–5 H2, ejemplos concretos de pyme, bloque CTA hacia [${primaryService.ctaLabel}](${primaryCtaUrl}) y sección final \`## Preguntas frecuentes\` con 3–5 Q&A.`,
          `- **Portada 16:9 & Estética:** mantén exactamente el estilo visual de \`${sites.primary.domain}\`.`,
          `- **Validación final:** ejecuta typecheck/build en \`${sites.primary.localRepoPath}\` antes de confirmar.`,
        ];
      }
      break;

    case "linkedin": {
      const linkPlacement = options.linkedinLinkPlacement || "body";
      const linkTargetText =
        sites.mode === "both" && secondaryArticleUrl
          ? `${articleUrl} (y/o visión estratégica: ${secondaryArticleUrl})`
          : articleUrl;
      const linkRule =
        linkPlacement === "first_comment"
          ? `**ENLACE EN 1er COMENTARIO:** deja el **cuerpo del post SIN ninguna URL externa** para maximizar alcance orgánico y prepara aparte el **1er Comentario** con \`${linkTargetText}\`.`
          : `**ENLACE EN CUERPO:** incluye la URL \`${linkTargetText}\` directamente al cierre del post y prepara también un 1er comentario de refuerzo.`;
      const fmt = options.linkedinFormat || "narrative";
      const formatRule =
        fmt === "visual_diagram"
          ? "**FORMATO CON DIAGRAMA VISUAL:** además del copy del post, diseña 1 diagrama limpio (PNG 1200×1500) con `Diagram Design` / `Archify` o `Canvas design` listo para adjuntar."
          : fmt === "actionable_list"
            ? "**FORMATO LISTA PRÁCTICA:** desarrolla entre 3 y 5 pasos accionables usando viñetas `• ` sin párrafos largos ni paja."
            : "**FORMATO NARRATIVO B2B:** abre con escena o fricción real -> punto de quiebre -> aprendizaje concreto -> pregunta final.";
      body = [
        `- **Hook (<= 135 caracteres completos):** primera línea visible antes de "...ver más" que detenga el scroll.`,
        `- ${formatRule}`,
        `- ${linkRule}`,
        `- **Formato LinkedIn limpio:** saltos de 1–2 líneas, viñetas \`• \`, PROHIBIDO Markdown crudo (\`**\`, \`##\`).`,
        `- **Hashtags:** 3–4 hashtags sobrios al final.`,
      ];
      break;
    }

    case "reels": {
      const count = options.reelsCount ?? 3;
      const mode = options.reelsMode ?? "scripts_only";
      const engine = options.reelsEngine ?? "hyperframes";
      const engineDesc =
        engine === "hyperframes"
          ? "**Hyperframes [INSTALADA]** + FFmpeg + Faster-Whisper (HTML/CSS/SVG animado sobre MP4)"
          : engine === "remotion"
            ? "**Remotion Skills** + Suite oficial de GSAP + FFmpeg + Faster-Whisper"
            : "**FFmpeg Skill + Faster-Whisper** (corte de silencios > 280 ms, -14 LUFS, subtítulos `.ass`)";
      body = [
        `- **Modo activo:** ${mode === "edit_recording" ? "**EDITAR VÍDEO GRABADO** (pídeme primero la ruta local de mis `.mp4/.mov` antes de procesar)." : `**SOLO GUIONES GRABABLES** (${count} guiones completos listos para teleprompter y 1 toma).`}`,
        `- **Motor seleccionado:** ${engineDesc}.`,
        `- **Cantidad exacta:** **${count} Reels** con ángulos distintos sobre "${projectTitle}": 1) Problema & Gancho 0–3s, 2) Sistema en 3 pasos${count === 3 ? ", 3) Error caro / Caso real con números." : "."}`,
        `- **Bloques obligatorios por Reel:** \`Timecode\`, \`Locución oral\`, \`Texto en pantalla (Zona Segura 9:16)\`, \`Plano / B-roll\`.`,
        `- **Zona segura 9:16:** 15% superior, 25% inferior y 18% derecho completamente libres.`,
        `- **Copys multicanal:** incluye caption IG Reels, TikTok y título (<= 60c) + descripción YouTube Shorts.`,
      ];
      break;
    }

    case "carousel": {
      const slides = options.carouselSlides ?? 7;
      const style = options.carouselStyle || "editorial_clean";
      const styleDesc =
        style === "diagram_infographic"
          ? "**INFOGRAFÍA / ESQUEMAS (`Diagram Design` + `UI UX Pro Max`):** usa diagramas de flujo, comparativas visuales y bloques estructurados."
          : "**EDITORIAL SOBRIO (`Canvas design` + `design-taste`):** tipografía de alto contraste, mucho aire y un único color de acento.";
      body = [
        `- **Cantidad exacta:** **${slides} láminas PNG de 1080×1350 px (4:5)** exportadas en \`carousel_${slug}\`.`,
        `- **Estilo visual elegido:** ${styleDesc}`,
        `- **Estructura:** Slide 1 \`COVER\` (<= 8 palabras) -> Slides 2–${slides - 1} \`VALUE\` (<= 28 palabras/lámina) -> Slide ${slides} \`CTA\` hacia \`${articleUrl}\`.`,
        `- **QA Visual + Copy:** valida los PNG con \`Chrome MCP\` / \`Playwright\` y entrega el Caption de Instagram con 4–5 hashtags.`,
      ];
      break;
    }

    case "email": {
      const goal = options.emailGoal || "article_traffic";
      const goalRule =
        goal === "direct_reply"
          ? "**OBJETIVO RESPUESTA DIRECTA / LEAD:** enfoca todo el cierre en una pregunta sencilla para que el lector responda directamente al correo (deja el enlace al artículo como recurso secundario)."
          : `**OBJETIVO CLICS AL ARTÍCULO:** resume el problema + 3 claves sin destriparlo todo y dirige el foco al botón CTA hacia \`${articleUrl}\`.`;
      body = [
        `- **Asuntos:** 3 asuntos naturales <= 55 caracteres completos + \`preview_text\` <= 90c sin palabras spam.`,
        `- **Cuerpo:** 150–220 palabras de tú a tú (tono cercano de persona a persona).`,
        `- ${goalRule}`,
        `- **Formatos:** entrega 1) **Texto plano** listo para copiar/pegar y 2) **HTML limpio responsive** compatible con Hostinger Webmail / Brevo.`,
      ];
      break;
    }

    case "stories": {
      const count = options.storiesCount ?? 4;
      const firstType = options.storiesFirstType || "poll";
      const firstRule =
        firstType === "question_box"
          ? "**Story 1 obligatoria `QUESTION_BOX`:** caja de preguntas corta (<= 65c) que invite a responder con su caso."
          : "**Story 1 obligatoria `POLL`:** encuesta directa (<= 65c) con 2–3 opciones fáciles de votar.";
      body = [
        `- **Secuencia exacta:** **${count} Stories** en **1080×1920 (9:16)**.`,
        `- ${firstRule}`,
        `- **Stories 2–${count - 1}:** 1 idea visual o dato corto por Story (<= 22 palabras en pantalla).`,
        `- **Story ${count} obligatoria ` + "`CTA_LINK`" + `:** sticker de enlace directo hacia \`${articleUrl}\`.`,
        `- **Fondos PNG 1080×1920 opcionales:** deja libre la zona de stickers nativos.`,
      ];
      break;
    }

    case "gmb": {
      const postType = options.gmbPostType || "article_update";
      const ctaType = options.gmbCtaType || "LEARN_MORE";
      const postTypeRule =
        postType === "local_tip"
          ? "**TIPO CONSEJO PRÁCTICO LOCAL:** redacta un consejo accionable aplicable hoy en negocios locales y enlaza la guía completa."
          : "**TIPO RESUMEN DE ARTÍCULO:** presenta la nueva guía publicada con 3 aprendizajes clave para empresas locales.";
      const ctaMap = {
        LEARN_MORE: "Más información (`LEARN_MORE`)",
        BOOK: "Reservar / Solicitar diagnóstico (`BOOK`)",
        CALL: "Llamar directamente (`CALL`)",
      };
      body = [
        `- ${postTypeRule}`,
        `- **Botón CTA elegido en Google:** ${ctaMap[ctaType]}.`,
        `- **Límites estrictos:** entre **600 y 1.380 caracteres reales** (< 1.500 palabras, frase completa sin cortes en Google Maps) incluyendo al final llamada a la acción coherente con ${ctaType} y la URL \`${articleUrl}\`.`,
      ];
      break;
    }

    case "twitter": {
      const mode = options.twitterMode ?? "thread";
      const tCount = options.twitterThreadCount ?? 3;
      body =
        mode === "single"
          ? [
              `- **MODO ELEGIDO: 1 TWEET SIMPLE.**`,
              `- Redacta exactamente **1 único Tweet** (<= **275 caracteres reales** incluyendo la URL \`${articleUrl}\`), tesis directa + 1–2 hashtags sobrios máximo.`,
            ]
          : [
              `- **MODO ELEGIDO: HILO DE EXACTAMENTE ${tCount} TWEETS.**`,
              `- Cada tweet debe medir **<= 275 caracteres reales** sin cortar palabras:`,
              `  - Tweet 1/${tCount}: gancho directo con dato o tesis contraintuitiva + 🧵.`,
              tCount === 3 ? `  - Tweet 2/3: 3 claves concretas aplicables hoy.` : "",
              `  - Tweet ${tCount}/${tCount}: cierre con llamada clara, URL \`${articleUrl}\` y 1–2 hashtags.`,
            ].filter(Boolean);
      break;
    }
  }

  if (extra) {
    body.push(`- **MATIZ EXTRA DEL USUARIO (PRIORIDAD ALTA):** ${extra}`);
  }

  return `<channel_master_specification channel="${step}">\n${body.join("\n")}\n</channel_master_specification>`;
}

export function buildMasterChannelPrompt(params: {
  step: CampaignStepId;
  projectTitle: string;
  assetCode: string;
  contextNotes?: string;
  kit?: CampaignKit | null;
  creatorProfile?: CreatorProfile | null;
  inspirations?: InspirationReferenceItem[];
  options: ChannelPromptOptions;
}): string {
  const {
    step,
    projectTitle,
    assetCode,
    contextNotes = "",
    kit,
    creatorProfile,
    inspirations = [],
    options,
  } = params;

  const sites = resolveTargetSites(kit, options.targetSite);
  const dynamicSpec = resolveDynamicChannelSpec(step, options, kit);
  const study = kit?.article_payload?.idea_study;

  const servicePath =
    options.servicePath ||
    kit?.article_payload?.servicio_relacionado ||
    study?.servicio_relacionado ||
    sites.primary.services[0].path;
  const primaryService =
    sites.primary.services.find((s) => s.path === servicePath) || sites.primary.services[0];

  const secondaryService = sites.secondary
    ? sites.secondary.services.find(
        (s) => s.path === (options.secondaryServicePath || study?.secondary_service)
      ) || sites.secondary.services[0]
    : null;

  const slug = kit?.article_slug || study?.slug || slugifyBlogClient(projectTitle);
  const articleUrl = kit?.article_url || `${sites.primary.publicBase}/${slug}`;
  const secondaryArticleUrl =
    sites.mode === "both" && sites.secondary
      ? kit?.article_payload?.secondary_article_url || `${sites.secondary.publicBase}/${slug}`
      : undefined;

  const sections: string[] = [
    `# PROMPT MAESTRO · PASO ${dynamicSpec.num}/8: ${dynamicSpec.channelTitle.toUpperCase()}`,
    `> Campaña **[${assetCode || "KC"}] ${projectTitle}** · Destino AI: **${options.targetTool === "codex" ? "Codex" : "Claude Code"}** · Web: **${sites.displayDomain}**`,
    ``,
    `<active_configuration>`,
    ...dynamicSpec.activeSummaryChips.map((c) => `- ${c}`),
    `</active_configuration>`,
    ``,
    buildChannelSpecificSpec({
      step,
      options,
      sites,
      primaryService,
      secondaryService,
      articleUrl,
      secondaryArticleUrl,
      slug,
      projectTitle,
    }),
    ``,
    `## OBJETIVO DEL CANAL`,
    dynamicSpec.mission,
    ``,
    buildExecutionEnvironmentBlock(options.targetTool, dynamicSpec),
    ``,
    `<agent_team_orchestration count="${dynamicSpec.agents.length}">`,
    ...dynamicSpec.agents.map((a, idx) => `${idx + 1}. **${a.name}:** ${a.role}`),
    `</agent_team_orchestration>`,
    ``,
    `<skills_and_connectors>`,
    `- **Skills:** ${dynamicSpec.skills.map((s) => `\`${s}\``).join(", ")}`,
    `- **Conectores MCP / Herramientas:** ${dynamicSpec.connectors.map((c) => `\`${c}\``).join(", ")}`,
    `</skills_and_connectors>`,
    ``,
    buildBrandVoiceBlock(creatorProfile, sites),
    ``,
    buildIdeaDossierBlock({
      projectTitle,
      assetCode,
      contextNotes,
      kit,
      sites,
      study,
      primaryService,
      secondaryService,
      articleUrl,
      secondaryArticleUrl,
      slug,
    }),
  ];

  if (step === "article" || step === "reels" || step === "carousel" || step === "stories") {
    sections.push(
      ``,
      `<visual_inspiration_references>`,
      formatInspirationBlock(inspirations),
      `</visual_inspiration_references>`
    );
  }

  sections.push(
    ``,
    `<deliverable_and_quality_gate>`,
    `- **Entregable esperado:** ${dynamicSpec.deliverable}`,
    `- **Checklist obligatoria antes de entregar (sin que haya que retocar nada):**`,
    ...dynamicSpec.qualityChecklist.map((q) => `  - [ ] ${q}`),
    `</deliverable_and_quality_gate>`
  );

  return sections.join("\n");
}

export function buildFullCampaignMasterBrief(params: {
  kit?: CampaignKit | null;
  projectTitle: string;
  assetCode: string;
  contextNotes?: string;
  creatorProfile?: CreatorProfile | null;
  inspirations?: InspirationReferenceItem[];
  targetTool?: TargetAiTool;
  targetSite?: BlogTargetSite;
  stepOptionsMap?: Partial<Record<CampaignStepId, Partial<ChannelPromptOptions>>>;
}): string {
  const {
    kit,
    projectTitle,
    assetCode,
    contextNotes = "",
    creatorProfile,
    inspirations = [],
    targetTool = "claude_code",
    targetSite,
    stepOptionsMap = {},
  } = params;

  const sites = resolveTargetSites(kit, targetSite);
  const study = kit?.article_payload?.idea_study;
  const steps: CampaignStepId[] = [
    "article",
    "linkedin",
    "reels",
    "carousel",
    "email",
    "stories",
    "gmb",
    "twitter",
  ];

  const header: string[] = [
    `# DOSSIER Y PACK DE 8 PROMPTS MAESTROS [${assetCode || "KC"}] — ${projectTitle}`,
    ``,
    `- **Herramienta destino:** ${targetTool === "codex" ? "Codex" : "Claude Code"}`,
    `- **Web destino:** ${sites.displayDomain}`,
    `- **URL Principal del Artículo:** ${kit?.article_url || `${sites.primary.publicBase}/${slugifyBlogClient(projectTitle)}`}`,
    study?.thesis ? `- **Tesis:** ${study.thesis}` : "",
    study?.keyword ? `- **Keyword SEO:** \`${study.keyword}\`` : "",
    ``,
  ].filter(Boolean);

  const prompts = steps.map((step) =>
    buildMasterChannelPrompt({
      step,
      projectTitle,
      assetCode,
      contextNotes,
      kit,
      creatorProfile,
      inspirations,
      options: {
        ...stepOptionsMap[step],
        targetTool,
        targetSite: sites.mode,
      },
    })
  );

  return `${header.join("\n")}\n---\n\n${prompts.join("\n\n---\n\n")}`;
}

export const buildFullCampaignBriefMarkdown = buildFullCampaignMasterBrief;
