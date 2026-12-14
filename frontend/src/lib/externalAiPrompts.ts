import type { CampaignKit, CampaignStepId, ReelItemPayload } from "@/types/engine";

export type VideoEditEngineOption = "ffmpeg_whisper" | "hyperframes" | "remotion";

interface ReelPromptParams {
  reel: ReelItemPayload;
  projectTitle: string;
  assetCode: string;
  creatorName: string;
  niche: string;
  engine: VideoEditEngineOption;
}

export function buildExternalReelEditPrompt({
  reel,
  projectTitle,
  assetCode,
  creatorName,
  niche,
  engine,
}: ReelPromptParams): string {
  const engineBlock =
    engine === "hyperframes"
      ? [
          "- Motor elegido: **HyperFrames** (composición HTML/CSS/SVG sincronizada por palabra sobre MP4) + **FFmpeg** + **Whisper**.",
          "- Skills a cargar/seguir: `viral-reel-studio`, `explainroo`, `design-taste`.",
          "- Herramientas obligatorias: `HyperFrames CLI`, `FFmpeg`, `ffprobe`, `faster-whisper / whisper`.",
        ]
      : engine === "remotion"
        ? [
            "- Motor elegido: **Remotion** (composiciones React 9:16 + overlays animados) + **FFmpeg** + **Whisper**.",
            "- Skills a cargar/seguir: `viral-reel-studio`, `scroll-experience`, `design-taste`, `frontend-design`.",
            "- Herramientas obligatorias: `Remotion CLI`, `FFmpeg`, `ffprobe`, `faster-whisper / whisper`.",
          ]
        : [
            "- Motor elegido: **FFmpeg + Whisper** (edición nativa de alto ritmo con subtítulos quemados `.ass`).",
            "- Skills a cargar/seguir: `viral-reel-studio`, `explainroo`, `design-taste`.",
            "- Herramientas obligatorias: `FFmpeg` (silenceremove, loudnorm `-14 LUFS`, libx264, aac), `ffprobe`, `faster-whisper / whisper`.",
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
    ? `Archivo grabado subido en KigalContent: \`${reel.raw_media_url}\` (si ejecutas esto en tu PC local y el archivo no está en esa ruta, pídemelo o dime dónde arrastrar el \`.mp4/.mov\`).`
    : "Pídeme primero la ruta de mi grabación en bruto (`.mp4` o `.mov`) en este ordenador antes de empezar a editar.";

  return [
    `# TAREA: EDICIÓN PROFESIONAL DE REEL VERTICAL 9:16 (CON EQUIPO MULTIAGENTE)`,
    ``,
    `Actúa como **Orquestador de Postproducción Audiovisual** para el proyecto **[${assetCode}] ${projectTitle}**.`,
    `Creador: ${creatorName} · Nicho: ${niche}`,
    ``,
    `## 1. ORQUESTACIÓN DE AGENTES RECOMENDADA (3 AGENTES)`,
    `Divide el trabajo en **3 agentes especializados** (en paralelo o en pipeline secuencial):`,
    `1. **Agente 1 — Editor de Audio, Ritmo y Transcripción:**`,
    `   - Transcribe palabra a palabra con timestamps exactos (Whisper).`,
    `   - Elimina silencios mayores a 280 ms (\`silenceremove\`), respira cortes dinámicos entre frases y normaliza el audio a **-14 LUFS** / True Peak **-1.0 dBTP** (\`loudnorm\`).`,
    `2. **Agente 2 — Director Visual, Motion y Subtítulos 9:16:**`,
    `   - Reescala o encuadra a vertical exacto **1080×1920 (9:16)** a 30 fps.`,
    `   - Inserta subtítulos word-level de alto contraste y los rótulos de pantalla respetando estrictamente la **zona segura de Instagram Reels / TikTok / YouTube Shorts** (dejar libre el 15% superior, el 25% inferior y el 18% derecho donde van los iconos).`,
    `   - Añade zoom sutil (105%–112%) o B-roll/tarjetas en los cambios de bloque para mantener retención en los primeros 3 segundos.`,
    `3. **Agente 3 — Auditor de Calidad (QA) y Exportación:**`,
    `   - Verifica el render final con \`ffprobe\` (resolución 1080×1920, codec H.264 \`yuv420p\`, audio AAC 48kHz, duración objetivo ~${reel.duration_target_sec}s, sin cortes abruptos ni texto tapado).`,
    ``,
    `## 2. SKILLS Y HERRAMIENTAS A UTILIZAR`,
    ...engineBlock,
    ``,
    `## 3. ARCHIVO DE ENTRADA Y ESPECIFICACIONES DEL REEL`,
    `- **Reel:** ${reel.reel_id} — ${reel.angle_title}`,
    `- **Gancho obligatorio (0–3s):** "${reel.hook_0_3s}"`,
    `- **Duración objetivo:** ${reel.duration_target_sec} segundos`,
    `- **Origen del vídeo:** ${rawSourceHint}`,
    ``,
    `### Guión y Dirección por Bloques`,
    blocksFormatted || "  (Sin bloques detallados; prioriza el gancho 0-3s y ritmo ágil).",
    ``,
    `## 4. ENTREGA FINAL`,
    `- Guarda el archivo terminado como \`${assetCode}_${reel.reel_id}_final.mp4\` en el escritorio o carpeta actual y dime la ruta exacta para subirlo de vuelta a KigalContent (Paso 3 → "Subir Vídeo Final Editado").`,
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
}: StepPromptParams): string {
  const artTitle = kit.article_payload?.title || projectTitle;
  const artAnswer = kit.article_payload?.answer_first || "";
  const artExcerpt = (kit.article_payload?.body_markdown || "").slice(0, 1800);
  const url = kit.article_url || `https://kigaldev.com/recursos/${kit.article_slug || "articulo"}`;

  const commonHeader = [
    `# PROMPT MULTIAGENTE · KIGALCONTENT [${assetCode}]`,
    `**Tema / Proyecto:** ${projectTitle}`,
    `**Autor:** ${creatorName} · **Nicho:** ${niche} · **Cliente ideal (ICP):** ${icp}`,
    `**URL del artículo web:** ${url}`,
    ``,
  ];

  switch (step) {
    case "article":
      return [
        ...commonHeader,
        `## EQUIPO DE AGENTES (3 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 3 agentes en secuencia:`,
        `  1. **Agente Investigador SEO/GEO/AEO** (intención de búsqueda, keyword principal, bloque de respuesta directa \`answerFirst\` de 40–60 palabras).`,
        `  2. **Agente Redactor Editorial Humano** (redacción clara en español de España, sin tópicos de IA ni relleno, con ejemplos prácticos para pymes).`,
        `  3. **Agente Auditor On-Page & Formato** (revisa H2/H3, checklist accionable, 3–5 FAQs y descripción meta <=155 caracteres).`,
        `- **Skills:** \`seo-optimizer\`, \`seo-fundamentals\`, \`copywriting\`, \`humanizer\`, \`content-research-writer\`.`,
        `- **Herramientas:** Búsqueda web (si tienes acceso) para datos recientes + formato Markdown compatible con Next.js (\`kigaldev.com\`).`,
        ``,
        `## ENTREGABLE QUE NECESITO`,
        `Devuelve en español: **Título**, **SEO Title (<=60 chars)**, **Meta Description (<=155 chars)**, **Respuesta Directa AEO (answerFirst)**, **Artículo completo en Markdown** (mín. 800 palabras con H2, listas y pasos reales) y **3–4 Preguntas Frecuentes (FAQ)** + **Prompt de imagen de portada**.`,
      ].join("\n");

    case "linkedin":
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 2 agentes:`,
        `  1. **Agente Hook & Copywriter B2B** (crea 1 gancho <=135 caracteres antes de "...ver más" + cuerpo legible con saltos de línea y viñetas \`•\`, SIN símbolos Markdown \`**\` ni \`##\`).`,
        `  2. **Agente Editor Anti-Slop** (elimina frases genéricas de IA, adapta el tono a ${icp} e incluye el enlace ${url} al final o en el 1er comentario).`,
        `- **Skills:** \`copywriting\`, \`social-content\`, \`marketing-psychology\`, \`humanizer\`.`,
        `- **Herramientas:** Análisis de legibilidad en pantalla móvil de LinkedIn (líneas cortas).`,
        ``,
        `## ENTREGABLE`,
        `Dame: **1) Frase de apertura (<=135c)**, **2) Cuerpo listo para copiar y pegar en LinkedIn (sin Markdown)**, **3) 1er Comentario con enlace** y **4) 3 hashtags**.`,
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
        });
      }
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## EQUIPO DE AGENTES (3 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 3 agentes: 1) Guionista de Ganchos 0–3s, 2) Director Visual 9:16 (plano + texto en pantalla segura), 3) Postproductor \`FFmpeg\` + \`Whisper\`.`,
        `- **Skills:** \`viral-reel-studio\`, \`explainroo\`, \`design-taste\`, \`humanizer\`.`,
        `- **Herramientas:** \`FFmpeg\`, \`ffprobe\`, \`faster-whisper\`.`,
        ``,
        `## ENTREGABLE`,
        `Crea **3 guiones de Reels distintos** (45s aprox., en 2 columnas: Lo que digo vs Lo que se ve en pantalla) para Instagram Reels, TikTok y YouTube Shorts + copy de publicación para cada red.`,
      ]
        .filter(Boolean)
        .join("\n");
    }

    case "carousel":
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea central:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 2 agentes: 1) Estratega de Carrusel (extrae 7 slides secuenciales: Portada gancho → 5 ideas clave → CTA final), 2) Diseñador de Micro-Copy 4:5 (máx. 8 palabras de titular y 22 palabras de cuerpo por tarjeta).`,
        `- **Skills:** \`canvas-design\`, \`social-content\`, \`copywriting\`, \`design-taste\`.`,
        `- **Herramientas:** Formato 4:5 (1080×1350 px). Si estás en Claude Code/Codex puedes renderizar las 7 tarjetas en PNG con Canvas/HTML-to-Image.`,
        ``,
        `## ENTREGABLE`,
        `Devuelve las **7 diapositivas** (Nº, Rol, Titular corto, Texto breve) + el **Caption de Instagram** con enlace/instrucción y 5 hashtags.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "email":
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 2 agentes: 1) Especialista en Asuntos y Apertura (3 asuntos de <50 caracteres + preview text), 2) Redactor de Newsletter Conversacional (resume lo justo para generar curiosidad y dirige el clic al enlace ${url}).`,
        `- **Skills:** \`email-composer\`, \`copywriting\`, \`marketing-psychology\`, \`humanizer\`.`,
        `- **Herramientas:** Redacción compatible con SMTP directo (Hostinger Webmail / Airtable Leads).`,
        ``,
        `## ENTREGABLE`,
        `Dame: **3 opciones de Asunto**, **Preview text**, **Cuerpo del email (<200 palabras, tono cercano de ${creatorName})** y **Texto del botón CTA** hacia ${url}.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "stories":
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 2 agentes: 1) Estratega de Retención en Stories 9:16, 2) Diseñador de Stickers Interactivos.`,
        `- **Skills:** \`social-content\`, \`copywriting\`, \`marketing-psychology\`.`,
        `- **Herramientas:** Formato vertical 9:16 de Instagram Stories.`,
        ``,
        `## ENTREGABLE (4 STORIES OBLIGATORIAS)`,
        `- **Story 1 (OBLIGATORIA Encuesta / POLL):** texto breve + pregunta de encuesta + 2–3 opciones para generar interacción rápida.`,
        `- **Stories 2 y 3 (VALOR):** ideas prácticas rápidas extraídas del artículo + qué foto/vídeo de fondo usar.`,
        `- **Story 4 (OBLIGATORIA ENLACE FINAL):** texto invitando a leer la guía completa + etiqueta de sticker + enlace exacto ${url}.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "gmb":
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 2 agentes: 1) Especialista en SEO Local Google Business Profile, 2) Editor de Síntesis (<1.450 caracteres para no ser recortado por Google Maps).`,
        `- **Skills:** \`seo-optimizer\`, \`copywriting\`, \`humanizer\`.`,
        `- **Herramientas:** Publicación compatible con ficha de Google My Business / Make.com.`,
        ``,
        `## ENTREGABLE`,
        `Redacta una **Novedad para Google My Business** de máximo **1.400 caracteres** (siempre < 1.500 palabras y <= 1.500 caracteres), tono cercano de negocio local/B2B, explicando qué resuelve el artículo e incluyendo llamada a la acción hacia ${url}.`,
      ]
        .filter(Boolean)
        .join("\n");

    case "twitter": {
      const isSingle = twitterMode === "single";
      return [
        ...commonHeader,
        `## ARTÍCULO BASE`,
        `- **Titular:** ${artTitle}`,
        artAnswer ? `- **Idea clave:** ${artAnswer}` : "",
        artExcerpt ? `\n${artExcerpt.slice(0, 1000)}\n` : "",
        `## EQUIPO DE AGENTES (2 AGENTES) · SKILLS Y HERRAMIENTAS`,
        `- **Número de agentes:** 2 agentes: 1) Estratega Viral de X (ganchos directos y síntesis sin paja), 2) Auditor Estricto de Límite (verifica <= 275 caracteres por tweet).`,
        `- **Skills:** \`social-content\`, \`copywriting\`, \`humanizer\`.`,
        `- **Herramientas:** Contador de caracteres estricto de X (máx. 280 por tweet).`,
        ``,
        isSingle
          ? `## ENTREGABLE: 1 TWEET SIMPLE\nRedacta **1 único tweet** de máximo **275 caracteres** en total que resuma la idea más potente e incluya el enlace ${url}.`
          : `## ENTREGABLE: HILO DE ${threadCount} TWEETS\nRedacta un hilo de **exactamente ${threadCount} tweets** (cada uno <= 275 caracteres):\n- Tweet 1/${threadCount}: gancho fuerte + 🧵.\n` +
            (threadCount === 3 ? `- Tweet 2/3: pasos o claves accionables concretas.\n` : "") +
            `- Tweet ${threadCount}/${threadCount}: cierre práctico + enlace ${url} + 1-2 hashtags.`,
      ]
        .filter(Boolean)
        .join("\n");
    }
  }
}
