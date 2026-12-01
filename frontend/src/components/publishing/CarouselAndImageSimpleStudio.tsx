"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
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

export type VisualAiEngine = "svg_local" | "z_image" | "nano_banana" | "gpt_images";
export type BrandThemeId = "criterio" | "implementacion" | "papel";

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
  excludedUrls: Record<string, boolean>;
  setExcludedUrls: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  mediaUrl: string;
  setMediaUrl: React.Dispatch<React.SetStateAction<string>>;
  singleImageSelected: boolean;
  setSingleImageSelected: React.Dispatch<React.SetStateAction<boolean>>;
  onPreviewSlideSelect?: (idx: number) => void;
  showToast: (type: "success" | "error" | "info", msg: string) => void;
}

interface BrandThemePalette {
  id: BrandThemeId;
  label: string;
  subtitle: string;
  bg: string;
  surface: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  resultAccent: string;
  logoPath: string;
  isDark: boolean;
}

const BRAND_THEMES: Record<BrandThemeId, BrandThemePalette> = {
  criterio: {
    id: "criterio",
    label: "🎯 Criterio · El Mapa (Oscuro)",
    subtitle: "kikegallego.com · Fondo sólido #0B0D10 + señal #28D9FF",
    bg: "#0B0D10",
    surface: "#14181F",
    border: "rgba(237, 239, 241, 0.14)",
    text: "#EDEFF1",
    textMuted: "#B7BDC5",
    accent: "#28D9FF",
    resultAccent: "#4EF4A3",
    logoPath: "/brand/kigaldev-monogram-console.svg",
    isDark: true,
  },
  implementacion: {
    id: "implementacion",
    label: "⚡ Implementación · Kigaldev (Claro)",
    subtitle: "kigaldev.com · Papel limpio #F5F6FA + índigo #4F46E5",
    bg: "#F5F6FA",
    surface: "#EEF0FF",
    border: "rgba(20, 22, 39, 0.12)",
    text: "#141627",
    textMuted: "#475569",
    accent: "#4F46E5",
    resultAccent: "#059669",
    logoPath: "/brand/kigaldev-monogram.svg",
    isDark: false,
  },
  papel: {
    id: "papel",
    label: "📄 Documento Editorial (Papel)",
    subtitle: "Estilo checklist/guía · Papel cálido #F4F4F1 + tinta #0B0D10",
    bg: "#F4F4F1",
    surface: "#E8E8E2",
    border: "rgba(11, 13, 16, 0.14)",
    text: "#0B0D10",
    textMuted: "#4B5563",
    accent: "#0E7490",
    resultAccent: "#059669",
    logoPath: "/brand/kigaldev-monogram.svg",
    isDark: false,
  },
};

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

const ENGINE_OPTIONS: Array<{ id: VisualAiEngine; label: string }> = [
  {
    id: "svg_local",
    label: "✨ Marca Limpia @kikegallego_ (Instantáneo · Recomendado)",
  },
  {
    id: "z_image",
    label: "⚡ Marca + Ilustración MiniPC Gratis (Z-Image)",
  },
  {
    id: "nano_banana",
    label: "🍌 Marca + Ilustración Google Gemini",
  },
  {
    id: "gpt_images",
    label: "🎨 Marca + Ilustración OpenAI GPT",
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
    img.onerror = () => reject(new Error("No se pudo cargar la imagen."));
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
    ctx.fillStyle = "#0B0D10";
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
 * Renders an authentic 1080x1350 (4:5) editorial slide following @kikegallego_ / Kigaldev brand kit:
 * - Solid clean editorial canvas (#0B0D10, #F5F6FA, or #F4F4F1) — ZERO generic AI color gradients!
 * - Official KG monogram SVG in top-left corner (exact 100:80 ratio, never stretched or rotated).
 * - Optional AI illustration framed cleanly in an editorial inset card (not muddied behind dark fog).
 * - Crisp Space Grotesk / IBM Plex typography with generous breathing room.
 */
async function composeBrandedSlideJpegBase64(opts: {
  theme: BrandThemePalette;
  showLogo: boolean;
  aiVisualUrl?: string | null;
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
  const padX = 92;
  const contentW = W - padX * 2;
  const { theme } = opts;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no soporta lienzo de imagen.");

  // 1. Solid authentic brand background (NO generic AI gradients)
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural framing border
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, W - 84, H - 84);

  // If user disabled text stamping AND provided an AI image, render full-bleed clean visual + small KG logo
  if (!opts.stampText && opts.aiVisualUrl) {
    try {
      const img = await loadImageElement(opts.aiVisualUrl);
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
      // keep solid brand bg
    }
    if (opts.showLogo) {
      try {
        const logoImg = await loadImageElement(theme.logoPath);
        ctx.drawImage(logoImg, 68, 68, 70, 56);
      } catch {
        // ignore logo failure
      }
    }
    return canvas.toDataURL("image/jpeg", 0.93);
  }

  // 2. Top Brand Header: Official KG Monogram (top-left) + Handle + Slide Counter (top-right)
  let headerLeftX = padX;
  if (opts.showLogo) {
    try {
      const logoImg = await loadImageElement(theme.logoPath);
      // Exact 100:80 ratio -> 60x48 px (crisp, never stretched or rotated)
      ctx.drawImage(logoImg, padX, 82, 60, 48);
      headerLeftX = padX + 78;
    } catch {
      // Fallback crisp KG monogram text if SVG fails
      ctx.font = "700 32px 'Space Grotesk', system-ui, sans-serif";
      ctx.fillStyle = theme.text;
      ctx.textBaseline = "middle";
      ctx.fillText("KG", padX, 106);
      headerLeftX = padX + 64;
    }
  }

  ctx.font = "500 24px 'IBM Plex Mono', ui-monospace, Consolas, monospace";
  ctx.fillStyle = theme.textMuted;
  ctx.textBaseline = "middle";
  ctx.fillText(opts.authorHandle || "@kikegallego_", headerLeftX, 106);

  if (opts.totalSlides > 1) {
    const counter = `${String(opts.slideNumber).padStart(2, "0")} / ${String(
      opts.totalSlides
    ).padStart(2, "0")}`;
    ctx.font = "600 24px 'IBM Plex Mono', ui-monospace, Consolas, monospace";
    const cW = ctx.measureText(counter).width;
    ctx.fillStyle = theme.accent;
    ctx.fillText(counter, W - padX - cW, 106);
  }

  // Thin editorial divider line under header
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 162);
  ctx.lineTo(W - padX, 162);
  ctx.stroke();

  // 3. Optional AI Illustration in a clean editorial framed window (upper middle)
  let textStartY = 260;
  if (opts.aiVisualUrl) {
    try {
      const img = await loadImageElement(opts.aiVisualUrl);
      const frameX = padX;
      const frameY = 204;
      const frameW = contentW;
      const frameH = 440;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(frameX, frameY, frameW, frameH, 20);
      ctx.clip();

      const imgRatio = (img.width || frameW) / (img.height || frameH);
      const frameRatio = frameW / frameH;
      let dW = frameW;
      let dH = frameH;
      let dX = frameX;
      let dY = frameY;
      if (imgRatio > frameRatio) {
        dH = frameH;
        dW = frameH * imgRatio;
        dX = frameX - (dW - frameW) / 2;
      } else {
        dW = frameW;
        dH = frameW / imgRatio;
        dY = frameY - (dH - frameH) / 2;
      }
      ctx.drawImage(img, dX, dY, dW, dH);
      ctx.restore();

      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(frameX, frameY, frameW, frameH, 20);
      ctx.stroke();

      textStartY = frameY + frameH + 64;
    } catch {
      // Keep pure editorial layout if AI image fails
    }
  } else {
    // Pure brand editorial layout: large mono step number or clean role tag with generous air
    if (opts.role === "VALUE" && opts.slideNumber > 1) {
      const numLabel = String(opts.slideNumber - 1).padStart(2, "0");
      ctx.font = "700 120px 'IBM Plex Mono', ui-monospace, Consolas, monospace";
      ctx.fillStyle = theme.accent;
      ctx.textBaseline = "top";
      ctx.fillText(numLabel, padX, 240);
      textStartY = 415;
    } else if (opts.role === "HOOK_COVER") {
      // Clean signal tag pill
      const tag = "GUÍA PRÁCTICA";
      ctx.font = "600 22px 'IBM Plex Mono', ui-monospace, Consolas, monospace";
      const tw = ctx.measureText(tag).width + 36;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(padX, 260, tw, 46, 8);
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = theme.accent;
      ctx.textBaseline = "middle";
      ctx.fillText(tag, padX + 18, 283);
      textStartY = 360;
    } else if (opts.role === "CTA") {
      const tag = "SIGUIENTE PASO";
      ctx.font = "600 22px 'IBM Plex Mono', ui-monospace, Consolas, monospace";
      const tw = ctx.measureText(tag).width + 36;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(padX, 280, tw, 46, 8);
      ctx.fill();
      ctx.fillStyle = theme.accent;
      ctx.textBaseline = "middle";
      ctx.fillText(tag, padX + 18, 303);
      textStartY = 385;
    } else {
      textStartY = 310;
    }
  }

  // 4. Signal Accent Bar (single crisp brand accent — per marca.md)
  ctx.fillStyle = opts.role === "PROOF" ? theme.resultAccent : theme.accent;
  ctx.fillRect(padX, textStartY, 72, 6);

  // 5. Crisp Headline (Space Grotesk bold)
  const hlSize = opts.aiVisualUrl ? 56 : opts.role === "HOOK_COVER" ? 74 : 64;
  const hlLineH = Math.round(hlSize * 1.18);
  ctx.font = `700 ${hlSize}px 'Space Grotesk', system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = theme.text;
  ctx.textBaseline = "top";
  const hlLines = wrapCanvasText(ctx, opts.headline.trim(), contentW, 4);
  let cursorY = textStartY + 32;
  for (const line of hlLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += hlLineH;
  }

  // 6. Supporting Text (IBM Plex Sans — generous air)
  const cleanSub = opts.subtext.trim();
  if (cleanSub) {
    cursorY += 30;
    const subSize = opts.aiVisualUrl ? 32 : 36;
    const subLineH = Math.round(subSize * 1.42);
    ctx.font = `400 ${subSize}px 'IBM Plex Sans', system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = theme.textMuted;
    const subLines = wrapCanvasText(ctx, cleanSub, contentW, 5);
    for (const line of subLines) {
      if (cursorY + subLineH > H - 175) break;
      ctx.fillText(line, padX, cursorY);
      cursorY += subLineH;
    }
  }

  // 7. Clean Editorial Footer
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, H - 146);
  ctx.lineTo(W - padX, H - 146);
  ctx.stroke();

  const domainText =
    theme.id === "implementacion" ? "kigaldev.com" : "kikegallego.com";
  ctx.font = "500 24px 'IBM Plex Mono', ui-monospace, Consolas, monospace";
  ctx.fillStyle = theme.textMuted;
  ctx.textBaseline = "middle";
  ctx.fillText(`${opts.authorName} · ${domainText}`, padX, H - 94);

  if (opts.totalSlides > 1 && opts.slideNumber < opts.totalSlides) {
    const swipe = "Desliza →";
    ctx.font = "700 25px 'Space Grotesk', system-ui, sans-serif";
    const swW = ctx.measureText(swipe).width;
    ctx.fillStyle = theme.accent;
    ctx.fillText(swipe, W - padX - swW, H - 94);
  } else if (opts.role === "CTA") {
    const ctaPill = "Guarda este post";
    ctx.font = "700 23px 'Space Grotesk', system-ui, sans-serif";
    const pW = ctx.measureText(ctaPill).width + 36;
    const pX = W - padX - pW;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(pX, H - 116, pW, 44, 10);
    ctx.fill();
    ctx.fillStyle = theme.isDark ? "#0B0D10" : "#FFFFFF";
    ctx.fillText(ctaPill, pX + 18, H - 94);
  }

  return canvas.toDataURL("image/jpeg", 0.93);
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
  excludedUrls,
  setExcludedUrls,
  mediaUrl,
  setMediaUrl,
  singleImageSelected,
  setSingleImageSelected,
  onPreviewSlideSelect,
  showToast,
}: CarouselAndImageSimpleStudioProps) {
  const [brandThemeId, setBrandThemeId] = useState<BrandThemeId>("criterio");
  const [showLogo, setShowLogo] = useState(true);
  const [engine, setEngine] = useState<VisualAiEngine>("svg_local");
  const [stampTextOnImage, setStampTextOnImage] = useState(true);

  const activeTheme = BRAND_THEMES[brandThemeId];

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

  const selectedCarouselCount = carouselUrls.filter((u) => !excludedUrls[u]).length;

  const toggleCarouselUrlSelected = (url: string) => {
    setExcludedUrls((prev) => ({ ...prev, [url]: !prev[url] }));
  };

  const detectSlideCount = (): number => {
    const m = `${postTitle} ${postBody}`.match(/(\d{1,2})\s*(?:slides|diapositivas|preguntas|cosas|pasos)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= 3 && n <= 10) return n + (postTitle.toLowerCase().includes("slides") ? 0 : 2);
    }
    return 6;
  };

  // --- STEP 1: Propose Carousel Plan ---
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

      // Instant 1-click magic: immediately render crisp 1080x1350 branded slides so they are
      // ready and selected for Instagram right away (user can still edit any text/prompt or
      // regenerate with Z-Image/Gemini afterwards!).
      const renderedUrls: string[] = [];
      const updatedPlan: EditableSlidePlan[] = [];
      for (let i = 0; i < built.length; i++) {
        const s = built[i];
        try {
          const composedDataUrl = await composeBrandedSlideJpegBase64({
            theme: activeTheme,
            showLogo,
            aiVisualUrl: null,
            stampText: stampTextOnImage,
            headline: s.headline,
            subtext: s.subtext,
            role: s.role,
            slideNumber: i + 1,
            totalSlides: built.length,
            authorName,
            authorHandle,
          });
          const uploaded = await apiClient.uploadPublishingMedia({
            filename: `carrusel-slide-${i + 1}-${Date.now()}.jpg`,
            content_type: "image/jpeg",
            data_base64: composedDataUrl,
          });
          renderedUrls.push(uploaded.url);
          updatedPlan.push({ ...s, finalImageUrl: uploaded.url });
        } catch {
          updatedPlan.push(s);
        }
      }

      if (renderedUrls.length > 0) {
        setSlidesPlan(updatedPlan);
        setCarouselUrls(renderedUrls);
        setExcludedUrls({});
        onPreviewSlideSelect?.(0);
        showToast(
          "success",
          `✅ ${renderedUrls.length} diapositivas creadas con tu marca KG y marcadas para publicar. Edita cualquier texto o añade ilustraciones IA si quieres.`
        );
      } else {
        showToast(
          "info",
          `✅ ${built.length} diapositivas propuestas. Pulsa «2️⃣ Crear las ${built.length} diapositivas» para generar sus imágenes.`
        );
      }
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
    if (target < 0 || target >= Math.max(slidesPlan.length, carouselUrls.length)) return;
    if (idx < slidesPlan.length && target < slidesPlan.length) {
      setSlidesPlan((prev) => {
        const copy = [...prev];
        [copy[idx], copy[target]] = [copy[target], copy[idx]];
        return copy.map((s, i) => ({ ...s, slide_number: i + 1 }));
      });
    }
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
        provider: engine === "svg_local" ? "z_image" : engine,
        mode: "single",
        user_idea: `${slide.headline} — ${slide.subtext}`,
      });
      updateSlideField(idx, "prompt", res.prompt);
      setOpenPromptSlides((prev) => ({ ...prev, [idx]: true }));
      showToast("success", `🪄 Prompt de la ilustración #${idx + 1} mejorado.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error mejorando el prompt");
    } finally {
      setGeneratingSlideIdx(null);
    }
  };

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
        height: 768,
      });
      rawBg = gen.image_url;
    }

    const composedDataUrl = await composeBrandedSlideJpegBase64({
      theme: activeTheme,
      showLogo,
      aiVisualUrl: engine === "svg_local" ? null : rawBg,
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
    // Ensure newly created slide is explicitly selected for publishing
    setExcludedUrls((prev) => {
      const copy = { ...prev };
      delete copy[finalUrl];
      return copy;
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
          ? `⚡ Texto y marca actualizados al instante en la diapositiva #${idx + 1}.`
          : `✨ Diapositiva #${idx + 1} creada y marcada para publicar.`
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
    let lastErr = "";
    try {
      for (let i = 0; i < slidesPlan.length; i++) {
        setGeneratingAll({ current: i + 1, total: slidesPlan.length });
        setGeneratingSlideIdx(i);
        try {
          await generateSingleCarouselSlide(i, false);
          okCount++;
        } catch (err) {
          lastErr = err instanceof Error ? err.message : "Error desconocido";
        }
      }
      if (okCount > 0) {
        showToast(
          "success",
          `🚀 ¡Listo! ${okCount} diapositivas con tu marca y logo KG seleccionadas para publicar.`
        );
      } else {
        showToast(
          "error",
          `No se pudieron generar las diapositivas${lastErr ? `: ${lastErr}` : "."}`
        );
      }
    } finally {
      setGeneratingSlideIdx(null);
      setGeneratingAll(null);
    }
  };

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
        showToast("success", `✅ ${urls.length} foto(s) subida(s) y seleccionadas para publicar.`);
      } else if (urls[0]) {
        setMediaUrl(urls[0]);
        setSingleImageSelected(true);
        showToast("success", "✅ Imagen subida y marcada para publicar.");
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error al subir imagen");
    } finally {
      setUploadingFiles(false);
    }
  };

  const handlePrepareSingleIdea = async () => {
    if (!backendOnline) return;
    setPreparingSingle(true);
    try {
      const res = await apiClient.prepareVisualPrompt({
        title: singleHeadline.trim() || postTitle.trim() || "Publicación",
        body: singleSubtext.trim() || postBody.trim() || postTitle.trim(),
        channel,
        visual_type: "IMAGE",
        provider: engine === "svg_local" ? "z_image" : engine,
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
      showToast("success", "✅ Texto y propuesta visual listos. Edita lo que quieras y pulsa Crear.");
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
          height: 768,
        });
        bg = gen.image_url;
        setSingleRawBg(bg);
      }

      const composed = await composeBrandedSlideJpegBase64({
        theme: activeTheme,
        showLogo,
        aiVisualUrl: engine === "svg_local" ? null : bg,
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
      setSingleImageSelected(true);
      showToast(
        "success",
        reuseBg
          ? "⚡ Texto y marca actualizados sobre la imagen."
          : "✨ Imagen creada con tu marca KG y seleccionada para publicar."
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error creando la imagen");
    } finally {
      setGeneratingSingle(false);
    }
  };

  return (
    <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/85 p-4 space-y-4">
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

      {/* Brand Identity Kit Selector (per marca.md) */}
      <div className="space-y-2.5 pb-3 border-b border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/kigaldev-monogram-console.svg"
              alt="Logo KG"
              className="h-5 w-auto opacity-90"
            />
            <span className="text-xs font-bold text-white">
              Estilo de Marca Oficial (@kikegallego_ / Kigaldev)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1">
              <input
                type="checkbox"
                checked={showLogo}
                onChange={(e) => setShowLogo(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Incluir logo KG</span>
            </label>

            <button
              type="button"
              disabled={uploadingFiles}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400 text-xs font-semibold text-slate-200 transition"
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

        {/* 3 Official Brand Theme Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(Object.values(BRAND_THEMES) as BrandThemePalette[]).map((t) => {
            const active = brandThemeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setBrandThemeId(t.id)}
                className={`text-left rounded-xl border p-2.5 transition flex items-start gap-2.5 ${
                  active
                    ? "border-cyan-400 bg-cyan-500/10 ring-1 ring-cyan-400/40"
                    : "border-slate-800 bg-slate-900/60 hover:border-slate-600"
                }`}
              >
                <span
                  className="h-7 w-7 rounded-md shrink-0 border border-white/20 flex items-center justify-center mt-0.5"
                  style={{ backgroundColor: t.bg }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: t.accent }}
                  />
                </span>
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-white block truncate">
                    {t.label}
                  </span>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {t.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Visual Engine Selector + Stamp Text Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <select
            value={engine}
            onChange={(e) => setEngine(e.target.value as VisualAiEngine)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-medium text-white focus:outline-none focus:border-cyan-400"
          >
            {ENGINE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <label className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/15 px-3 py-1.5 cursor-pointer">
            <span className="text-[11px] font-semibold text-emerald-100 flex items-center gap-1.5">
              <Type className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Escribir título y texto en la imagen</span>
            </span>
            <input
              type="checkbox"
              checked={stampTextOnImage}
              onChange={(e) => setStampTextOnImage(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
          </label>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODE A: CAROUSEL GUIDED BUILDER                                       */}
      {/* ===================================================================== */}
      {mode === "CAROUSEL" && (
        <div className="space-y-4">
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
                  ? "Preparando textos..."
                  : slidesPlan.length > 0
                  ? "1️⃣ Volver a proponer diapositivas"
                  : "1️⃣ Proponer diapositivas desde mi texto"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleAddEmptySlide}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:border-slate-500 text-xs font-semibold text-slate-200 transition"
            >
              <Plus className="h-3.5 w-3.5 text-cyan-400" />
              <span>Añadir slide</span>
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
                    ? `Creando ${generatingAll.current} de ${generatingAll.total}...`
                    : `2️⃣ Crear las ${slidesPlan.length} diapositivas con mi marca`}
                </span>
              </button>
            )}
          </div>

          {slidesPlan.length === 0 && carouselUrls.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-5 text-center space-y-1.5">
              <p className="text-xs font-semibold text-slate-200">
                Todavía no hay diapositivas en este carrusel
              </p>
              <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                Elige arriba tu estilo oficial (<strong>Criterio oscuro</strong> o <strong>Implementación papel claro</strong>) y pulsa <strong>«1️⃣ Proponer diapositivas desde mi texto»</strong>.
              </p>
            </div>
          )}

          {/* Slide-by-Slide Editable Cards */}
          {slidesPlan.length > 0 && (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {slidesPlan.map((slide, idx) => {
                const isBusy = generatingSlideIdx === idx;
                const promptVisible = Boolean(openPromptSlides[idx]);
                const existingImg = slide.finalImageUrl || carouselUrls[idx];
                const isIncluded = existingImg ? !excludedUrls[existingImg] : false;

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-3"
                  >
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
                        {existingImg ? (
                          <button
                            type="button"
                            onClick={() => toggleCarouselUrlSelected(existingImg)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                              isIncluded
                                ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
                                : "bg-slate-800 text-slate-400 border-slate-700"
                            }`}
                          >
                            {isIncluded ? <Check className="h-3 w-3" /> : null}
                            <span>{isIncluded ? "Seleccionada para publicar" : "No incluir"}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || Boolean(generatingAll)}
                            onClick={() => void handleGenerateOneSlideClick(idx, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 transition"
                            title="Pulsa para crear la imagen real de esta diapositiva y seleccionarla para publicar"
                          >
                            <span>⏳ Boceto — Pulsa para crear y seleccionar</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMovePlannedSlide(idx, -1)}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === slidesPlan.length - 1}
                          onClick={() => handleMovePlannedSlide(idx, 1)}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePlannedSlide(idx)}
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-3.5 items-start">
                      {/* Live Branded 4:5 Card Preview */}
                      <div
                        onClick={() => onPreviewSlideSelect?.(idx)}
                        style={{
                          backgroundColor: activeTheme.bg,
                          borderColor: activeTheme.border,
                        }}
                        className="aspect-[4/5] w-full max-w-[148px] mx-auto rounded-lg border overflow-hidden relative flex flex-col justify-between p-2.5 cursor-pointer select-none shadow-sm"
                      >
                        {existingImg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={existingImg}
                            alt={`Diapositiva ${idx + 1}`}
                            className={`absolute inset-0 h-full w-full object-cover ${
                              !isIncluded ? "opacity-35 grayscale" : ""
                            }`}
                          />
                        ) : (
                          <>
                            <div className="flex items-center justify-between text-[8px] font-mono">
                              <div className="flex items-center gap-1 min-w-0">
                                {showLogo && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={activeTheme.logoPath}
                                    alt="KG"
                                    className="h-2.5 w-auto shrink-0"
                                  />
                                )}
                                <span
                                  className="truncate"
                                  style={{ color: activeTheme.textMuted }}
                                >
                                  {authorHandle}
                                </span>
                              </div>
                              <span style={{ color: activeTheme.accent }}>
                                {String(idx + 1).padStart(2, "0")}/{String(slidesPlan.length).padStart(2, "0")}
                              </span>
                            </div>
                            <div className="space-y-1 mt-auto">
                              <div
                                className="h-0.5 w-5"
                                style={{ backgroundColor: activeTheme.accent }}
                              />
                              <p
                                className="text-[10px] font-bold leading-tight line-clamp-3"
                                style={{ color: activeTheme.text }}
                              >
                                {slide.headline || "Sin título"}
                              </p>
                              {slide.subtext && (
                                <p
                                  className="text-[8px] leading-snug line-clamp-3"
                                  style={{ color: activeTheme.textMuted }}
                                >
                                  {slide.subtext}
                                </p>
                              )}
                            </div>
                            <div
                              className="pt-1 mt-1 border-t flex justify-between text-[7px] font-semibold"
                              style={{ borderColor: activeTheme.border }}
                            >
                              <span style={{ color: activeTheme.textMuted }}>Boceto</span>
                              <span style={{ color: activeTheme.accent }}>
                                {idx < slidesPlan.length - 1 ? "Desliza →" : "CTA"}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Clear Editable Fields */}
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-amber-300 mb-0.5">
                            🎯 Objetivo de esta diapositiva
                          </label>
                          <input
                            type="text"
                            value={slide.objective}
                            onChange={(e) => updateSlideField(idx, "objective", e.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-cyan-300 mb-0.5">
                            ✍️ Título grande que se verá en la imagen
                          </label>
                          <input
                            type="text"
                            value={slide.headline}
                            onChange={(e) => updateSlideField(idx, "headline", e.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-0.5">
                            💬 Frase corta de explicación debajo del título
                          </label>
                          <textarea
                            rows={2}
                            value={slide.subtext}
                            onChange={(e) => updateSlideField(idx, "subtext", e.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400 resize-y"
                          />
                        </div>

                        {engine !== "svg_local" && (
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
                                🎨{" "}
                                {promptVisible
                                  ? "Ocultar prompt de la ilustración IA"
                                  : "Ver / Editar prompt de la ilustración IA"}
                              </span>
                            </button>

                            {promptVisible && (
                              <div className="mt-1.5 rounded-lg border border-violet-500/30 bg-violet-950/15 p-2.5 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] text-violet-200">
                                    Prompt de la ilustración enmarcada:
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
                                  className="w-full rounded-lg border border-violet-500/30 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-violet-400 resize-y"
                                />
                              </div>
                            )}
                          </div>
                        )}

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
                                ? `🔄 Volver a crear #${idx + 1}`
                                : `✨ Crear diapositiva #${idx + 1}`}
                            </span>
                          </button>

                          {existingImg && (
                            <button
                              type="button"
                              disabled={isBusy || Boolean(generatingAll)}
                              onClick={() => void handleGenerateOneSlideClick(idx, true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition"
                            >
                              <Type className="h-3.5 w-3.5" />
                              <span>⚡ Actualizar texto / marca</span>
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

          {/* Explicit Selection Strip of Carousel Images to Publish */}
          {carouselUrls.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  📸 Selecciona qué imágenes se publicarán ({selectedCarouselCount} de{" "}
                  {carouselUrls.length} marcadas)
                </span>
                <span className="text-[11px] text-slate-400">
                  Haz clic en el botón verde/gris de cada imagen para incluirla o excluirla.
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {carouselUrls.map((url, idx) => {
                  const isSelected = !excludedUrls[url];
                  return (
                    <div
                      key={`${url}-${idx}`}
                      className={`rounded-lg border overflow-hidden transition ${
                        isSelected
                          ? "border-emerald-400/70 bg-slate-950 ring-1 ring-emerald-400/30"
                          : "border-slate-800 bg-slate-950/50 opacity-55"
                      }`}
                    >
                      <div
                        onClick={() => onPreviewSlideSelect?.(idx)}
                        className="relative aspect-[4/5] bg-slate-900 cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Slide ${idx + 1}`}
                          className={`h-full w-full object-cover ${
                            !isSelected ? "grayscale" : ""
                          }`}
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono font-bold text-cyan-300">
                          #{idx + 1}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCarouselUrlSelected(url)}
                        className={`w-full py-1 px-1.5 text-[10px] font-bold flex items-center justify-center gap-1 border-t transition ${
                          isSelected
                            ? "bg-emerald-500/20 text-emerald-200 border-emerald-500/30 hover:bg-emerald-500/30"
                            : "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
                        }`}
                      >
                        {isSelected ? <Check className="h-3 w-3" /> : null}
                        <span>{isSelected ? "Publicar" : "No incluir"}</span>
                      </button>
                      <div className="flex items-center justify-between p-1 bg-slate-950 border-t border-slate-800">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMovePlannedSlide(idx, -1)}
                          className="p-0.5 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCarouselUrls((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-0.5 text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === carouselUrls.length - 1}
                          onClick={() => handleMovePlannedSlide(idx, 1)}
                          className="p-0.5 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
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
          <div className="flex flex-wrap items-center justify-between gap-2">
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

            {mediaUrl.trim() && (
              <button
                type="button"
                onClick={() => setSingleImageSelected((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  singleImageSelected
                    ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
              >
                {singleImageSelected ? <Check className="h-3.5 w-3.5" /> : null}
                <span>
                  {singleImageSelected
                    ? "Imagen seleccionada para publicar"
                    : "Imagen NO seleccionada"}
                </span>
              </button>
            )}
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

          {engine !== "svg_local" && (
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
                  🎨{" "}
                  {singlePromptOpen
                    ? "Ocultar prompt de la ilustración IA"
                    : "Ver / Editar prompt de la ilustración IA"}
                </span>
              </button>
              {singlePromptOpen && (
                <textarea
                  rows={2}
                  value={singlePrompt}
                  onChange={(e) => setSinglePrompt(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-violet-500/30 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-violet-400"
                />
              )}
            </div>
          )}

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
              <span>{generatingSingle ? "Creando imagen..." : "2️⃣ Crear Imagen con mi Marca"}</span>
            </button>

            {mediaUrl.trim() && (
              <button
                type="button"
                disabled={generatingSingle}
                onClick={() => void handleCreateSingleImage(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition"
              >
                <Type className="h-3.5 w-3.5" />
                <span>⚡ Actualizar texto / marca</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
