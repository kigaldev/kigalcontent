import type { InspirationReferenceItem } from "@/lib/api";
import type { CampaignKit, CampaignStepId, ReelItemPayload } from "@/types/engine";

export type PromptIntent = "improve" | "execute";
export type VideoEditEngineOption = "ffmpeg_whisper" | "hyperframes" | "remotion";

interface SiteRuntimeMeta {
  siteId: "kikegallego" | "kigaldev";
  domain: string;
  brandName: string;
  localRepoPath: string;
  stackSummary: string;
  contentPathRule: string;
  editorialTone: string;
  servicesSummary: string;
}

function resolveSiteMeta(kit?: CampaignKit | null, explicitUrl?: string): SiteRuntimeMeta {
  const target = kit?.article_payload?.target_site;
  const probeUrl = (explicitUrl || kit?.article_url || "").toLowerCase();
  const isKike = target === "kikegallego" || (!target && probeUrl.includes("kikegallego.com"));

  if (isKike) {
    return {
      siteId: "kikegallego",
      domain: "kikegallego.com",
      brandName: "Kike Gallego",
      localRepoPath: "C:\\Repos\\kigalweb",
      stackSummary: "React 19 + Vite 6 (web personal estratégica / dirección)",
      contentPathRule: "Revisa la colección de guías/artículos en `C:\\Repos\\kigalweb` manteniendo el diseño existente.",
      editorialTone:
        "Estrategia empresarial, criterio directivo, dirección tecnológica y competitividad de pymes españolas.",
      servicesSummary:
        "`/analisis-ejecutivo`, `/mapa-estrategico`, `/direccion-tecnologica`, `/consejero-de-cabecera`, `/formacion`, `/contacto`",
    };
  }

  return {
    siteId: "kigaldev",
    domain: "kigaldev.com",
    brandName: "Kigaldev",
    localRepoPath: "C:\\Repos\\kigaldevWeb",
    stackSummary: "Next.js 16 + Tailwind CSS (automatización, IA aplicada y web)",
    contentPathRule: "Guarda el artículo Markdown en `C:\\Repos\\kigaldevWeb\\content\\blog\\<slug>.md` con frontmatter compatible.",
    editorialTone:
      "Implementación práctica, automatización de operaciones, arquitectura limpia y conversión web sin tecnicismos huecos.",
    servicesSummary:
      "`/servicios/automatizacion-operaciones`, `/servicios/conversion-web`, `/recursos/checklist-automatizacion`, `/presupuesto`, `/contacto`",
  };
}

const ANTI_SLOP_VOICE_BLOCK = [
  "## VOZ HUMANA OBLIGATORIA (KIKE GALLEGO · CERO AI SLOP)",
  "- Español de España natural, directo y conversacional: como un consultor con experiencia real en operaciones de pymes.",
  "- Alterna frases cortas de impacto con explicaciones concretas (tiempos, costes, cuellos de botella, métricas).",
  "- CLICHÉS PROHIBIDOS: nunca uses 'en el dinámico mundo actual', 'en la era digital', 'revoluciona tu negocio', 'lleva tu empresa al siguiente nivel', 'sin lugar a dudas', 'cabe destacar', 'es fundamental que', 'es crucial que', 'descubramos', 'desbloquea el potencial', 'soluciones innovadoras', 'transformación digital integral', 'game changer', 'no te quedes atrás', 'en conclusión'.",
  "- Prohibido cortar frases a medias o dejar preposiciones colgadas al final. Cierra siempre cada bloque.",
  "- Reglas `humanizer` + `/no-ai-slop`: elimina rayas largas abusivas (`—`), estructuras 'no es X, es Y' y adjetivos inflados.",
].join("\n");

const INSTALLED_ECOSYSTEM_BLOCK = [
  "## CONECTORES MCP Y ECOSISTEMA INSTALADO (CLAUDE CODE / CODEX)",
  "- **Orquestación y memoria:** `oh-my-claudecode (OMC)`, `Agency agents`, `claude-mem` (Memory MCP), `RTK` (ahorro de tokens en terminal).",
  "- **Conectores MCP activos:** `Firecrawl` (búsqueda/scraping web limpio), `Context7` (docs técnicas al día), `Chrome MCP` (navegador real), `Sentry` (errores).",
  "- **Diseño y vídeo instalados:** `humanizer`, `design-taste`, `canvas-design`, `UI UX Pro Max`, `Web design guidelines`, `21st.dev`, `Hyperframes`, `Higgsfield`, `Brag`, `yt-dlp`.",
].join("\n");

export function formatInspirationBlock(inspirations?: InspirationReferenceItem[]): string {
  const list = (inspirations || []).filter(Boolean);
  if (list.length === 0) {
    return "Sin referencias seleccionadas del Banco de Inspiración (prioriza estilo editorial sobrio: fondo oscuro pizarra/tinta, tipografía sans clara y alto contraste).";
  }

  return list
    .map((item, idx) => {
      const bd = item.ai_breakdown || {};
      const lines = [
        `${idx + 1}. **${item.title}** (${item.media_type})`,
        item.source_url ? `   - Enlace: ${item.source_url}` : "",
        item.what_i_like ? `   - Qué replicar: ${item.what_i_like}` : "",
        bd.hook_pattern ? `   - Patrón de gancho: ${bd.hook_pattern}` : "",
        bd.editing_pace ? `   - Ritmo de edición: ${bd.editing_pace}` : "",
        bd.visual_style ? `   - Estilo visual: ${bd.visual_style}` : "",
        bd.subtitle_style ? `   - Subtítulos: ${bd.subtitle_style}` : "",
        bd.replicable_formula ? `   - Fórmula: ${bd.replicable_formula}` : "",
      ].filter(Boolean);
      return lines.join("\n");
    })
    .join("\n");
}

interface ReelPromptParams {
  reel: ReelItemPayload;
  projectTitle: string;
  assetCode: string;
  creatorName: string;
  niche: string;
  engine: VideoEditEngineOption;
  inspirations?: InspirationReferenceItem[];
  siteDomain?: string;
}

export function buildExternalReelEditPrompt({
  reel,
  projectTitle,
  assetCode,
  creatorName,
  niche,
  engine,
  inspirations,
  siteDomain = "kigaldev.com",
}: ReelPromptParams): string {
  const engineBlock =
    engine === "hyperframes"
      ? [
          "- Motor elegido: **HyperFrames [INSTALADO]** (composición HTML/CSS/SVG sincronizada por palabra sobre MP4) + **FFmpeg** + **Faster-Whisper**.",
          "- Skills a cargar/seguir: `Hyperframes`, `viral-reel-studio`, `reels-de-prueba`, `design-taste`, `humanizer`.",
          "- Conectores y herramientas: `HyperFrames CLI`, `FFmpeg`, `ffprobe`, `faster-whisper / whisper`, `Higgsfield` (B-roll cinematográfico si hace falta), `yt-dlp`, `RTK`.",
        ]
      : engine === "remotion"
        ? [
            "- Motor elegido: **Remotion** (composiciones React 9:16 + overlays animados) + **FFmpeg** + **Faster-Whisper**.",
            "- Skills a cargar/seguir: `Remotion Skills`, `Suite oficial de GSAP`, `viral-reel-studio`, `design-taste`, `UI UX Pro Max`, `frontend-design`.",
            "- Conectores y herramientas: `Remotion CLI`, `FFmpeg`, `ffprobe`, `faster-whisper / whisper`, `21st.dev`, `RTK`.",
          ]
        : [
            "- Motor elegido: **FFmpeg + Faster-Whisper** (edición nativa de alto ritmo con subtítulos quemados `.ass`).",
            "- Skills a cargar/seguir: `FFmpeg Skill`, `viral-reel-studio`, `reels-de-prueba`, `explainroo`, `design-taste`.",
            "- Conectores y herramientas: `FFmpeg` (silenceremove, loudnorm `-14 LUFS`, libx264, aac), `ffprobe`, `faster-whisper / whisper`, `yt-dlp`, `RTK`.",
          ];

  const blocksFormatted = (reel.blocks || [])
    .map(
      (b, idx) =>
        `  ${idx + 1}. [${b.timecode || `${idx * 10}s`}] ${b.section_label}\n` +
        `     - Locución oral: "${b.audio_voiceover}"\n` +
        `     - Texto en pantalla (Zona Segura 9:16): "${b.on_screen_text}"\n` +
        `     - Dirección visual / B-roll: ${b.visual_direction}`
    )
    .join("\n");

  const rawSourceHint = reel.raw_media_url
    ? `Archivo grabado subido en KigalContent: \`${reel.raw_media_url}\` (si ejecutas esto en local y no está en esa ruta, pídemelo o dime dónde arrastrar el \`.mp4/.mov\`).`
    : "Pídeme primero la ruta de mi grabación en bruto (`.mp4` o `.mov`) en este ordenador antes de empezar a editar.";

  const inspirationText = formatInspirationBlock(inspirations);

  return [
    `# TAREA: EDICIÓN PROFESIONAL DE REEL VERTICAL 9:16 (EQUIPO MULTIAGENTE)`,
    ``,
    `Actúa como **Orquestador de Postproducción Audiovisual** para el proyecto **[${assetCode}] ${projectTitle}** (${siteDomain}).`,
    `Creador: ${creatorName} · Nicho: ${niche}`,
    ``,
    `## 1. ORQUESTACIÓN DE AGENTES (3 AGENTES)`,
    `1. **Agente 1 — Editor de Audio, Ritmo y Transcripción:**`,
    `   - Transcribe palabra a palabra con timestamps exactos (Whisper).`,
    `   - Elimina silencios >280 ms (\`silenceremove\`), respira cortes dinámicos y normaliza audio a **-14 LUFS** / True Peak **-1.0 dBTP** (\`loudnorm\`).`,
    `2. **Agente 2 — Director Visual, Motion y Subtítulos 9:16:**`,
    `   - Reescala o encuadra a vertical exacto **1080×1920 (9:16)** a 30 fps aplicando el estilo visual de las referencias adjuntas.`,
    `   - Inserta subtítulos word-level y rótulos respetando la **zona segura de IG Reels / TikTok / Shorts**: deja libre el **15% superior**, el **25% inferior** y el **18% derecho**.`,
    `   - Añade zoom sutil (105%–112%) o B-roll/tarjetas en los cambios de bloque en los primeros 3 segundos.`,
    `3. **Agente 3 — Auditor de Calidad (QA) y Exportación:**`,
    `   - Verifica con \`ffprobe\` (1080×1920, H.264 \`yuv420p\`, AAC 48kHz, duración ~${reel.duration_target_sec}s, cero texto tapado o cortes abruptos).`,
    ``,
    `## 2. SKILLS Y HERRAMIENTAS`,
    ...engineBlock,
    ``,
    `## 3. INSPIRACIÓN Y ESTILO VISUAL DEL BANCO DE REFERENCIAS`,
    inspirationText,
    ``,
    `## 4. ESPECIFICACIONES DEL REEL`,
    `- **Reel:** ${reel.reel_id} — ${reel.angle_title}`,
    `- **Gancho obligatorio (0–3s):** "${reel.hook_0_3s}"`,
    `- **Duración objetivo:** ${reel.duration_target_sec} segundos`,
    `- **Origen del vídeo:** ${rawSourceHint}`,
    ``,
    `### Guión y Dirección por Bloques`,
    blocksFormatted || "  (Sin bloques detallados; prioriza el gancho 0-3s y ritmo ágil).",
    ``,
    `## 5. ENTREGA FINAL`,
    `- Exporta como \`${assetCode}_${reel.reel_id}_final.mp4\` en la carpeta actual e indícame la ruta para subirlo como vista previa opcional en KigalContent.`,
  ].join("\n");
}

interface StepPromptParams {
  step: CampaignStepId;
  kit: CampaignKit;
  projectTitle: string;
  assetCode: string;
  creatorName: string;
  niche: string;
  icp: string;
  twitterMode?: "single" | "thread";
  threadCount?: 2 | 3;
  intent?: PromptIntent;
  inspirations?: InspirationReferenceItem[];
}

function getCurrentDraftForStep(step: CampaignStepId, kit: CampaignKit): string {
  switch (step) {
    case "article": {
      const a = kit.article_payload || {};
      return JSON.stringify(
        {
          target_site: a.target_site || "kigaldev",
          title: a.title || "",
          seo_title: a.seo_title || "",
          slug: kit.article_slug || a.slug || "",
          description: a.description || "",
          answer_first: a.answer_first || "",
          keyword: a.keyword || "",
          servicio_relacionado: a.servicio_relacionado || "",
          body_markdown: a.body_markdown || "",
          faq_items: a.faq_items || [],
        },
        null,
        2
      );
    }
    case "linkedin":
      return JSON.stringify(kit.linkedin_payload || {}, null, 2);
    case "reels":
      return JSON.stringify(kit.reels_payload || [], null, 2);
    case "carousel":
      return JSON.stringify(kit.carousel_payload || {}, null, 2);
    case "email":
      return JSON.stringify(
        {
          subject_options: kit.email_payload?.subject_options || [],
          selected_subject: kit.email_payload?.selected_subject || "",
          preview_text: kit.email_payload?.preview_text || "",
          body_markdown: kit.email_payload?.body_markdown || "",
          cta_label: kit.email_payload?.cta_label || "Leer el artículo completo →",
        },
        null,
        2
      );
    case "stories":
      return JSON.stringify(kit.stories_payload || [], null, 2);
    case "gmb":
      return JSON.stringify(kit.gmb_payload || {}, null, 2);
    case "twitter":
      return JSON.stringify(kit.twitter_payload || {}, null, 2);
  }
}

export function buildExternalStepPrompt({
  step,
  kit,
  projectTitle,
  assetCode,
  creatorName,
  niche,
  icp,
  twitterMode = "thread",
  threadCount = 3,
  intent = "execute",
  inspirations = [],
}: StepPromptParams): string {
  const site = resolveSiteMeta(kit);
  const artTitle = kit.article_payload?.title || projectTitle;
  const artAnswer = kit.article_payload?.answer_first || "";
  const artExcerpt = (kit.article_payload?.body_markdown || "").slice(0, 1800);
  const url =
    kit.article_url ||
    `https://${site.domain}/${site.siteId === "kikegallego" ? "guias" : "recursos"}/${kit.article_slug || "articulo"}`;

  const commonHeader = [
    `# PROMPT MULTIAGENTE · KIGALCONTENT [${assetCode}]`,
    `**Web destino:** ${site.domain} (${site.editorialTone})`,
    `**Tema / Proyecto:** ${projectTitle}`,
    `**Autor:** ${creatorName} · **Nicho:** ${niche} · **ICP:** ${icp}`,
    `**URL del artículo web:** ${url}`,
    ``,
  ];

  // Mode 1: IMPROVE / HUMANIZE current draft for Claude / ChatGPT / Gemini web chat
  if (intent === "improve") {
    const currentDraft = getCurrentDraftForStep(step, kit);
    const schemaByStep: Record<CampaignStepId, string> = {
      article:
        '{"title": "...", "seo_title": "<=60c", "description": "<=155c", "answer_first": "40-60 palabras", "keyword": "...", "body_markdown": ">=700 palabras con CTA y ## Preguntas frecuentes", "faq_items": [{"question": "...", "answer": "..."}]}',
      linkedin:
        '{"hook": "<=135c completo", "post_body": "sin Markdown ** ni ##, con viñetas • y enlace al artículo", "first_comment": "...", "hashtags": ["#Pymes"]}',
      reels:
        '{"reels": [{"reel_id": "reel-1", "angle_title": "...", "hook_0_3s": "...", "duration_target_sec": 45, "blocks": [{"block_id": "b1", "section_label": "Gancho (0-3s)", "timecode": "00:00 - 00:04", "audio_voiceover": "...", "on_screen_text": "...", "visual_direction": "..."}], "instagram_caption": "...", "tiktok_caption": "...", "youtube_shorts_title": "<=60c", "youtube_shorts_description": "..."}]}',
      carousel:
        '{"slides": [{"slide_number": 1, "role": "COVER|VALUE|CTA", "headline": "<=60c", "body": "<=175c"}], "caption": "...", "hashtags": ["#Pymes"]}',
      email:
        '{"subject_options": ["<=55c", "<=55c", "<=55c"], "selected_subject": "...", "preview_text": "<=90c", "body_markdown": "140-220 palabras", "cta_label": "Leer el artículo completo →"}',
      stories:
        '{"stories": [{"story_number": 1, "story_type": "POLL", "on_screen_text": "...", "poll_question": "...", "poll_options": ["...", "..."], "visual_hint": "..."}, {"story_number": 4, "story_type": "CTA_LINK", "on_screen_text": "...", "link_sticker_label": "Leer artículo completo", "link_url": "..."}]}',
      gmb: '{"summary_text": "550-1400 caracteres completos con enlace", "cta_type": "LEARN_MORE"}',
      twitter:
        '{"tweets": ["<=275 caracteres completos (incluyendo enlace en el último)"], "hashtags": ["#Pymes", "#IA"]}',
    };

    return [
      ...commonHeader,
      `## MISION: HUMANIZAR Y PULIR ESTE BORRADOR (PASO: ${step.toUpperCase()})`,
      `Actúa como **2 agentes**: 1) Editor Humano Anti-Slop en español de España (${site.domain}) y 2) Verificador estricto de formato/límites para que ni una sola frase quede cortada.`,
      ``,
      ANTI_SLOP_VOICE_BLOCK,
      ``,
      `## BORRADOR ACTUAL A MEJORAR`,
      `\`\`\`json`,
      currentDraft,
      `\`\`\``,
      ``,
      `## INSTRUCCIÓN DE SALIDA (PARA PEGAR DE VUELTA EN KIGALCONTENT)`,
      `- Conserva los datos reales, cifras y el enlace ${url}.`,
      `- Elimina cualquier cliché de IA, repetición mecánica del titular o frase cortada.`,
      `- Devuelve ÚNICAMENTE un bloque \`\`\`json ... \`\`\` válido con esta estructura exacta para importarlo en 1 clic:`,
      schemaByStep[step],
    ].join("\n");
  }

  // Mode 2: EXECUTE HEAVY WORK in Claude Code / Codex
  switch (step) {
    case "article":
      return [
        ...commonHeader,
        `## ENTORNO LOCAL Y REPOSITORIO DESTINO`,
        `- **Repositorio:** \`${site.localRepoPath}\` (${site.stackSummary})`,
        `- **Regla de publicación:** ${site.contentPathRule}`,
        `- **Servicios a enlazar dentro del CTA:** ${site.servicesSummary}`,
        `- **Slug sugerido:** \`${kit.article_slug || "articulo"}\``,
        ``,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## EQUIPO DE AGENTES (3 AGENTES) · SKILLS Y CONECTORES`,
        `1. **Agente Investigador SEO/GEO/AEO:** Valida intención de búsqueda con \`Firecrawl\` (y \`Context7\` si hay stack técnico), keyword principal y respuesta directa \`answerFirst\` (40–60 palabras).`,
        `2. **Agente Redactor Editorial Humano:** Redacta >= 750 palabras en español de España sin tópicos de IA (\`humanizer\` / \`No AI Slop\`), con casos reales de pymes, bloque CTA y sección \`## Preguntas frecuentes\`.`,
        `3. **Agente Integrador Web & Portada:** Crea el archivo del post en \`${site.localRepoPath}\`, genera o adapta una portada 16:9 coherente (\`Canvas design\` / \`Higgsfield\`), revisa accesibilidad/UI (\`Web design guidelines\`) y verifica build/typecheck antes de hacer commit.`,
        `- **Skills recomendadas:** \`seo-optimizer\`, \`SEO y GEO\`, \`seo-fundamentals\`, \`copywriting\`, \`humanizer\`, \`design-taste\`, \`frontend-design\`, \`oh-my-claudecode (OMC)\`.`,
        ``,
        `## BORRADOR DE PARTIDA`,
        artTitle ? `- **Titular:** ${artTitle}` : "",
        artAnswer ? `- **Respuesta rápida:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
      ]
        .filter(Boolean)
        .join("\n");

    case "linkedin":
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y CONECTORES`,
        `1. **Agente Hook & Copywriter B2B:** Escribe 1 gancho <= 135 caracteres antes de "...ver más" + cuerpo legible con saltos de línea y viñetas \`•\`, SIN símbolos Markdown (\`**\` ni \`##\`). Si conviene reforzar con un esquema o dato actual, apóyate en \`Firecrawl\` o \`Diagram Design\` / \`Archify\`.`,
        `2. **Agente Editor Anti-Slop:** Pasa el texto por \`humanizer\` / \`No AI Slop\`, adapta el enfoque a ${site.domain} (${icp}) e incluye el enlace ${url}.`,
        `- **Skills y herramientas:** \`copywriting\`, \`Marketing Skills\`, \`social-content\`, \`marketing-psychology\`, \`humanizer\`, \`Agency agents\`.`,
        ``,
        `## ENTREGABLE`,
        `Dame: **1) Hook <=135c**, **2) Cuerpo listo para copiar y pegar en LinkedIn**, **3) 1er Comentario con enlace** y **4) 3 hashtags**.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "reels": {
      const firstReel = kit.reels_payload?.[0];
      if (firstReel) {
        return buildExternalReelEditPrompt({
          reel: firstReel,
          projectTitle,
          assetCode,
          creatorName,
          niche,
          engine: "ffmpeg_whisper",
          inspirations,
          siteDomain: site.domain,
        });
      }
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## REFERENCIAS DEL BANCO DE INSPIRACIÓN`,
        formatInspirationBlock(inspirations),
        ``,
        `## EQUIPO DE AGENTES (3 AGENTES) · SKILLS Y CONECTORES`,
        `1. **Guionista de Ganchos 0–3s** (apoyado en \`Last30days\` / \`reels-de-prueba\` si hace falta validar ángulos virales), 2. **Director Visual 9:16** (respetando zonas seguras con \`design-taste\`), 3. **Postproductor \`Hyperframes\` / \`FFmpeg\` + \`Faster-Whisper\`**.`,
        `- **Skills y herramientas:** \`Hyperframes\`, \`viral-reel-studio\`, \`reels-de-prueba\`, \`explainroo\`, \`design-taste\`, \`humanizer\`, \`Higgsfield\`, \`yt-dlp\`.`,
        ``,
        `## ENTREGABLE`,
        `Crea **3 guiones de Reels distintos** (45s, 4 bloques cada uno) sobre **${artTitle}** + copys para Instagram Reels, TikTok y YouTube Shorts.`,
      ].join("\n");
    }

    case "carousel":
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea central:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## INSPIRACIÓN VISUAL SELECCIONADA`,
        formatInspirationBlock(inspirations),
        ``,
        `## EQUIPO DE AGENTES (3 AGENTES) · DISEÑO EDITORIAL HD 1080×1350`,
        `1. **Agente Estratega de Carrusel:** Extrae 7 tarjetas secuenciales (Slide 1 COVER que frene el scroll → Slides 2–6 VALUE con 1 idea concreta por lámina → Slide 7 CTA al artículo ${url}).`,
        `2. **Agente Diseñador Editorial (${site.domain}):** Maqueta las 7 tarjetas en HTML/CSS o \`Canvas design\` con formato exacto **1080×1350 (4:5)** aplicando \`UI UX Pro Max\`, \`design-taste\` y \`Diagram Design\` (si hay esquemas) coherente con ${site.domain} y las referencias del Banco de Inspiración.`,
        `3. **Agente Auditor Visual y Copy:** Verifica render real con \`Chrome MCP\` / \`Playwright\`, exporta los **7 archivos PNG** (\`slide-01.png\` .. \`slide-07.png\`) comprobando jerarquía tipográfica, márgenes respirados y cero cortes de texto.`,
        `- **Skills y herramientas:** \`canvas-design\`, \`design-taste\`, \`UI UX Pro Max\`, \`frontend-design\`, \`Diagram Design\`, \`social-content\`, \`humanizer\`, \`Chrome MCP\`.`,
        ``,
        `## ENTREGABLE`,
        `Genera las **7 imágenes PNG (1080×1350)** en una carpeta \`carousel_${kit.article_slug || "output"}\` + el **Caption de Instagram** limpio con CTA y 5 hashtags.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "email":
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS`,
        `1. **Especialista en Asuntos:** 3 asuntos naturales <=55c + preview <=90c sin clickbait barato.`,
        `2. **Redactor de Newsletter Cercana:** 150–220 palabras de tú a tú resumiendo 3 claves prácticas y enlazando al botón CTA hacia ${url}.`,
        `- **Skills y herramientas:** \`email-composer\`, \`copywriting\`, \`Marketing Skills\`, \`marketing-psychology\`, \`humanizer\`.`,
        ``,
        `## ENTREGABLE`,
        `Devuelve: **3 Asuntos**, **Preview text**, **Cuerpo listo para copiar en texto y HTML** y **Texto del botón CTA**.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "stories":
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## INSPIRACIÓN VISUAL`,
        formatInspirationBlock(inspirations),
        ``,
        `## EQUIPO DE AGENTES (2 AGENTES) · DISEÑO 1080×1920`,
        `1. **Estratega de Retención en Stories 9:16:** Story 1 obligatoria **Encuesta (POLL)** con pregunta <=65c y 2–3 opciones; Stories 2–3 de **Valor**; Story 4/5 obligatoria **Enlace (CTA_LINK)** hacia ${url}.`,
        `2. **Diseñador Visual 9:16:** Opcionalmente exporta las láminas PNG en 1080×1920 con \`canvas-design\` + \`design-taste\` dejando zonas libres para los stickers nativos de Encuesta y Enlace de Instagram.`,
        `- **Skills y herramientas:** \`canvas-design\`, \`design-taste\`, \`UI UX Pro Max\`, \`social-content\`, \`copywriting\`, \`humanizer\`.`,
        ``,
        `## ENTREGABLE`,
        `Entrega la secuencia completa de Stories + textos exactos listos para copiar o fondos PNG 1080×1920.`,
      ].join("\n");

    case "gmb":
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS`,
        `1. **Especialista en SEO Local Google Business Profile**, 2. **Editor de Síntesis (550–1.400 caracteres completos, <1.500 palabras)** para evitar recortes en Google Maps.`,
        `- **Skills y herramientas:** \`seo-optimizer\`, \`SEO y GEO\`, \`copywriting\`, \`humanizer\`.`,
        ``,
        `## ENTREGABLE`,
        `Redacta la **Novedad para Google My Business** lista para copiar y pegar en 1 clic, incluyendo llamada a la acción y enlace ${url}.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "twitter": {
      const isSingle = twitterMode === "single";
      return [
        ...commonHeader,
        ANTI_SLOP_VOICE_BLOCK,
        ``,
        INSTALLED_ECOSYSTEM_BLOCK,
        ``,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt.slice(0, 1000)}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS`,
        `1. **Estratega de X/Twitter** (tesis directa sin paja, contrastable con \`Last30days\` / \`Firecrawl\` si aplica), 2. **Auditor Estricto <=275 caracteres por tweet**.`,
        `- **Skills y herramientas:** \`social-content\`, \`copywriting\`, \`Last30days\`, \`humanizer\`.`,
        ``,
        isSingle
          ? `## ENTREGABLE: 1 TWEET SIMPLE\nRedacta **1 único tweet** (<=275 caracteres reales, frase completa) con el enlace ${url}.`
          : `## ENTREGABLE: HILO DE ${threadCount} TWEETS\nRedacta **${threadCount} tweets** (cada uno <=275 caracteres completos):\n- Tweet 1/${threadCount}: gancho directo + 🧵.\n` +
            (threadCount === 3 ? `- Tweet 2/3: claves prácticas reales.\n` : "") +
            `- Tweet ${threadCount}/${threadCount}: cierre con enlace ${url} + 1-2 hashtags.`,
      ]
        .filter(Boolean)
        .join("\n");
    }
  }
}

export function buildFullCampaignBriefMarkdown(params: {
  kit: CampaignKit;
  projectTitle: string;
  assetCode: string;
  creatorName: string;
  niche: string;
  icp: string;
  inspirations?: InspirationReferenceItem[];
}): string {
  const { kit, projectTitle, assetCode, creatorName, niche, icp, inspirations = [] } = params;
  const site = resolveSiteMeta(kit);
  const art = kit.article_payload || {};
  const li = kit.linkedin_payload || {};
  const reels = kit.reels_payload || [];
  const car = kit.carousel_payload || {};
  const em = kit.email_payload || {};
  const stories = kit.stories_payload || [];
  const gmb = kit.gmb_payload || {};
  const tw = kit.twitter_payload || {};

  const reelSections =
    reels.length > 0
      ? reels
          .map(
            (r, idx) =>
              `### Reel ${idx + 1}: ${r.angle_title}\n` +
              `- **Gancho 0-3s:** ${r.hook_0_3s}\n` +
              (r.blocks || [])
                .map(
                  (b) =>
                    `  - [${b.timecode}] **${b.section_label}** — Voz: "${b.audio_voiceover}" | Pantalla: \`${b.on_screen_text}\` | Plano: ${b.visual_direction}`
                )
                .join("\n") +
              `\n- **IG Caption:** ${r.instagram_caption}\n- **TikTok:** ${r.tiktok_caption}\n- **YT Shorts (${r.youtube_shorts_title}):** ${r.youtube_shorts_description}`
          )
          .join("\n\n")
      : "_Pendiente de generar en el Paso 3._";

  const slideSections =
    car.slides && car.slides.length > 0
      ? car.slides
          .map((s) => `- **Slide ${s.slide_number} (${s.role}):** ${s.headline} — ${s.body}`)
          .join("\n") +
        `\n\n**Caption IG:** ${car.caption || ""}\n**Hashtags:** ${(car.hashtags || []).join(" ")}`
      : "_Pendiente de generar en el Paso 4._";

  const storySections =
    stories.length > 0
      ? stories
          .map(
            (s) =>
              `- **Story ${s.story_number} (${s.story_type}):** ${s.on_screen_text}` +
              (s.poll_question ? ` | Encuesta: "${s.poll_question}" (${(s.poll_options || []).join(" / ")})` : "") +
              (s.link_url ? ` | Sticker enlace: ${s.link_url}` : "")
          )
          .join("\n")
      : "_Pendiente de generar en el Paso 6._";

  return [
    `# BRIEF COMPLETO DE CAMPAÑA [${assetCode}] — ${projectTitle}`,
    ``,
    `- **Marca / Autor:** ${creatorName} (${niche})`,
    `- **Cliente Ideal (ICP):** ${icp}`,
    `- **Web Destino:** ${site.domain} · Repo local: \`${site.localRepoPath}\``,
    `- **URL Canónica del Artículo:** ${kit.article_url}`,
    ``,
    ANTI_SLOP_VOICE_BLOCK,
    ``,
    `## REFERENCIAS DEL BANCO DE INSPIRACIÓN`,
    formatInspirationBlock(inspirations),
    ``,
    `---`,
    `## PASO 1 · ARTÍCULO WEB (${site.domain})`,
    `- **SEO Title:** ${art.seo_title || ""}`,
    `- **Meta Description:** ${art.description || ""}`,
    `- **Answer First (GEO/AEO):** ${art.answer_first || ""}`,
    `- **Keyword:** ${art.keyword || ""}`,
    `- **Servicio CTA:** ${art.servicio_relacionado || ""} (${art.cta_url || ""})`,
    ``,
    art.body_markdown || "_Artículo pendiente de redactar._",
    ``,
    `---`,
    `## PASO 2 · LINKEDIN`,
    `**Gancho:** ${li.hook || ""}\n\n${li.post_body || "_Pendiente_"}\n\n**1er Comentario:** ${li.first_comment || ""}\n**Hashtags:** ${(li.hashtags || []).join(" ")}`,
    ``,
    `---`,
    `## PASO 3 · 3 REELS VERTICALES 9:16`,
    reelSections,
    ``,
    `---`,
    `## PASO 4 · CARRUSEL INSTAGRAM (1080×1350)`,
    slideSections,
    ``,
    `---`,
    `## PASO 5 · EMAIL NEWSLETTER`,
    `**Asuntos:** ${(em.subject_options || []).join(" | ")}\n**Preview:** ${em.preview_text || ""}\n\n${em.body_markdown || "_Pendiente_"}\n\n**Botón:** ${em.cta_label || "Leer el artículo completo →"} -> ${em.cta_url || kit.article_url}`,
    ``,
    `---`,
    `## PASO 6 · STORIES DE INSTAGRAM`,
    storySections,
    ``,
    `---`,
    `## PASO 7 · GOOGLE MY BUSINESS`,
    gmb.summary_text || "_Pendiente_",
    ``,
    `---`,
    `## PASO 8 · X / TWITTER`,
    (tw.tweets || []).length > 0
      ? (tw.tweets || []).map((t, i) => `### Tweet ${i + 1}\n${t}`).join("\n\n")
      : "_Pendiente_",
  ].join("\n");
}
