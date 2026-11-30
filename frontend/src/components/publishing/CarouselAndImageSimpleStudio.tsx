"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Wand2,
} from "lucide-react";
import { apiClient } from "@/lib/api";

export type VisualAiEngine = "z_image" | "nano_banana" | "gpt_images" | "svg_local";

export interface EditableSlidePlan {
  slide_number: number;
  role: string;
  objective: string;
  headline: string;
  subtext: string;
  prompt: string;
  rawBgUrl?: string;
  finalImageUrl?: string;
}

interface CarouselAndImageSimpleStudioProps {
  mode: "CAROUSEL" | "IMAGE_INFOGRAPHIC";
  channel: string;
  postTitle: string;
  postBody: string;
  authorName: string;
  authorHandle?: string;
  backendOnline: boolean;
  carouselUrls: string[];
  setCarouselUrls: React.Dispatch<React.SetStateAction<string[]>>;
  mediaUrl: string;
  setMediaUrl: React.Dispatch<React.SetStateAction<string>>;
  onPreviewSlideSelect?: (idx: number) => void;
  showToast: (type: "success" | "error" | "info", msg: string) => void;
}

const ROLE_OPTIONS: Array<{ value: string; label: string; defaultObj: string }> = [
  {
    value: "HOOK_COVER",
    label: "🧲 Portada (Captar miradas)",
    defaultObj: "Captar la atención en 1 segundo y lograr que deslicen",
  },
  {
    value: "VALUE",
    label: "💡 Idea clave (Explicar punto)",
    defaultObj: "Explicar una idea importante de forma clara y sencilla",
  },
  {
    value: "PROOF",
    label: "📊 Ejemplo o Resumen",
    defaultObj: "Dar una prueba práctica o resumen fácil de guardar",
  },
  {
    value: "CTA",
    label: "👉 Cierre (Pedir acción)",
    defaultObj: "Conseguir que comenten o envíen mensaje privado",
  },
];

const ENGINE_OPTIONS: Array<{ id: VisualAiEngine; label: string; hint: string }> = [
  {
    id: "z_image",
    label: "⚡ Mi MiniPC Gratis (Z-Image)",
    hint: "Genera fondos fotográficos en tu propia gráfica (0 €)",
  },
  {
    id: "nano_banana",
    label: "🍌 Google Gemini Imagen",
    hint: "Generación rápida en la nube con tu API de Gemini",
  },
  {
    id: "gpt_images",
    label: "🎨 OpenAI GPT Imagen",
    hint: "Usa tu clave de OpenAI si la tienes conectada",
  },
  {
    id: "svg_local",
    label: "📊 Fondo Oscuro Limpio (Instantáneo)",
    hint: "Crea la tarjeta al instante sin esperar a la IA",
  },
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(" ");
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? trimmed : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen base."));
    img.src = src;
  });
}

async function convertFileToJpegPayload(file: File): Promise<{
  filename: string;
  content_type: string;
  data_base64: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const maxDim = 1440;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas no disponible.");
    ctx.fillStyle = "#070B14";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const stem = file.name.replace(/\.[^.]+$/, "") || "slide";
    return {
      filename: `${stem}.jpg`,
      content_type: "image/jpeg",
      data_base64: canvas.toDataURL("image/jpeg", 0.92),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Renders a crisp 1080x1350 (4:5) slide image combining optional AI background art
 * with clean, zero-typo Spanish typography (headline, subtext, slide counter & swipe cue).
 */
async function composeSlideJpegBase64(opts: {
  bgSourceUrl?: string | null;
  stampText: boolean;
  headline: string;
  subtext: string;
  role: string;
  slideNumber: number;
  totalSlides: number;
  authorName: string;
  authorHandle: string;
}): Promise<string> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no soporta lienzo de imagen.");

  // 1. Base studio dark gradient
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0, "#050914");
  baseGrad.addColorStop(0.55, "#0B1326");
  baseGrad.addColorStop(1, "#060A14");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient glow when no background image or dark studio mode
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.22, 30, W * 0.78, H * 0.22, 520);
  glow.addColorStop(0, "rgba(34, 211, 238, 0.22)");
  glow.addColorStop(1, "rgba(34, 211, 238, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 2. Draw AI background image (cover fit) if present
  if (opts.bgSourceUrl) {
    try {
      const img = await loadImageElement(opts.bgSourceUrl);
      const imgRatio = (img.width || W) / (img.height || H);
      const targetRatio = W / H;
      let drawW = W;
      let drawH = H;
      let offsetX = 0;
      let offsetY = 0;
      if (imgRatio > targetRatio) {
        drawH = H;
        drawW = H * imgRatio;
        offsetX = (W - drawW) / 2;
      } else {
        drawW = W;
        drawH = W / imgRatio;
        offsetY = (H - drawH) / 2;
      }
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    } catch {
      // Keep clean studio gradient if image fails to load
    }
  }

  if (!opts.stampText) {
    return canvas.toDataURL("image/jpeg", 0.92);
  }

  // 3. Readability gradient overlay so text is 100% legible over any AI photo
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, "rgba(5, 9, 20, 0.55)");
  scrim.addColorStop(0.38, "rgba(5, 9, 20, 0.35)");
  scrim.addColorStop(0.68, "rgba(5, 9, 20, 0.82)");
  scrim.addColorStop(1, "rgba(5, 9, 20, 0.95)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  const padX = 84;
  const contentW = W - padX * 2;

  // 4. Top header: Author handle + Slide counter pill
  ctx.font = "600 26px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
  ctx.textBaseline = "middle";
  ctx.fillText(opts.authorHandle || opts.authorName, padX, 88);

  if (opts.totalSlides > 1) {
    const counterText = `${String(opts.slideNumber).padStart(2, "0")} / ${String(
      opts.totalSlides
    ).padStart(2, "0")}`;
    ctx.font = "700 24px ui-monospace, SFMono-Regular, Consolas, monospace";
    const pillW = ctx.measureText(counterText).width + 44;
    const pillX = W - padX - pillW;
    const pillY = 64;
    ctx.fillStyle = "rgba(8, 15, 30, 0.82)";
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, 48, 24);
    ctx.fill();
    ctx.strokeStyle = "rgba(34, 211, 238, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#67E8F9";
    ctx.fillText(counterText, pillX + 22, pillY + 25);
  }

  // 5. Accent line + Headline + Subtext anchored cleanly in lower half
  const hlText = opts.headline.trim();
  const subText = opts.subtext.trim();

  ctx.font =
    opts.role === "HOOK_COVER"
      ? "800 68px system-ui, -apple-system, Segoe UI, sans-serif"
      : "800 58px system-ui, -apple-system, Segoe UI, sans-serif";
  const hlLineH = opts.role === "HOOK_COVER" ? 80 : 70;
  const hlLines = hlText ? wrapCanvasText(ctx, hlText, contentW, 4) : [];

  ctx.font = "500 34px system-ui, -apple-system, Segoe UI, sans-serif";
  const subLineH = 46;
  const subLines = subText ? wrapCanvasText(ctx, subText, contentW, 4) : [];

  const totalTextBlockH =
    hlLines.length * hlLineH + (subLines.length > 0 ? 28 + subLines.length * subLineH : 0);
  let cursorY = Math.max(560, H - 210 - totalTextBlockH);

  // Accent bar above headline
  ctx.fillStyle = opts.role === "CTA" ? "#F59E0B" : "#22D3EE";
  ctx.beginPath();
  ctx.roundRect(padX, cursorY - 30, 88, 8, 4);
  ctx.fill();

  // Draw Headline
  ctx.font =
    opts.role === "HOOK_COVER"
      ? "800 68px system-ui, -apple-system, Segoe UI, sans-serif"
      : "800 58px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "top";
  for (const line of hlLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += hlLineH;
  }

  // Draw Subtext
  if (subLines.length > 0) {
    cursorY += 22;
    ctx.font = "500 34px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillStyle = "#CBD5E1";
    for (const line of subLines) {
      ctx.fillText(line, padX, cursorY);
      cursorY += subLineH;
    }
  }

  // 6. Footer cue ("Desliza →" on carousel slides except last)
  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, H - 122);
  ctx.lineTo(W - padX, H - 122);
  ctx.stroke();

  ctx.font = "600 25px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
  ctx.textBaseline = "middle";
  ctx.fillText(opts.authorName, padX, H - 74);

  if (opts.totalSlides > 1 && opts.slideNumber < opts.totalSlides) {
    const swipeTxt = "Desliza →";
    ctx.font = "700 26px system-ui, -apple-system, Segoe UI, sans-serif";
    const swW = ctx.measureText(swipeTxt).width;
    ctx.fillStyle = "#22D3EE";
    ctx.fillText(swipeTxt, W - padX - swW, H - 74);
  } else if (opts.role === "CTA") {
    const ctaBadge = "Guarda y comenta ★";
    ctx.font = "700 25px system-ui, -apple-system, Segoe UI, sans-serif";
    const cbW = ctx.measureText(ctaBadge).width;
    ctx.fillStyle = "#FBBF24";
    ctx.fillText(ctaBadge, W - padX - cbW, H - 74);
  }

  return canvas.toDataURL("image/jpeg", 0.92);
}

export function CarouselAndImageSimpleStudio({
  mode,
  channel,
  postTitle,
  postBody,
  authorName,
  authorHandle = "@kikegallego_",
  backendOnline,
  carouselUrls,
  setCarouselUrls,
  mediaUrl,
  setMediaUrl,
  onPreviewSlideSelect,
  showToast,
}: CarouselAndImageSimpleStudioProps) {
  const [engine, setEngine] = useState<VisualAiEngine>("z_image");
  const [stampTextOnImage, setStampTextOnImage] = useState(true);

  // Carousel guided plan state
  const [slidesPlan, setSlidesPlan] = useState<EditableSlidePlan[]>([]);
  const [planningSlides, setPlanningSlides] = useState(false);
  const [generatingSlideIdx, setGeneratingSlideIdx] = useState<number | null>(null);
  const [generatingAll, setGeneratingAll] = useState<{ current: number; total: number } | null>(
    null
  );
  const [openPromptSlides, setOpenPromptSlides] = useState<Record<number, boolean>>({});
  const [uploadingFiles, setUploadingFiles] = useState(false);

  // Single image guided state
  const [singleObjective, setSingleObjective] = useState(
    "Captar la atención en el feed y resumir la idea principal"
  );
  const [singleHeadline, setSingleHeadline] = useState("");
  const [singleSubtext, setSingleSubtext] = useState("");
  const [singlePrompt, setSinglePrompt] = useState("");
  const [singleRawBg, setSingleRawBg] = useState<string | null>(null);
  const [singlePromptOpen, setSinglePromptOpen] = useState(false);
  const [preparingSingle, setPreparingSingle] = useState(false);
  const [generatingSingle, setGeneratingSingle] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const detectSlideCount = (): number => {
    const m = `${postTitle} ${postBody}`.match(/(\d{1,2})\s*(?:slides|diapositivas|preguntas|cosas|pasos)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= 3 && n <= 10) return n + (postTitle.toLowerCase().includes("slides") ? 0 : 2);
    }
    return 6;
  };

  // --- STEP 1: Propose Carousel Plan (Objective + Text + Background Prompt per slide) ---
  const handleBuildCarouselPlan = async () => {
    if (!backendOnline) {
      showToast("error", "Sin conexión con el servidor para preparar las diapositivas.");
      return;
    }
    setPlanningSlides(true);
    try {
      const targetCount = Math.min(10, Math.max(3, detectSlideCount()));
      const res = await apiClient.prepareVisualPrompt({
        title: postTitle.trim() || "Publicación",
        body: postBody.trim() || postTitle.trim(),
        channel,
        visual_type: "CAROUSEL",
        provider: engine,
        mode: "carousel_plan",
        slide_count: targetCount,
      });

      const built: EditableSlidePlan[] = (res.slides || []).map((s, idx) => ({
        slide_number: idx + 1,
        role: s.role || (idx === 0 ? "HOOK_COVER" : idx === res.slides.length - 1 ? "CTA" : "VALUE"),
        objective:
          s.objective ||
          ROLE_OPTIONS.find((r) => r.value === s.role)?.defaultObj ||
          "Explicar un punto clave de forma sencilla",
        headline: s.headline || "",
        subtext: s.subtext || "",
        prompt: s.prompt || "",
        finalImageUrl: carouselUrls[idx] || undefined,
      }));
      setSlidesPlan(built);
      showToast(
        "success",
        `✅ Propuesta de ${built.length} diapositivas lista. Revisa los textos y pulsa Crear.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "No se pudo crear el plan de diapositivas"
      );
    } finally {
      setPlanningSlides(false);
    }
  };

  const updateSlideField = (
    idx: number,
    field: keyof EditableSlidePlan,
    value: string
  ) => {
    setSlidesPlan((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        if (field === "role") {
          const defObj = ROLE_OPTIONS.find((r) => r.value === value)?.defaultObj;
          return {
            ...s,
            role: value,
            objective: defObj || s.objective,
          };
        }
        return { ...s, [field]: value };
      })
    );
  };

  const handleAddEmptySlide = () => {
    setSlidesPlan((prev) => [
      ...prev,
      {
        slide_number: prev.length + 1,
        role: prev.length === 0 ? "HOOK_COVER" : "VALUE",
        objective:
          prev.length === 0
            ? "Captar la atención en 1 segundo"
            : "Explicar un punto clave con claridad",
        headline: prev.length === 0 ? postTitle.slice(0, 60) : `Punto clave #${prev.length}`,
        subtext: "Escribe aquí la frase corta que aparecerá en esta imagen.",
        prompt: "",
      },
    ]);
  };

  const handleRemovePlannedSlide = (idx: number) => {
    setSlidesPlan((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((s, newIdx) => ({ ...s, slide_number: newIdx + 1 }))
    );
    if (idx < carouselUrls.length) {
      setCarouselUrls((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleMovePlannedSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slidesPlan.length) return;
    setSlidesPlan((prev) => {
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy.map((s, i) => ({ ...s, slide_number: i + 1 }));
    });
    setCarouselUrls((prev) => {
      if (idx >= prev.length || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleRefreshSlidePromptWithAi = async (idx: number) => {
    const slide = slidesPlan[idx];
    if (!slide || !backendOnline) return;
    setGeneratingSlideIdx(idx);
    try {
      const res = await apiClient.prepareVisualPrompt({
        title: slide.headline || postTitle,
        body: `${slide.objective}. ${slide.subtext}`,
        channel,
        visual_type: "CAROUSEL",
        provider: engine,
        mode: "single",
        user_idea: `${slide.headline} — ${slide.subtext}`,
      });
      updateSlideField(idx, "prompt", res.prompt);
      setOpenPromptSlides((prev) => ({ ...prev, [idx]: true }));
      showToast("success", `🪄 Prompt del fondo #${idx + 1} mejorado.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error mejorando el prompt");
    } finally {
      setGeneratingSlideIdx(null);
    }
  };

  // Generate (or re-stamp text only) for one carousel slide
  const generateSingleCarouselSlide = async (
    idx: number,
    reuseExistingBg = false
  ): Promise<string | null> => {
    const slide = slidesPlan[idx];
    if (!slide) return null;

    let rawBg = reuseExistingBg ? slide.rawBgUrl : undefined;

    if (!rawBg && engine !== "svg_local") {
      let promptToUse = slide.prompt.trim();
      if (!promptToUse) {
        const prep = await apiClient.prepareVisualPrompt({
          title: slide.headline || postTitle,
          body: slide.subtext || postBody,
          channel,
          visual_type: "CAROUSEL",
          provider: engine,
          mode: "single",
        });
        promptToUse = prep.prompt;
        updateSlideField(idx, "prompt", promptToUse);
      }

      const gen = await apiClient.generateSocialVisual({
        title: slide.headline || postTitle || "Slide",
        body: slide.subtext || postBody || "Slide",
        channel,
        visual_type: "IMAGE",
        provider: engine,
        prompt: promptToUse,
        author_name: authorName,
        width: 1024,
        height: 1280,
      });
      rawBg = gen.image_url;
    }

    const composedDataUrl = await composeSlideJpegBase64({
      bgSourceUrl: rawBg,
      stampText: stampTextOnImage,
      headline: slide.headline,
      subtext: slide.subtext,
      role: slide.role,
      slideNumber: idx + 1,
      totalSlides: slidesPlan.length,
      authorName,
      authorHandle,
    });

    const uploaded = await apiClient.uploadPublishingMedia({
      filename: `carrusel-slide-${idx + 1}-${Date.now()}.jpg`,
      content_type: "image/jpeg",
      data_base64: composedDataUrl,
    });

    const finalUrl = uploaded.url;
    setSlidesPlan((prev) =>
      prev.map((s, i) =>
        i === idx ? { ...s, rawBgUrl: rawBg, finalImageUrl: finalUrl } : s
      )
    );
    setCarouselUrls((prev) => {
      const next = [...prev];
      if (idx < next.length) {
        next[idx] = finalUrl;
      } else {
        while (next.length < idx) {
          next.push(finalUrl);
        }
        next.push(finalUrl);
      }
      return next;
    });
    onPreviewSlideSelect?.(idx);
    return finalUrl;
  };

  const handleGenerateOneSlideClick = async (idx: number, reuseBg = false) => {
    if (!backendOnline) {
      showToast("error", "Conecta el servidor para generar la imagen.");
      return;
    }
    setGeneratingSlideIdx(idx);
    try {
      await generateSingleCarouselSlide(idx, reuseBg);
      showToast(
        "success",
        reuseBg
          ? `⚡ Texto actualizado al instante en la diapositiva #${idx + 1}.`
          : `✨ Diapositiva #${idx + 1} creada y añadida al carrusel.`
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error creando la diapositiva");
    } finally {
      setGeneratingSlideIdx(null);
    }
  };

  const handleGenerateAllSlides = async () => {
    if (!backendOnline || slidesPlan.length === 0) return;
    setGeneratingAll({ current: 1, total: slidesPlan.length });
    let okCount = 0;
    try {
      for (let i = 0; i < slidesPlan.length; i++) {
        setGeneratingAll({ current: i + 1, total: slidesPlan.length });
        setGeneratingSlideIdx(i);
        try {
          await generateSingleCarouselSlide(i, false);
          okCount++;
        } catch {
          // Continue with remaining slides
        }
      }
      if (okCount > 0) {
        showToast("success", `🚀 ¡Listo! ${okCount} diapositivas creadas con su texto y diseño.`);
      } else {
        showToast("error", "No se pudieron generar las diapositivas.");
      }
    } finally {
      setGeneratingSlideIdx(null);
      setGeneratingAll(null);
    }
  };

  // Upload ready-made photos from PC
  const handleUploadFromPc = async (files: FileList | null) => {
    if (!files || files.length === 0 || !backendOnline) return;
    setUploadingFiles(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files)) {
        const jpeg = await convertFileToJpegPayload(f);
        const up = await apiClient.uploadPublishingMedia(jpeg);
        if (up.url) urls.push(up.url);
      }
      if (mode === "CAROUSEL") {
        setCarouselUrls((prev) => [...prev, ...urls]);
        showToast("success", `✅ ${urls.length} foto(s) subida(s) al carrusel.`);
      } else if (urls[0]) {
        setMediaUrl(urls[0]);
        showToast("success", "✅ Imagen subida y lista para publicar.");
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error al subir imagen");
    } finally {
      setUploadingFiles(false);
    }
  };

  // --- SINGLE IMAGE HANDLERS ---
  const handlePrepareSingleIdea = async () => {
    if (!backendOnline) return;
    setPreparingSingle(true);
    try {
      const res = await apiClient.prepareVisualPrompt({
        title: singleHeadline.trim() || postTitle.trim() || "Publicación",
        body: singleSubtext.trim() || postBody.trim() || postTitle.trim(),
        channel,
        visual_type: "IMAGE",
        provider: engine,
        mode: "single",
        user_idea: singleObjective,
      });
      const first = res.slides?.[0];
      if (!singleHeadline.trim()) {
        setSingleHeadline(first?.headline || res.headline_suggestion || postTitle.slice(0, 64));
      }
      if (!singleSubtext.trim() && first?.subtext) {
        setSingleSubtext(first.subtext);
      }
      if (first?.objective) {
        setSingleObjective(first.objective);
      }
      setSinglePrompt(res.prompt);
      showToast("success", "✅ Texto y descripción visual propuestos. Edita lo que quieras y pulsa Crear.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error preparando la propuesta");
    } finally {
      setPreparingSingle(false);
    }
  };

  const handleCreateSingleImage = async (reuseBg = false) => {
    if (!backendOnline) return;
    setGeneratingSingle(true);
    try {
      let bg = reuseBg ? singleRawBg : null;
      if (!bg && engine !== "svg_local") {
        let p = singlePrompt.trim();
        if (!p) {
          const prep = await apiClient.prepareVisualPrompt({
            title: singleHeadline.trim() || postTitle || "Publicación",
            body: singleSubtext.trim() || postBody || "Publicación",
            channel,
            visual_type: "IMAGE",
            provider: engine,
            mode: "single",
          });
          p = prep.prompt;
          setSinglePrompt(p);
        }
        const gen = await apiClient.generateSocialVisual({
          title: singleHeadline.trim() || postTitle || "Imagen",
          body: singleSubtext.trim() || postBody || "Imagen",
          channel,
          visual_type: "IMAGE",
          provider: engine,
          prompt: p,
          author_name: authorName,
          width: 1024,
          height: 1280,
        });
        bg = gen.image_url;
        setSingleRawBg(bg);
      }

      const composed = await composeSlideJpegBase64({
        bgSourceUrl: bg,
        stampText: stampTextOnImage && Boolean(singleHeadline.trim() || singleSubtext.trim()),
        headline: singleHeadline.trim() || postTitle.slice(0, 68),
        subtext: singleSubtext.trim(),
        role: "HOOK_COVER",
        slideNumber: 1,
        totalSlides: 1,
        authorName,
        authorHandle,
      });

      const up = await apiClient.uploadPublishingMedia({
        filename: `imagen-post-${Date.now()}.jpg`,
        content_type: "image/jpeg",
        data_base64: composed,
      });
      setMediaUrl(up.url);
      showToast(
        "success",
        reuseBg ? "⚡ Texto actualizado sobre la imagen." : "✨ Imagen creada y lista en la vista previa."
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error creando la imagen");
    } finally {
      setGeneratingSingle(false);
    }
  };

  return (
    <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/80 p-4 space-y-4">
      {/* Hidden PC upload input */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple={mode === "CAROUSEL"}
        className="hidden"
        onChange={(e) => {
          void handleUploadFromPc(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Top Friendly Bar: Choose Engine + Text-on-Image Switch + Upload Existing */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="space-y-1">
          <span className="text-xs font-bold text-white block">
            {mode === "CAROUSEL"
              ? "🖼️ Creador Fácil de Carrusel (Paso a Paso)"
              : "🖼️ Creador Fácil de Imagen para tu Post"}
          </span>
          <span className="text-[11px] text-slate-400 block">
            Elige qué texto lleva cada imagen, su objetivo y el estilo del fondo.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={engine}
            onChange={(e) => setEngine(e.target.value as VisualAiEngine)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-cyan-400"
            title="Con qué motor quieres crear los fondos"
          >
            {ENGINE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={uploadingFiles}
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400 text-xs font-semibold text-slate-200 transition"
          >
            {uploadingFiles ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
            )}
            <span>{mode === "CAROUSEL" ? "Subir mis fotos" : "Subir mi foto"}</span>
          </button>
        </div>
      </div>

      {/* Simple Toggle: Stamp crisp Spanish text onto generated image */}
      <label className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-950/15 px-3.5 py-2.5 cursor-pointer">
        <div className="flex items-center gap-2.5">
          <Type className="h-4 w-4 text-emerald-400 shrink-0" />
          <div>
            <span className="text-xs font-semibold text-white block">
              Escribir el título y texto nítidos encima de cada imagen (Recomendado)
            </span>
            <span className="text-[11px] text-slate-400 block">
              La IA dibuja el fondo artístico sin letras raras y nosotros estampamos tu texto en español perfecto.
            </span>
          </div>
        </div>
        <input
          type="checkbox"
          checked={stampTextOnImage}
          onChange={(e) => setStampTextOnImage(e.target.checked)}
          className="h-4 w-4 accent-emerald-400 rounded cursor-pointer shrink-0"
        />
      </label>

      {/* ===================================================================== */}
      {/* MODE A: CAROUSEL GUIDED BUILDER                                       */}
      {/* ===================================================================== */}
      {mode === "CAROUSEL" && (
        <div className="space-y-4">
          {/* Action Step Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={planningSlides || !backendOnline}
              onClick={() => void handleBuildCarouselPlan()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow-sm transition"
            >
              {planningSlides ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              <span>
                {planningSlides
                  ? "Preparando textos e ideas..."
                  : slidesPlan.length > 0
                  ? "1️⃣ Volver a proponer diapositivas desde mi texto"
                  : "1️⃣ Proponer diapositivas desde mi texto"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleAddEmptySlide}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:border-slate-500 text-xs font-semibold text-slate-200 transition"
            >
              <Plus className="h-3.5 w-3.5 text-cyan-400" />
              <span>Añadir diapositiva manual</span>
            </button>

            {slidesPlan.length > 0 && (
              <button
                type="button"
                disabled={Boolean(generatingAll) || generatingSlideIdx !== null || !backendOnline}
                onClick={() => void handleGenerateAllSlides()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow-sm transition ml-auto"
              >
                {generatingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {generatingAll
                    ? `Creando imagen ${generatingAll.current} de ${generatingAll.total}...`
                    : `2️⃣ Crear las ${slidesPlan.length} imágenes del carrusel`}
                </span>
              </button>
            )}
          </div>

          {/* Empty Friendly Helper when no plan yet */}
          {slidesPlan.length === 0 && carouselUrls.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-5 text-center space-y-1.5">
              <p className="text-xs font-semibold text-slate-200">
                Todavía no hay diapositivas en este carrusel
              </p>
              <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                Pulsa el botón azul <strong>«1️⃣ Proponer diapositivas desde mi texto»</strong> para ver y editar el objetivo, el título, el texto y el fondo de cada slide antes de crearlas.
              </p>
            </div>
          )}

          {/* Slide-by-Slide Editable Cards */}
          {slidesPlan.length > 0 && (
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {slidesPlan.map((slide, idx) => {
                const isBusy = generatingSlideIdx === idx;
                const promptVisible = Boolean(openPromptSlides[idx]);
                const existingImg = slide.finalImageUrl || carouselUrls[idx];

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-3"
                  >
                    {/* Card Header: Slide Number + Role Selector + Reorder/Delete */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-xs font-bold text-cyan-200">
                          Diapositiva {idx + 1} de {slidesPlan.length}
                        </span>
                        <select
                          value={slide.role}
                          onChange={(e) => updateSlideField(idx, "role", e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMovePlannedSlide(idx, -1)}
                          title="Subir diapositiva"
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === slidesPlan.length - 1}
                          onClick={() => handleMovePlannedSlide(idx, 1)}
                          title="Bajar diapositiva"
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePlannedSlide(idx)}
                          title="Eliminar esta diapositiva"
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Two-column body: Left = Live 4:5 Card Preview, Right = Clear Editable Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-3.5 items-start">
                      {/* Left Live Visual Preview (shows real image if generated, else live dark mockup!) */}
                      <div
                        onClick={() => onPreviewSlideSelect?.(idx)}
                        className="aspect-[4/5] w-full max-w-[148px] mx-auto rounded-lg border border-slate-700 overflow-hidden bg-gradient-to-b from-[#070B14] via-[#0F172A] to-[#050811] relative flex flex-col justify-between p-2.5 cursor-pointer select-none shadow-inner"
                        title="Vista previa de cómo quedará esta diapositiva"
                      >
                        {existingImg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={existingImg}
                            alt={`Diapositiva ${idx + 1}`}
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : (
                          <>
                            <div className="flex items-center justify-between text-[8px] text-slate-400 font-mono">
                              <span className="truncate">{authorHandle}</span>
                              <span className="px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-300">
                                {String(idx + 1).padStart(2, "0")}/{String(slidesPlan.length).padStart(2, "0")}
                              </span>
                            </div>
                            <div className="space-y-1 mt-auto">
                              <div className="h-0.5 w-5 bg-cyan-400 rounded" />
                              <p className="text-[10px] font-extrabold text-white leading-tight line-clamp-3">
                                {slide.headline || "Sin título"}
                              </p>
                              {slide.subtext && (
                                <p className="text-[8px] text-slate-300 leading-snug line-clamp-3">
                                  {slide.subtext}
                                </p>
                              )}
                            </div>
                            <div className="pt-1 mt-1 border-t border-slate-800 flex justify-between text-[7px] text-cyan-300 font-semibold">
                              <span className="text-slate-500">Boceto</span>
                              <span>{idx < slidesPlan.length - 1 ? "Desliza →" : "CTA ★"}</span>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Right Editable Fields */}
                      <div className="space-y-2.5">
                        {/* 1. Objective */}
                        <div>
                          <label className="block text-[11px] font-semibold text-amber-300 mb-0.5">
                            🎯 ¿Para qué sirve esta diapositiva? (Objetivo)
                          </label>
                          <input
                            type="text"
                            value={slide.objective}
                            onChange={(e) => updateSlideField(idx, "objective", e.target.value)}
                            placeholder="Ej. Captar la atención con una pregunta directa"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        {/* 2. Headline printed on slide */}
                        <div>
                          <label className="block text-[11px] font-semibold text-cyan-300 mb-0.5">
                            ✍️ Título grande que se verá en la imagen
                          </label>
                          <input
                            type="text"
                            value={slide.headline}
                            onChange={(e) => updateSlideField(idx, "headline", e.target.value)}
                            placeholder="Escribe el titular corto y claro de esta diapositiva"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                          />
                        </div>

                        {/* 3. Subtext printed on slide */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-0.5">
                            💬 Frase corta de explicación debajo del título
                          </label>
                          <textarea
                            rows={2}
                            value={slide.subtext}
                            onChange={(e) => updateSlideField(idx, "subtext", e.target.value)}
                            placeholder="Frase breve y fácil de leer (opcional)"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400 resize-y"
                          />
                        </div>

                        {/* 4. Editable Background AI Prompt (clean toggle so it's never overwhelming, yet 1-click editable!) */}
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenPromptSlides((prev) => ({
                                ...prev,
                                [idx]: !prev[idx],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:text-violet-200 transition"
                          >
                            {promptVisible ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            <span>
                              🎨 {promptVisible ? "Ocultar instrucciones del fondo IA (Prompt)" : "Ver / Editar instrucciones del fondo IA (Prompt)"}
                            </span>
                          </button>

                          {promptVisible && (
                            <div className="mt-1.5 rounded-lg border border-violet-500/30 bg-violet-950/15 p-2.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] text-violet-200">
                                  Describe qué foto o ilustración de fondo quieres detrás del texto:
                                </span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleRefreshSlidePromptWithAi(idx)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/25 hover:bg-violet-500/40 text-[10px] font-semibold text-violet-100 transition"
                                >
                                  <Wand2 className="h-3 w-3" />
                                  <span>Mejorar con IA</span>
                                </button>
                              </div>
                              <textarea
                                rows={2}
                                value={slide.prompt}
                                onChange={(e) => updateSlideField(idx, "prompt", e.target.value)}
                                placeholder="Describe la escena visual de fondo..."
                                className="w-full rounded-lg border border-violet-500/30 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-violet-400 resize-y"
                              />
                            </div>
                          )}
                        </div>

                        {/* Slide Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy || Boolean(generatingAll)}
                            onClick={() => void handleGenerateOneSlideClick(idx, false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {existingImg
                                ? `🔄 Regenerar fondo + texto (#${idx + 1})`
                                : `✨ Crear imagen #${idx + 1}`}
                            </span>
                          </button>

                          {slide.rawBgUrl && stampTextOnImage && (
                            <button
                              type="button"
                              disabled={isBusy || Boolean(generatingAll)}
                              onClick={() => void handleGenerateOneSlideClick(idx, true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition"
                              title="Actualiza al instante el título y texto sobre el mismo fondo sin esperar a la IA"
                            >
                              <Type className="h-3.5 w-3.5" />
                              <span>⚡ Actualizar solo el texto</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Thumbnail strip of final slides already attached to this post */}
          {carouselUrls.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <span className="text-xs font-bold text-emerald-300 block">
                ✅ Imágenes listas en tu carrusel ({carouselUrls.length})
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {carouselUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    onClick={() => onPreviewSlideSelect?.(idx)}
                    className="rounded-lg border border-slate-700 bg-slate-950 overflow-hidden cursor-pointer group"
                  >
                    <div className="relative aspect-[4/5] bg-slate-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={`Slide ${idx + 1}`} className="h-full w-full object-cover" />
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono font-bold text-cyan-300">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-1 bg-slate-950 border-t border-slate-800">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMovePlannedSlide(idx, -1);
                        }}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCarouselUrls((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="p-0.5 text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === carouselUrls.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMovePlannedSlide(idx, 1);
                        }}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE B: SINGLE IMAGE GUIDED BUILDER                                   */}
      {/* ===================================================================== */}
      {mode === "IMAGE_INFOGRAPHIC" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={preparingSingle || !backendOnline}
              onClick={() => void handlePrepareSingleIdea()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition"
            >
              {preparingSingle ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>1️⃣ Rellenar idea y texto desde mi post</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-amber-300 mb-0.5">
                🎯 Objetivo de la imagen
              </label>
              <input
                type="text"
                value={singleObjective}
                onChange={(e) => setSingleObjective(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-cyan-300 mb-0.5">
                ✍️ Título visible en la imagen
              </label>
              <input
                type="text"
                value={singleHeadline}
                onChange={(e) => setSingleHeadline(e.target.value)}
                placeholder={postTitle.slice(0, 60) || "Titular corto de la imagen"}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-0.5">
              💬 Frase corta de apoyo (opcional)
            </label>
            <input
              type="text"
              value={singleSubtext}
              onChange={(e) => setSingleSubtext(e.target.value)}
              placeholder="Ej. Guía práctica paso a paso sin tecnicismos"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setSinglePromptOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:text-violet-200"
            >
              {singlePromptOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                🎨 {singlePromptOpen ? "Ocultar prompt del fondo IA" : "Ver / Editar prompt del fondo IA"}
              </span>
            </button>
            {singlePromptOpen && (
              <textarea
                rows={2}
                value={singlePrompt}
                onChange={(e) => setSinglePrompt(e.target.value)}
                placeholder="Describe qué escena o fondo quieres que genere la IA..."
                className="mt-1.5 w-full rounded-lg border border-violet-500/30 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-violet-400"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={generatingSingle || !backendOnline}
              onClick={() => void handleCreateSingleImage(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition"
            >
              {generatingSingle ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
              <span>{generatingSingle ? "Creando imagen..." : "2️⃣ Crear Imagen"}</span>
            </button>

            {singleRawBg && stampTextOnImage && (
              <button
                type="button"
                disabled={generatingSingle}
                onClick={() => void handleCreateSingleImage(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition"
              >
                <Type className="h-3.5 w-3.5" />
                <span>⚡ Actualizar solo el texto</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
