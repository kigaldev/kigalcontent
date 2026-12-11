"use client";

import React, { useState } from "react";
import { CalendarPlus, Check, Copy, Download, Instagram, Layers, Sparkles } from "lucide-react";
import type { CarouselPayload, CarouselSlidePayload } from "@/types/engine";

interface Step4InstagramCarouselProps {
  carousel: CarouselPayload;
  generating: boolean;
  syncing: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeCarousel: (next: CarouselPayload) => void;
  onGenerate: () => void;
  onSyncToPlanner: () => void;
  onCopy: (key: string, text: string, label: string) => void;
}

function renderSlidePngDataUrl(slide: CarouselSlidePayload, total: number): string {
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
  ctx.fillText("@kikegallego_ · kigaldev.com", 96, 1230);
  ctx.fillText("Desliza →", 850, 1230);

  return canvas.toDataURL("image/png");
}

export function Step4InstagramCarousel({
  carousel,
  generating,
  syncing,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeCarousel,
  onGenerate,
  onSyncToPlanner,
  onCopy,
}: Step4InstagramCarouselProps) {
  const slides = carousel.slides ?? [];
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const safeIdx = Math.min(activeSlideIdx, Math.max(0, slides.length - 1));
  const current = slides[safeIdx];

  const updateSlide = (patch: Partial<CarouselSlidePayload>) => {
    const nextSlides = slides.map((s, i) => (i === safeIdx ? { ...s, ...patch } : s));
    onChangeCarousel({ ...carousel, slides: nextSlides });
  };

  const handleDownloadSlide = (slide: CarouselSlidePayload) => {
    const url = renderSlidePngDataUrl(slide, slides.length);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `carrusel-slide-${slide.slide_number}.png`;
    a.click();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
              Paso 4 de 7 · Instagram Feed (Guardados y Alcance)
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Instagram className="w-5 h-5 text-pink-400" />
              Carrusel de Ideas Clave del Artículo
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Extrae las ideas principales del artículo en 7 tarjetas listas para descargar como imágenes PNG (1080×1350) y subir al feed de Instagram.
            </p>
          </div>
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
      </div>

      {slides.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Pulsa &ldquo;Crear Carrusel desde el Artículo&rdquo; para generar las tarjetas visuales.
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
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

            {current && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Titular de la tarjeta {current.slide_number}
                  </label>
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

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <label className="block text-xs font-bold text-slate-200">
                Texto del Post en Instagram (Caption)
              </label>
              <textarea
                rows={4}
                value={carousel.caption ?? ""}
                onChange={(e) => onChangeCarousel({ ...carousel, caption: e.target.value })}
                className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-pink-400"
              />
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-pink-400" />
              Vista Previa Tarjeta {current?.slide_number} (4:5 Feed IG)
            </h4>

            {current && (
              <div className="mx-auto max-w-[320px] aspect-[4/5] rounded-2xl border-2 border-cyan-400/60 bg-gradient-to-br from-[#090f1e] to-[#12213d] p-6 flex flex-col justify-between shadow-2xl">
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
                  <span>@kikegallego_</span>
                  <span>Desliza →</span>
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
                    `${carousel.caption ?? ""}\n\n${(carousel.hashtags ?? []).join(" ")}`.trim(),
                    "Caption del Carrusel"
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs transition"
              >
                {copiedKey === "step4-ig-caption" ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                Copiar Caption
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={onSyncToPlanner}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-bold text-xs transition disabled:opacity-50"
              >
                <CalendarPlus className="w-4 h-4" />
                {syncing ? "Guardando..." : "Guardar en Planificador"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
