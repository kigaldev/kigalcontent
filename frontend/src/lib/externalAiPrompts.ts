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
  siteId: BlogTargetSite;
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

export const SITE_SERVICES_CATALOG: Record<BlogTargetSite, SiteRuntimeMeta> = {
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

export function recommendTargetSiteClient(title: string, notes = ""): BlogTargetSite {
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

export function resolveSiteMeta(
  kit?: CampaignKit | null,
  explicitSite?: BlogTargetSite
): SiteRuntimeMeta {
  if (explicitSite && SITE_SERVICES_CATALOG[explicitSite]) {
    return SITE_SERVICES_CATALOG[explicitSite];
  }
  const target = kit?.article_payload?.target_site ?? kit?.article_payload?.idea_study?.target_site;
  if (target === "kikegallego" || target === "kigaldev") {
    return SITE_SERVICES_CATALOG[target];
  }
  const probeUrl = (kit?.article_url || "").toLowerCase();
  if (probeUrl.includes("kikegallego.com")) {
    return SITE_SERVICES_CATALOG.kikegallego;
  }
  return SITE_SERVICES_CATALOG.kigaldev;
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

export const CHANNEL_PROMPT_SPECS: Record<CampaignStepId, ChannelPromptSpec> = {
  article: {
    id: "article",
    num: 1,
    shortTitle: "Blog Web",
    channelTitle: "Artículo Blog Web (SEO + GEO + AEO + Publicación)",
    analyticsChannelLabel: "Blog Web",
    mission:
      "Investigar datos reales, redactar el artículo pilar (>= 750 palabras, zero AI slop) y dejarlo integrado en el repositorio web elegido manteniendo la estética exacta del sitio.",
    agents: [
      {
        name: "Agente 1 — Investigador SEO / GEO / AEO",
        role: "Valida intención de búsqueda real con Firecrawl, fija keyword principal, redacta respuesta directa answerFirst (40–60 palabras citables por ChatGPT/Perplexity/Google AI Overviews) y verifica datos.",
      },
      {
        name: "Agente 2 — Redactor Editorial Humano",
        role: "Escribe >= 750 palabras en español de España directo (sin clichés de IA), con H2/H3 escaneables, ejemplos de pyme, bloque CTA al servicio del sitio y sección ## Preguntas frecuentes.",
      },
      {
        name: "Agente 3 — Integrador Web, Portada & QA",
        role: "Crea el artículo en el repositorio local (kigaldevWeb o kigalweb), diseña portada 16:9 coherente y valida build/typecheck antes de confirmar.",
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
    connectors: ["Firecrawl (MCP)", "Context7 (MCP)", "Chrome MCP", "claude-mem", "Higgsfield / Canvas design", "RTK"],
    deliverable:
      "Artículo Markdown publicado/listo en el repo local destino + portada 16:9 coherente + URL canónica confirmada para alimentar los Pasos 2–8.",
    qualityChecklist: [
      "Extensión mínima >= 750 palabras reales (cero relleno ni frases cortadas).",
      "answerFirst entre 40 y 60 palabras en la apertura.",
      "Bloque CTA natural enlazando al servicio elegido del sitio.",
      "Sección ## Preguntas frecuentes con 3–5 Q&A reales incluidas dentro del contenido.",
      "Build/typecheck en verde en el repositorio web destino antes de terminar.",
    ],
  },
  linkedin: {
    id: "linkedin",
    num: 2,
    shortTitle: "LinkedIn",
    channelTitle: "Publicación B2B de Autoridad en LinkedIn",
    analyticsChannelLabel: "LinkedIn",
    mission:
      "Transformar la tesis del artículo en un post de LinkedIn de alta retención listo para copiar y pegar (formato limpio sin Markdown crudo) que lleve tráfico calificado al artículo web.",
    agents: [
      {
        name: "Agente 1 — Estratega de Hook & Copywriter B2B",
        role: "Diseña 1 hook <= 135 caracteres antes de '...ver más' con dato o fricción real + cuerpo escaneable con saltos cortos y viñetas • (opcionalmente acompañado de esquema visual).",
      },
      {
        name: "Agente 2 — Editor Anti-Slop & Auditor de Formato",
        role: "Pasa humanizer y /no-ai-slop, elimina símbolos Markdown (** / ##), asegura cero cortes de frase e integra el enlace al artículo en el lugar elegido.",
      },
    ],
    skills: [
      "copywriting",
      "Marketing Skills",
      "social-content",
      "marketing-psychology",
      "humanizer",
      "No AI Slop (/no-ai-slop)",
      "Agency agents",
      "Diagram Design / Archify",
    ],
    connectors: ["Firecrawl (MCP)", "claude-mem"],
    deliverable:
      "1) Hook <= 135c listo para copiar, 2) Cuerpo completo en texto limpio (sin Markdown crudo), 3) 1er Comentario estratégico con enlace y 4) 3–4 hashtags sobrios.",
    qualityChecklist: [
      "Hook <= 135 caracteres completos (sin frases partidas ni clichés).",
      "Cero símbolos Markdown (** o ##); usar Unicode limpio o texto plano + viñetas •.",
      "Incluye el enlace exacto al artículo web en cuerpo o 1er comentario según configuración.",
      "Longitud óptima 140–240 palabras con ritmo visual claro para móvil.",
    ],
  },
  reels: {
    id: "reels",
    num: 3,
    shortTitle: "Reels (x3)",
    channelTitle: "Guiones & Postproducción de Reels 9:16 (IG + TikTok + Shorts)",
    analyticsChannelLabel: "Reels / Vídeo",
    mission:
      "Generar guiones grabables de alto impacto (2–3 ángulos complementarios) y/o editar las grabaciones en bruto a vertical 9:16 con subtítulos dinámicos y zonas seguras.",
    agents: [
      {
        name: "Agente 1 — Guionista de Ganchos 0–3s & Ritmo Oral",
        role: "Redacta guiones hablados naturales en español de España (bloques de 2 columnas con locución oral, rótulo en pantalla y B-roll) apoyado en ángulos probados.",
      },
      {
        name: "Agente 2 — Postproductor Audio & Director Visual 9:16",
        role: "Si hay grabación: transcribe con Faster-Whisper, limpia silencios > 280 ms, normaliza a -14 LUFS y monta subtítulos + motion graphics en zona segura 9:16.",
      },
      {
        name: "Agente 3 — Auditor QA Audiovisual",
        role: "Comprueba con ffprobe (1080×1920, H.264, AAC 48kHz), verifica zonas seguras (15% sup, 25% inf, 18% dcha) y prepara variantes tipo reels-de-prueba.",
      },
    ],
    skills: [
      "Hyperframes",
      "viral-reel-studio",
      "reels-de-prueba",
      "Remotion Skills",
      "FFmpeg Skill",
      "explainroo",
      "design-taste",
      "humanizer",
      "Last30days",
    ],
    connectors: ["HyperFrames CLI", "FFmpeg / ffprobe", "Faster-Whisper", "Higgsfield", "yt-dlp", "RTK"],
    deliverable:
      "2–3 guiones completos grabables + captions optimizados para IG Reels, TikTok y YouTube Shorts (<=60c título); y si entregas vídeo en bruto, MP4 final 1080×1920 listo para subir.",
    qualityChecklist: [
      "Gancho 0–3s visual y hablado sin intros genéricas ('En el vídeo de hoy...').",
      "Zona segura 9:16 respetada en textos en pantalla (15% sup / 25% inf / 18% der libre).",
      "Si se edita vídeo: audio normalizado a -14 LUFS, cero silencios largos, ffprobe verificado.",
      "Incluye títulos y descripciones específicas para IG Reels, TikTok y YT Shorts.",
    ],
  },
  carousel: {
    id: "carousel",
    num: 4,
    shortTitle: "Carrusel IG",
    channelTitle: "Carrusel Editorial 4:5 (1080×1350) para Instagram",
    analyticsChannelLabel: "Instagram Carrusel",
    mission:
      "Convertir las claves del artículo en un carrusel de 6–8 láminas exportado en archivos PNG 1080×1350 listos para publicar + caption de Instagram.",
    agents: [
      {
        name: "Agente 1 — Estratega de Retención por Slides",
        role: "Sintetiza el artículo en Slide 1 COVER que frene el scroll, Slides centrales de valor (1 idea accionable + máx. 28 palabras por lámina) y Slide final CTA hacia la web.",
      },
      {
        name: "Agente 2 — Diseñador Editorial & Infográfico (1080×1350)",
        role: "Maqueta las láminas en HTML/CSS + Playwright o Canvas design aplicando la estética del Banco de Inspiración, jerarquía tipográfica nítida y márgenes respirados.",
      },
      {
        name: "Agente 3 — Auditor Visual & Exportación",
        role: "Renderiza y verifica visualmente cada PNG con Chrome MCP / Playwright asegurando cero cortes, contraste AAA y entrega el caption limpio.",
      },
    ],
    skills: [
      "canvas-design",
      "design-taste",
      "UI UX Pro Max",
      "Diagram Design",
      "frontend-design",
      "social-content",
      "humanizer",
    ],
    connectors: ["Chrome MCP", "Playwright", "21st.dev", "RTK"],
    deliverable:
      "Carpeta con los PNG 1080×1350 (`slide-01.png` ... `slide-0N.png`) verificados visualmente + Caption completo de Instagram con 4–5 hashtags.",
    qualityChecklist: [
      "Todas las láminas exportadas exactamente a 1080×1350 px (ratio 4:5) sin recortes.",
      "Slide 1 <= 8 palabras de impacto; slides de valor con 1 sola idea clara (sin muros de texto).",
      "Coherencia cromática y tipográfica con la referencia seleccionada del Banco de Inspiración.",
      "Última slide invita claramente a guardar y leer la guía completa en la URL del artículo.",
    ],
  },
  email: {
    id: "email",
    num: 5,
    shortTitle: "Email",
    channelTitle: "Newsletter Resumen para Base de Datos (Hostinger / Airtable / Brevo)",
    analyticsChannelLabel: "Email Newsletter",
    mission:
      "Escribir un email breve, cercano y personal que genere apertura sin clickbait y lleve clics hacia el artículo completo de la web.",
    agents: [
      {
        name: "Agente 1 — Especialista en Asuntos y Entregabilidad",
        role: "Propone 3 asuntos naturales <= 55 caracteres + preview text <= 90 caracteres evitando palabras spam.",
      },
      {
        name: "Agente 2 — Copywriter de Newsletter de Persona a Persona",
        role: "Redacta 150–220 palabras con historia/problema concreto, 3 claves útiles y botón CTA hacia la web (en formato texto plano y HTML ligero listo para pegar).",
      },
    ],
    skills: [
      "email-composer",
      "copywriting",
      "Marketing Skills",
      "marketing-psychology",
      "humanizer",
      "No AI Slop (/no-ai-slop)",
    ],
    connectors: ["claude-mem"],
    deliverable:
      "3 Asuntos <= 55c, Preview text <= 90c, Cuerpo en texto plano y HTML responsivo limpio + Botón CTA enlazado a la URL del artículo.",
    qualityChecklist: [
      "Asuntos <= 55 caracteres completos y naturales (sin mayúsculas agresivas ni spam).",
      "Cuerpo entre 140 y 220 palabras en tono cercano de tú a tú.",
      "CTA explícito y único enlazando al artículo web completo.",
      "HTML limpio sin CSS roto para copiar/pegar en Hostinger Webmail o Brevo.",
    ],
  },
  stories: {
    id: "stories",
    num: 6,
    shortTitle: "Stories IG",
    channelTitle: "Secuencia de 3–5 Stories Interactivas (1080×1920)",
    analyticsChannelLabel: "Instagram Stories",
    mission:
      "Crear una secuencia corta que arranque con interacción real (Encuesta o Caja de Preguntas en Story 1) y termine llevando tráfico con el sticker de Enlace hacia el artículo web.",
    agents: [
      {
        name: "Agente 1 — Estratega de Retención & Interacción en Stories",
        role: "Define Story 1 interactiva obligatoria, Stories intermedias breves y última Story con CTA directo al sticker de enlace.",
      },
      {
        name: "Agente 2 — Director Visual 9:16",
        role: "Prepara textos cortos de pantalla y fondos exportables a 1080×1920 respetando huecos libres reales para los stickers nativos de Instagram.",
      },
    ],
    skills: [
      "canvas-design",
      "design-taste",
      "UI UX Pro Max",
      "social-content",
      "copywriting",
      "humanizer",
    ],
    connectors: ["Chrome MCP", "Playwright"],
    deliverable:
      "Secuencia numerada de Stories (guion de pantalla + texto exacto de encuesta/sticker + fondos PNG 1080×1920 opcionales).",
    qualityChecklist: [
      "Story 1 obligatoriamente interactiva (Encuesta POLL <= 65c con 2–3 opciones o Caja de preguntas).",
      "Máximo 18–22 palabras por Story para lectura en 3 segundos.",
      "Última Story obligatoriamente CTA_LINK con etiqueta corta y URL exacta del artículo.",
      "Espacio libre reservado en centro-inferior para stickers nativos de Instagram.",
    ],
  },
  gmb: {
    id: "gmb",
    num: 7,
    shortTitle: "Google Maps",
    channelTitle: "Novedad Local en Google My Business (< 1.500 caracteres)",
    analyticsChannelLabel: "Google Business",
    mission:
      "Redactar una actualización clara y orientada a negocio local para la ficha de Google Business Profile (< 1.500 palabras y <= 1.400 caracteres completos para evitar cortes) enlazando al artículo.",
    agents: [
      {
        name: "Agente 1 — Especialista en SEO Local (Google Business Profile)",
        role: "Enfoca la novedad en búsquedas locales de empresas/pymes y elige la llamada a la acción adecuada (Más información / Reservar / Llamar).",
      },
      {
        name: "Agente 2 — Auditor de Longitud & Anti-Slop",
        role: "Garantiza 600–1.380 caracteres reales terminados en frase completa + URL del artículo sin cortes visuales en Google Maps.",
      },
    ],
    skills: [
      "seo-optimizer",
      "SEO y GEO",
      "copywriting",
      "humanizer",
      "No AI Slop (/no-ai-slop)",
    ],
    connectors: ["claude-mem"],
    deliverable:
      "Texto exacto de Novedad para Google My Business listo para copiar y pegar (con recuento exacto de caracteres y CTA seleccionado).",
    qualityChecklist: [
      "Longitud entre 600 y 1.380 caracteres reales (siempre < 1.500 palabras y < 1.450c).",
      "Cero frases truncadas; termina con llamada a la acción clara y URL del artículo.",
      "Enfoque práctico y local comprensible para cualquier gerente.",
    ],
  },
  twitter: {
    id: "twitter",
    num: 8,
    shortTitle: "X / Twitter",
    channelTitle: "Post o Hilo en X / Twitter (<= 275 caracteres por tuit)",
    analyticsChannelLabel: "X / Twitter",
    mission:
      "Condensar la idea principal en 1 tweet contundente o un hilo ágil de 2–3 tweets con opinión real, cero relleno y enlace final al artículo web.",
    agents: [
      {
        name: "Agente 1 — Estratega de X / Twitter",
        role: "Extrae la tesis contraintuitiva o dato más fuerte (contrastable con tendencias actuales) y estructura el tweet único o hilo.",
      },
      {
        name: "Agente 2 — Auditor Estricto de 275 Caracteres",
        role: "Mide cada tweet carácter a carácter para garantizar <= 275c reales, cero cortes de palabras y 1–2 hashtags sobrios al final.",
      },
    ],
    skills: [
      "social-content",
      "copywriting",
      "Last30days",
      "humanizer",
      "No AI Slop (/no-ai-slop)",
    ],
    connectors: ["Firecrawl (MCP)", "claude-mem"],
    deliverable:
      "Tweet único o Hilo numerado (2–3 tweets) listo para copiar y pegar en X, con conteo de caracteres verificado en cada bloque.",
    qualityChecklist: [
      "Cada tweet mide <= 275 caracteres reales (enlace incluido en el último).",
      "Sin hilos robóticos ni emojis en cascada.",
      "Tesis directa desde la primera línea y 1–2 hashtags relevantes máximo.",
    ],
  },
};

export interface ChannelPromptOptions {
  targetTool: TargetAiTool;
  targetSite?: BlogTargetSite;
  servicePath?: string;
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

function buildExecutionEnvironmentBlock(tool: TargetAiTool, spec: ChannelPromptSpec): string {
  if (tool === "claude_code") {
    return [
      `<execution_environment tool="Claude Code">`,
      `- Orquesta esta tarea usando tus capacidades nativas en Claude Code (\`oh-my-claudecode (OMC)\` / subagentes, \`Agency agents\`, memoria persistente \`claude-mem\` y compresión \`RTK\` si trabajas en terminal).`,
      `- Conectores MCP disponibles cuando el canal los necesite: \`Firecrawl\` (investigación web), \`Context7\` (docs técnicas), \`Chrome MCP\` (verificación visual real en navegador).`,
      `- Skills prioritarias para este canal (${spec.shortTitle}): ${spec.skills.map((s) => `\`${s}\``).join(", ")}.`,
      `- Modo de entrega: completa todas las fases del equipo de agentes sin dejar huecos \`[POR COMPLETAR]\` y valida el checklist final antes de responder.`,
      `</execution_environment>`,
    ].join("\n");
  }

  return [
    `<execution_environment tool="Codex">`,
    `- Ejecuta esta tarea en Codex organizando subtareas claras por agente (investigación/redacción/verificación) y operando directamente sobre el entorno o archivos indicados si el paso lo requiere.`,
    `- Herramientas y conectores disponibles: ${spec.connectors.map((c) => `\`${c}\``).join(", ")}.`,
    `- Skills y metodologías a aplicar en este canal (${spec.shortTitle}): ${spec.skills.map((s) => `\`${s}\``).join(", ")}.`,
    `- Modo de entrega: verifica determinísticamente límites de caracteres, enlaces, sintaxis o build (cuando aplique) y entrega el resultado final listo para copiar o publicar sin necesidad de retoques.`,
    `</execution_environment>`,
  ].join("\n");
}

function buildBrandVoiceBlock(
  creatorProfile: CreatorProfile | null | undefined,
  site: SiteRuntimeMeta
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
    `- Autor / Marca: ${name} · Web activa: **${site.domain}** (${site.editorialTone})`,
    `- Nicho: ${niche}`,
    `- Cliente Ideal (ICP): ${icp}`,
    `- Estilo de comunicación: ${commStyle}`,
    pillars ? `- Pilares de contenido: ${pillars}` : "",
    customCtx ? `- Contexto adicional de marca: ${customCtx}` : "",
    `- REGLAS HUMANIZER + /NO-AI-SLOP OBLIGATORIAS:`,
    `  1. Español de España natural y conversacional; alterna frases cortas de impacto con datos/tiempos reales.`,
    `  2. PROHIBIDO usar clichés de IA: "en el dinámico mundo actual", "en la era digital", "revoluciona tu negocio", "lleva tu empresa al siguiente nivel", "sin lugar a dudas", "cabe destacar", "es fundamental", "es crucial", "descubramos", "desbloquea el potencial", "soluciones innovadoras", "transformación digital integral", "game changer", "no te quedes atrás", "en conclusión", "en un mundo donde".`,
    `  3. PROHIBIDO abusar de rayas largas (\`—\`), muletillas tipo *"no es X, es Y"* y adjetivos huecos.`,
    `  4. CERO frases cortadas ni preposiciones sueltas al final. Si el titular original es largo, sintetiza el concepto en 4–6 palabras naturales.`,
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
  site: SiteRuntimeMeta;
  study?: IdeaStudyPayload;
  serviceItem: SiteServiceItem;
}): string {
  const { projectTitle, assetCode, contextNotes, kit, site, study, serviceItem } = params;
  const slug = kit?.article_slug || study?.slug || slugifyBlogClient(projectTitle);
  const articleUrl =
    kit?.article_url || `${site.publicBase}/${slug}`;

  const lines = [
    `<idea_dossier_and_context>`,
    `- Código de campaña: **${assetCode || "KC"}**`,
    `- Idea / Título base: **${projectTitle}**`,
    `- Web destino: **${site.domain}** · Repositorio local: \`${site.localRepoPath}\` (${site.stackSummary})`,
    `- Slug canónico: \`${slug}\``,
    `- URL del artículo web (fuente de verdad para enlaces): ${articleUrl}`,
    `- Servicio CTA vinculado: **${serviceItem.label}** (\`https://${site.domain}${serviceItem.path}\`)`,
  ];

  if (study) {
    lines.push(`- **Estudio Estratégico previo:**`);
    if (study.thesis) lines.push(`  - Tesis central: ${study.thesis}`);
    if (study.keyword) lines.push(`  - Keyword SEO principal: \`${study.keyword}\``);
    if (study.aeo_question) lines.push(`  - Pregunta AEO (ChatGPT/Perplexity): "${study.aeo_question}"`);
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
  site: SiteRuntimeMeta;
  serviceItem: SiteServiceItem;
  articleUrl: string;
  slug: string;
  projectTitle: string;
}): string {
  const { step, options, site, serviceItem, articleUrl, slug, projectTitle } = params;
  const fullServiceUrl = `https://${site.domain}${serviceItem.path}`;
  const extra = (options.extraInstructions || "").trim();

  let body: string[] = [];

  switch (step) {
    case "article":
      body = [
        `- **Destino técnico:** trabaja en \`${site.localRepoPath}\`.`,
        `- **Regla de guardado:** ${site.contentPathRule.replace("<slug>", slug)}`,
        `- **SEO + GEO + AEO:** optimiza \`title\` (H1), \`seoTitle\` (<= 60c con keyword al inicio), \`description\` (<= 155c orientadas a CTR) y \`answerFirst\` (40–60 palabras directas citables por IAs).`,
        `- **Estructura editorial:** mínimo **750–1.050 palabras** útiles, 3–5 encabezados \`##\`, casos concretos en pymes, bloque CTA natural hacia [${serviceItem.ctaLabel}](${fullServiceUrl}) y sección final \`## Preguntas frecuentes\` con 3–5 preguntas reales.`,
        `- **Portada 16:9 & Estética:** mantén el diseño existente de \`${site.domain}\`; si generas portada visual con \`Higgsfield\` o \`Canvas design\`, evita texto incrustado complejo y respeta alto contraste.`,
        `- **Validación final:** ejecuta typecheck/build en \`${site.localRepoPath}\` antes de confirmar.`,
      ];
      break;

    case "linkedin": {
      const linkRule =
        options.linkedinLinkPlacement === "first_comment"
          ? `Coloca el enlace \`${articleUrl}\` en el **1er comentario** (y deja el cuerpo libre de enlaces externos para maximizar alcance orgánico).`
          : `Incluye el enlace \`${articleUrl}\` directamente al cierre del **cuerpo del post** y prepara también un 1er comentario de refuerzo.`;
      const formatRule =
        options.linkedinFormat === "visual_diagram"
          ? "Formato **Con esquema visual**: además del copy, diseña 1 diagrama limpio (1200×1500 o 1080×1350) usando `Diagram Design` / `Archify` o `Canvas design` para acompañar la publicación."
          : options.linkedinFormat === "actionable_list"
            ? "Formato **Lista accionable paso a paso**: desarrolla 3–5 puntos concretos con viñetas `• ` sin paja teórica."
            : "Formato **Narrativo B2B**: historia/observación real de pyme -> punto de quiebre -> aprendizaje concreto -> debate final.";
      body = [
        `- **Hook (<= 135 caracteres completos):** primera línea visible antes de "...ver más" que rompa una creencia o aporte una cifra real.`,
        `- **Formato elegido:** ${formatRule}`,
        `- **Regla de formato LinkedIn:** texto plano limpio con saltos cortos de 1–2 líneas y viñetas \`• \`. PROHIBIDO Markdown crudo (\`**\`, \`##\`).`,
        `- **Enlace al artículo:** ${linkRule}`,
        `- **Cierre:** pregunta real que invite a comentar + 3–4 hashtags sobrios.`,
      ];
      break;
    }

    case "reels": {
      const count = options.reelsCount ?? 3;
      const mode = options.reelsMode ?? "scripts_only";
      const engine = options.reelsEngine ?? "hyperframes";
      const engineDesc =
        engine === "hyperframes"
          ? "**Hyperframes [INSTALADA]** + FFmpeg + Faster-Whisper (HTML/CSS/SVG animado sobre MP4 sincronizado palabra a palabra)"
          : engine === "remotion"
            ? "**Remotion Skills** + Suite GSAP + FFmpeg + Faster-Whisper (composiciones React 9:16)"
            : "**FFmpeg Skill + Faster-Whisper** (corte de silencios > 280 ms, -14 LUFS, subtítulos quemados `.ass`)";
      body = [
        `- **Alcance:** ${mode === "edit_recording" ? "Redacta/ajusta el guion y EDITA mi grabación en bruto (pídeme la ruta de los archivos `.mp4/.mov` locales antes de procesar)." : `Genera **${count} guiones distintos de Reels grabables** sobre "${projectTitle}" listos para teleprompter y grabación en 1 toma.`}`,
        `- **Motor de postproducción asignado:** ${engineDesc}.`,
        `- **Ángulos obligatorios (${count} piezas):** 1) Gancho de problema/fricción 0–3s, 2) Sistema práctico en 3 pasos, ${count === 3 ? "3) Error caro / caso real con números." : ""}`,
        `- **Formato por bloque:** Tabla/bloques con \`Timecode\`, \`Locución exacta (oral natural)\`, \`Texto en pantalla (Zona Segura 9:16)\` y \`Plano / B-roll\`.`,
        `- **Zona segura 9:16 obligatoria:** dejar libre 15% superior, 25% inferior y 18% derecho.`,
        `- **Copy de publicación:** entrega caption adaptado para **Instagram Reels**, **TikTok** y título (<= 60c) + descripción para **YouTube Shorts**, más sugerencia de micro-variación tipo \`reels-de-prueba\`.`,
      ];
      break;
    }

    case "carousel": {
      const slides = options.carouselSlides ?? 7;
      const styleDesc =
        options.carouselStyle === "diagram_infographic"
          ? "Estilo **Infografía & Diagramas (`Diagram Design` + `UI UX Pro Max`)**: esquemas limpios de flujo/comparativa con nodos nítidos."
          : "Estilo **Editorial Sobrio (`Canvas design` + `design-taste`)**: tipografía grande de alto contraste, mucho aire blanco/oscuro y acento único.";
      body = [
        `- **Formato exacto:** **${slides} láminas PNG de 1080×1350 px (ratio 4:5)** exportadas en una carpeta local \`carousel_${slug}\`.`,
        `- **Dirección visual:** ${styleDesc}`,
        `- **Arquitectura de slides:** Slide 1 \`COVER\` (máx. 8 palabras que frenen el scroll) -> Slides 2–${slides - 1} \`VALUE\` (1 idea concreta por lámina, <= 28 palabras) -> Slide ${slides} \`CTA\` invitando a guardar y leer la guía en \`${articleUrl}\`.`,
        `- **QA visual obligatorio:** verifica cada PNG con \`Chrome MCP\` o \`Playwright\` para confirmar cero texto montado o cortado.`,
        `- **Entregable extra:** incluye el Caption de Instagram con gancho inicial + resumen + 4–5 hashtags.`,
      ];
      break;
    }

    case "email": {
      const goalRule =
        options.emailGoal === "direct_reply"
          ? "Objetivo **Respuesta directa / Conversación**: termina pidiendo que respondan al correo con una pregunta concreta de su caso (además de incluir enlace secundario al artículo)."
          : `Objetivo **Tráfico cualificado al artículo**: despierta curiosidad sin destripar todo y dirige todo el foco al botón CTA hacia \`${articleUrl}\`.`;
      body = [
        `- **Asuntos:** entrega 3 opciones naturales <= 55 caracteres completos + \`preview_text\` <= 90c sin palabras spam.`,
        `- **Cuerpo:** 150–220 palabras escritas de tú a tú (como correo personal de Kike a un cliente de confianza).`,
        `- **Objetivo elegido:** ${goalRule}`,
        `- **Formatos de entrega:** dame 1) versión **Texto plano** lista para copiar/pegar y 2) versión **HTML limpia y responsive** compatible con webmail Hostinger / Brevo.`,
      ];
      break;
    }

    case "stories": {
      const count = options.storiesCount ?? 4;
      const firstType =
        options.storiesFirstType === "question_box"
          ? "Caja de Preguntas corta sobre el dolor principal"
          : "Encuesta (POLL) rápida <= 65c con 2–3 opciones fáciles de votar";
      body = [
        `- **Secuencia exacta:** **${count} Stories** en formato vertical **1080×1920 (9:16)**.`,
        `- **Story 1 (Interacción obligatoria):** ${firstType}.`,
        `- **Stories 2–${count - 1} (Valor rápido):** 1 frase o dato visual por Story (máx. 18–22 palabras en pantalla) con sugerencia de fondo o grabación rápida a cámara.`,
        `- **Story ${count} (Tráfico obligatorio):** Sticker de enlace directo (\`CTA_LINK\`) hacia \`${articleUrl}\` con etiqueta corta tipo *"Leer guía completa"*.`,
        `- **Fondos opcionales:** genera fondos PNG limpios 1080×1920 respetando espacio inferior libre para stickers nativos de IG.`,
      ];
      break;
    }

    case "gmb": {
      const postType =
        options.gmbPostType === "local_tip"
          ? "Enfoque **Consejo práctico de negocio local**: aporta una recomendación inmediata aplicable hoy en su empresa y enlaza la guía completa."
          : "Enfoque **Novedad editorial / Artículo**: presenta la nueva guía publicada con 3 puntos clave de valor para empresas locales.";
      const ctaMap = {
        LEARN_MORE: "Más información (`LEARN_MORE`)",
        BOOK: "Reservar / Solicitar diagnóstico (`BOOK`)",
        CALL: "Llamar (`CALL`)",
      };
      body = [
        `- **Tipo de novedad:** ${postType}`,
        `- **Botón CTA de Google Business Profile:** ${ctaMap[options.gmbCtaType || "LEARN_MORE"]}.`,
        `- **Límites estrictos:** redacta entre **600 y 1.380 caracteres reales** (siempre < 1.500 palabras y sin cortes en Google Maps), cerrando con llamada a la acción y la URL exacta \`${articleUrl}\`.`,
        `- **SEO Local:** usa lenguaje claro orientado a empresas y gerentes que buscan soluciones reales en Google.`,
      ];
      break;
    }

    case "twitter": {
      const mode = options.twitterMode ?? "thread";
      const tCount = options.twitterThreadCount ?? 3;
      body =
        mode === "single"
          ? [
              `- **Formato:** **1 único Tweet** contundente (máx. **275 caracteres reales** incluyendo la URL \`${articleUrl}\`).`,
              `- **Estructura:** Gancho/tesis directa + dato o contraste real + enlace + 1–2 hashtags sobrios máximo.`,
            ]
          : [
              `- **Formato:** **Hilo de exactamente ${tCount} Tweets** (cada tweet debe medir **<= 275 caracteres reales** sin cortar palabras).`,
              `- **Estructura:** Tweet 1/${tCount} (tesis contraintuitiva + 🧵) -> ${tCount === 3 ? "Tweet 2/3 (3 claves o cifras reales) -> " : ""}Tweet ${tCount}/${tCount} (cierre directo con enlace \`${articleUrl}\` + 1–2 hashtags).`,
            ];
      break;
    }
  }

  if (extra) {
    body.push(`- **Indicación específica del usuario para este canal:** ${extra}`);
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

  const spec = CHANNEL_PROMPT_SPECS[step];
  const site = resolveSiteMeta(kit, options.targetSite);
  const study = kit?.article_payload?.idea_study;
  const servicePath =
    options.servicePath ||
    kit?.article_payload?.servicio_relacionado ||
    study?.servicio_relacionado ||
    site.services[0].path;
  const serviceItem =
    site.services.find((s) => s.path === servicePath) || site.services[0];
  const slug = kit?.article_slug || study?.slug || slugifyBlogClient(projectTitle);
  const articleUrl = kit?.article_url || `${site.publicBase}/${slug}`;

  const sections: string[] = [
    `# PROMPT MAESTRO · PASO ${spec.num}/8: ${spec.channelTitle.toUpperCase()}`,
    `> Campaña **[${assetCode || "KC"}] ${projectTitle}** · Generado para **${options.targetTool === "codex" ? "Codex" : "Claude Code"}**`,
    ``,
    `## OBJETIVO DEL CANAL`,
    spec.mission,
    ``,
    buildExecutionEnvironmentBlock(options.targetTool, spec),
    ``,
    `<agent_team_orchestration count="${spec.agents.length}">`,
    ...spec.agents.map((a, idx) => `${idx + 1}. **${a.name}:** ${a.role}`),
    `</agent_team_orchestration>`,
    ``,
    `<skills_and_connectors>`,
    `- **Skills:** ${spec.skills.map((s) => `\`${s}\``).join(", ")}`,
    `- **Conectores MCP / Herramientas:** ${spec.connectors.map((c) => `\`${c}\``).join(", ")}`,
    `</skills_and_connectors>`,
    ``,
    buildBrandVoiceBlock(creatorProfile, site),
    ``,
    buildIdeaDossierBlock({
      projectTitle,
      assetCode,
      contextNotes,
      kit,
      site,
      study,
      serviceItem,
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
    buildChannelSpecificSpec({
      step,
      options,
      site,
      serviceItem,
      articleUrl,
      slug,
      projectTitle,
    }),
    ``,
    `<deliverable_and_quality_gate>`,
    `- **Entregable esperado:** ${spec.deliverable}`,
    `- **Checklist obligatoria antes de entregar (sin que haya que retocar nada):**`,
    ...spec.qualityChecklist.map((q) => `  - [ ] ${q}`),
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
}): string {
  const {
    kit,
    projectTitle,
    assetCode,
    contextNotes = "",
    creatorProfile,
    inspirations = [],
    targetTool = "claude_code",
  } = params;

  const site = resolveSiteMeta(kit);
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
    `- **Web destino:** ${site.domain} · Repo local: \`${site.localRepoPath}\``,
    `- **URL Canónica del Artículo:** ${kit?.article_url || `${site.publicBase}/${slugifyBlogClient(projectTitle)}`}`,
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
        targetTool,
        targetSite: site.siteId,
      },
    })
  );

  return `${header.join("\n")}\n---\n\n${prompts.join("\n\n---\n\n")}`;
}

export const buildFullCampaignBriefMarkdown = buildFullCampaignMasterBrief;
