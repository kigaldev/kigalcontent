"use client";

import React, { useState } from "react";
import { Check, Copy, Download, Instagram, Layers, Plus, Sparkles, Terminal, Trash2 } from "lucide-react";
import type { InspirationReferenceItem } from "@/lib/api";
import {
  detectSpanishSlop,
  hasAbruptCutoff,
  inferSiteLabel,
} from "@/lib/copyQuality";
import type { CarouselPayload, CarouselSlidePayload } from "@/types/engine";
import { StepQualityBar } from "./StepQualityBar";

interface Step4InstagramCarouselProps {
  carousel: CarouselPayload;
  articleUrl?: string;
  inspirations?: InspirationReferenceItem[];
  selectedInspirationIds?: string[];
  onToggleInspiration?: (id: string) => void;
  generating: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeCarousel: (next: CarouselPayload) => void;
  onGenerate: () => void;
  onCopy: (key: string, text: string, label: string) => void;
  onCopyDesignPrompt?: () => void;
}

function renderSlidePngDataUrl(
  slide: CarouselSlidePayload,
  total: number,
  domainLabel: string,
  handleLabel: string
): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const isCover = slide.role === "COVER" || slide.slide_number === 1;
  const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
  if (isCover) {
    grad.addColorStop(0, "#090f1e");
    grad.addColorStop(1, "#12213d");
  } else {
    grad.addColorStop(0, "#0b1120");
    grad.addColorStop(1, "#0f172a");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1350);

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, 984, 1254);

  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 30px Inter, Arial, sans-serif";
  ctx.fillText(`SLIDE ${slide.slide_number} / ${total}`, 96, 132);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 62px Inter, Arial, sans-serif";
  const words = (slide.headline || "").split(" ");
  let line = "";
  let y = 320;
  for (const w of words) {
    const test = `${line}${w} `;
    if (ctx.measureText(test).width > 880 && line) {
      ctx.fillText(line.trim(), 96, y);
      line = `${w} `;
      y += 78;
    } else {
      line = test;
    }
  }
  if (line.trim()) ctx.fillText(line.trim(), 96, y);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "40px Inter, Arial, sans-serif";
  let by = y + 120;
  let bLine = "";
  for (const w of (slide.body || "").split(" ")) {
    const test = `${bLine}${w} `;
    if (ctx.measureText(test).width > 880 && bLine) {
      ctx.fillText(bLine.trim(), 96, by);
      bLine = `${w} `;
      by += 56;
    } else {
      bLine = test;
    }
  }
  if (bLine.trim()) ctx.fillText(bLine.trim(), 96, by);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "28px Inter, Arial, sans-serif";
  ctx.fillText(`${handleLabel} · ${domainLabel}`, 96, 1230);
  ctx.fillText("Desliza →", 850, 1230);

  return canvas.toDataURL("image/png");
}

export function Step4InstagramCarousel({
  carousel,
  articleUrl = "",
  inspirations = [],
  selectedInspirationIds = [],
  onToggleInspiration,
  generating,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeCarousel,
  onGenerate,
  onCopy,
  onCopyDesignPrompt,
}: Step4InstagramCarouselProps) {
  const slides = carousel.slides ?? [];
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const safeIdx = Math.min(activeSlideIdx, Math.max(0, slides.length - 1));
  const current = slides[safeIdx];
  const siteInfo = inferSiteLabel(carousel.article_url || articleUrl);
  const hashtagsLine = (carousel.hashtags ?? []).join(" ");

  const allSlideText = slides.map((s) => `${s.headline}\n${s.body}`).join("\n");
  const slopMatches = detectSpanishSlop(`${allSlideText}\n${carousel.caption ?? ""}`);
  const cutoffDetected =
    slides.some((s) => hasAbruptCutoff(s.headline) || hasAbruptCutoff(s.body)) ||
    hasAbruptCutoff(carousel.caption ?? "");

  const updateSlide = (patch: Partial<CarouselSlidePayload>) => {
    const nextSlides = slides.map((s, i) => (i === safeIdx ? { ...s, ...patch } : s));
    onChangeCarousel({ ...carousel, slides: nextSlides });
  };

  const handleAddSlide = () => {
    if (slides.length >= 10) return;
    const insertAt = Math.max(1, slides.length - 1);
    const newSlide: CarouselSlidePayload = {
      slide_number: insertAt + 1,
      role: "VALUE",
      headline: "Nueva idea clave",
      body: "Explica este punto en 1 o 2 frases concretas y fáciles de recordar.",
    };
    const next = [...slides.slice(0, insertAt), newSlide, ...slides.slice(insertAt)].map(
      (s, i) => ({ ...s, slide_number: i + 1 })
    );
    onChangeCarousel({ ...carousel, slides: next });
    setActiveSlideIdx(insertAt);
  };

  const handleRemoveSlide = (idx: number) => {
    if (slides.length <= 4) return;
    const next = slides
      .filter((_, i) => i !== idx)
      .map((s, i, arr) => ({
        ...s,
        slide_number: i + 1,
        role: i === 0 ? "COVER" : i === arr.length - 1 ? "CTA" : s.role || "VALUE",
      }));
    onChangeCarousel({ ...carousel, slides: next });
    setActiveSlideIdx(Math.max(0, Math.min(idx, next.length - 1)));
  };

  const handleHashtagsChange = (raw: string) => {
    const tags = raw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`))
      .slice(0, 8);
    onChangeCarousel({ ...carousel, hashtags: tags });
  };

  const handleDownloadSlide = (slide: CarouselSlidePayload) => {
    const url = renderSlidePngDataUrl(slide, slides.length, siteInfo.domain, siteInfo.handle);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `carrusel-slide-${slide.slide_number}.png`;
    a.click();
  };

  const fullSlidesText = [
    ...slides.map((s) => `SLIDE ${s.slide_number} (${s.role})\n${s.headline}\n${s.body}`),
    "",
    `CAPTION:\n${carousel.caption ?? ""}`,
    hashtagsLine,
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
              Paso 4 de 8 · Instagram Feed ({siteInfo.domain})
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Instagram className="w-5 h-5 text-pink-400" />
              Carrusel de Ideas Clave del Artículo
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Extrae las ideas principales del artículo en tarjetas limpias listas para descargar como imágenes PNG (1080×1350) y subir al feed.
            </p>
          </div>
          {slides.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onCopy("step4-all-slides", fullSlidesText, "Todas las slides y caption")
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white"
            >
              {copiedKey === "step4-all-slides" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copiar Todas las Slides
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para el carrusel (opcional, ej: 7 slides muy visuales con checklist)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-pink-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-400 hover:to-rose-400 text-white font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Extrayendo ideas..." : "Crear Carrusel desde el Artículo"}
          </button>
        </div>

        {slides.length > 0 && (
          <StepQualityBar
            title="Calidad Carrusel"
            checks={[
              { label: `${slides.length} slides (5–8)`, ok: slides.length >= 5 && slides.length <= 8 },
              {
                label: "Titulares ≤65c",
                ok: slides.every((s) => (s.headline || "").trim().length <= 65),
              },
              {
                label: "Portada + CTA final",
                ok: slides[0]?.role === "COVER" && slides[slides.length - 1]?.role === "CTA",
              },
              { label: "Caption listo", ok: (carousel.caption || "").trim().length >= 30 },
              { label: "Sin cortes", ok: !cutoffDetected },
              { label: "Tono humano", ok: slopMatches.length === 0 },
            ]}
            slopMatches={slopMatches}
            cutoffDetected={cutoffDetected}
          />
        )}
      </div>

      {slides.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Pulsa &ldquo;Crear Carrusel desde el Artículo&rdquo; para generar las tarjetas visuales.
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {slides.map((s, idx) => (
                  <button
                    key={s.slide_number || idx}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                      safeIdx === idx
                        ? "border-pink-400 bg-pink-500/20 text-white"
                        : "border-slate-700 bg-[#050811] text-slate-400 hover:text-white"
                    }`}
                  >
                    Slide {s.slide_number || idx + 1}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {slides.length < 10 && (
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir
                  </button>
                )}
                {slides.length > 4 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSlide(safeIdx)}
                    title="Eliminar esta slide"
                    className="p-1.5 rounded-lg border border-slate-700 bg-[#050811] text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {current && (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-200">
                      Titular de la tarjeta {current.slide_number}
                    </label>
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        (current.headline || "").length <= 65 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {(current.headline || "").length}/65
                    </span>
                  </div>
                  <input
                    type="text"
                    value={current.headline}
                    onChange={(e) => updateSlide({ headline: e.target.value })}
                    className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-pink-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Idea / Texto de la tarjeta
                  </label>
                  <textarea
                    rows={4}
                    value={current.body}
                    onChange={(e) => updateSlide({ body: e.target.value })}
                    className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-pink-400"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Texto del Post en Instagram (Caption)
                </label>
                <textarea
                  rows={4}
                  value={carousel.caption ?? ""}
                  onChange={(e) => onChangeCarousel({ ...carousel, caption: e.target.value })}
                  className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-pink-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Hashtags
                </label>
                <input
                  type="text"
                  value={hashtagsLine}
                  onChange={(e) => handleHashtagsChange(e.target.value)}
                  placeholder="#Pymes #Automatizacion #Productividad"
                  className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs text-pink-200 focus:outline-none focus:border-pink-400"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-pink-400" />
              Vista Previa Feed de Instagram (Slide {current?.slide_number})
            </h4>

            {current && (
              <div className="mx-auto max-w-[340px] rounded-2xl border border-slate-300 bg-white text-slate-900 overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <span className="h-7 w-7 rounded-full bg-gradient-to-br from-pink-500 to-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                      KG
                    </span>
                    <span className="text-xs font-bold text-slate-900">{siteInfo.handle.replace("@", "")}</span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {current.slide_number}/{slides.length}
                  </span>
                </div>

                <div className="aspect-[4/5] bg-gradient-to-br from-[#090f1e] to-[#12213d] p-6 flex flex-col justify-between">
                  <span className="text-[11px] font-mono font-bold text-cyan-300">
                    SLIDE {current.slide_number} / {slides.length} · {current.role}
                  </span>
                  <div className="space-y-3">
                    <h5 className="text-xl font-extrabold text-white leading-tight">
                      {current.headline}
                    </h5>
                    <p className="text-sm text-slate-200 leading-relaxed">{current.body}</p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-white/10 pt-3">
                    <span>{siteInfo.handle}</span>
                    <span>Desliza →</span>
                  </div>
                </div>

                <div className="p-3 space-y-1 text-xs">
                  <p className="text-slate-800 whitespace-pre-wrap line-clamp-3">
                    <span className="font-bold mr-1">{siteInfo.handle.replace("@", "")}</span>
                    {carousel.caption || "Caption del carrusel..."}
                  </p>
                  {hashtagsLine && <p className="text-[11px] font-semibold text-sky-700">{hashtagsLine}</p>}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-2">
              {current && (
                <button
                  type="button"
                  onClick={() => handleDownloadSlide(current)}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-pink-500 hover:bg-pink-400 text-white font-bold text-xs transition"
                >
                  <Download className="w-4 h-4" />
                  Descargar PNG Slide {current.slide_number}
                </button>
              )}
              <button
                type="button"
                onClick={() => slides.forEach((s) => handleDownloadSlide(s))}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-600 bg-slate-800 hover:border-pink-400 text-white font-bold text-xs transition"
              >
                <Download className="w-4 h-4" />
                Descargar todas ({slides.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopy(
                    "step4-ig-caption",
                    `${carousel.caption ?? ""}\n\n${hashtagsLine}`.trim(),
                    "Caption del Carrusel"
                  )
                }
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
              >
                {copiedKey === "step4-ig-caption" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                Copiar Caption + Hashtags Listos para Instagram
              </button>
            </div>

            {onCopyDesignPrompt && (
              <div className="rounded-xl border border-violet-500/40 bg-[#050811] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-violet-200 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-violet-400" />
                    Diseño Editorial 1080×1350 (Claude Code / Codex)
                  </span>
                  <span className="text-[10px] font-bold text-violet-300">
                    3 Agentes
                  </span>
                </div>

                {inspirations.length > 0 && onToggleInspiration && (
                  <div className="flex flex-wrap gap-1.5">
                    {inspirations.slice(0, 6).map((item) => {
                      const active = selectedInspirationIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onToggleInspiration(item.id)}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                            active
                              ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                              : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                          }`}
                        >
                          {active ? "✓ " : ""}{item.title}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={onCopyDesignPrompt}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-xs transition"
                >
                  {copiedKey === "step4-design-prompt" ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar Prompt de Diseño 1080×1350
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
