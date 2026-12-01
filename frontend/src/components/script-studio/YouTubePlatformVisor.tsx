"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Hash,
  ListOrdered,
  PlaySquare,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Tv,
  Video,
} from "lucide-react";
import { ThumbnailCoverStudio } from "@/components/ThumbnailCoverStudio";
import type { ABPackagingVariant, HookCandidate, TwoColumnScriptBlock } from "@/types/engine";

interface YouTubePlatformVisorProps {
  assetCode: string;
  projectTitle: string;
  abVariants: ABPackagingVariant[];
  blocks: TwoColumnScriptBlock[];
  activeHook: HookCandidate | null;
  videoTitle: string;
  videoDescription: string;
  seoKeywords: string[];
  leadMagnetKeyword: string;
  deliveryUrl: string;
  saving?: boolean;
  optimizing?: boolean;
  onUpdateTitle: (title: string) => void;
  onUpdateDescription: (desc: string) => void;
  onOpenTeleprompter: () => void;
  onCopy: (key: string, text: string, label: string) => Promise<void>;
  copiedKey: string | null;
  onSyncFromMaster: () => void;
  onOptimizeWithAI: () => void;
  onSave: () => void;
}

export function YouTubePlatformVisor({
  assetCode,
  projectTitle,
  abVariants,
  blocks,
  activeHook,
  videoTitle,
  videoDescription,
  seoKeywords,
  leadMagnetKeyword,
  deliveryUrl,
  saving = false,
  optimizing = false,
  onUpdateTitle,
  onUpdateDescription,
  onOpenTeleprompter,
  onCopy,
  copiedKey,
  onSyncFromMaster,
  onOptimizeWithAI,
  onSave,
}: YouTubePlatformVisorProps) {
  const [subFormat, setSubFormat] = useState<"shorts" | "long">("shorts");

  const generatedChapters = useMemo(() => {
    let elapsedSeconds = 0;
    const chapters: Array<{ time: string; label: string }> = [];
    chapters.push({
      time: "00:00",
      label: activeHook?.category ? `Gancho (${activeHook.category})` : "Introducción",
    });
    elapsedSeconds += 6;

    blocks.forEach((blk, idx) => {
      const mins = Math.floor(elapsedSeconds / 60);
      const secs = Math.floor(elapsedSeconds % 60);
      const timeStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      chapters.push({
        time: timeStr,
        label: blk.section_label || `Punto Clave ${idx + 1}`,
      });
      elapsedSeconds += Math.max(
        10,
        Math.round((blk.audio_voiceover.split(/\s+/).length / 140) * 60)
      );
    });

    return chapters;
  }, [blocks, activeHook]);

  const handleInsertChapters = () => {
    const chapterText = generatedChapters.map((c) => `${c.time} ${c.label}`).join("\n");
    onUpdateDescription(`${videoDescription.trim()}\n\n⏱️ Capítulos:\n${chapterText}`);
  };

  const handleInsertLeadMagnetCta = () => {
    const ctaText = `🎁 Recurso del vídeo: ${deliveryUrl}\n(Comenta "${leadMagnetKeyword}" y te lo envío por privado)`;
    onUpdateDescription(`${videoDescription.trim()}\n\n${ctaText}`);
  };

  const formattedTagsString = useMemo(
    () => seoKeywords.map((k) => k.replace(/#/g, "")).join(", "),
    [seoKeywords]
  );

  return (
    <div className="space-y-5">
      {/* Unified Action Header */}
      <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-300">
              <PlaySquare className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-white tracking-tight">
              YouTube (Shorts &amp; Long-Form)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-200 font-mono text-[11px] font-semibold">
              Título &lt;60c · Capítulos · Portada A/B
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Optimiza título SEO, descripción y portada con IA, y guarda para el Planificador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-[#050811] p-0.5">
            <button
              type="button"
              onClick={() => setSubFormat("shorts")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition ${
                subFormat === "shorts"
                  ? "bg-rose-500 text-slate-950 font-bold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              Shorts 9:16
            </button>
            <button
              type="button"
              onClick={() => setSubFormat("long")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition ${
                subFormat === "long"
                  ? "bg-rose-500 text-slate-950 font-bold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <PlaySquare className="w-3.5 h-3.5" />
              Largo 16:9
            </button>
          </div>

          <button
            type="button"
            onClick={onOptimizeWithAI}
            disabled={optimizing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-400 hover:to-fuchsia-400 disabled:opacity-60 text-white text-xs font-bold transition shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {optimizing ? "Optimizando..." : "Optimizar SEO con IA"}
          </button>

          <button
            type="button"
            onClick={onSyncFromMaster}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:border-cyan-400 text-xs font-semibold text-slate-100 transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-300" />
            Sincronizar
          </button>

          <button
            type="button"
            onClick={onOpenTeleprompter}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-400/40 bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 text-xs font-semibold transition"
          >
            <Tv className="w-3.5 h-3.5" />
            Teleprompter
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Guardando..." : "Guardar YouTube"}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Adapted Script (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden flex flex-col">
          <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white">
                Guión {subFormat === "shorts" ? "Shorts (9:16)" : "Largo (16:9)"}
              </h4>
              <p className="text-[11px] text-slate-300">
                Sincronizado con tu Guión Maestro
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const fullText = blocks
                  .map(
                    (b) =>
                      `[${b.section_label}]\n${b.audio_voiceover}${
                        b.on_screen_text ? `\n(En pantalla: ${b.on_screen_text})` : ""
                      }`
                  )
                  .join("\n\n");
                void onCopy("yt-script", fullText, "Guión de YouTube");
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-600 bg-slate-800 hover:border-rose-400 text-xs font-semibold text-slate-100 transition"
            >
              {copiedKey === "yt-script" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-300" />
              )}
              Copiar
            </button>
          </div>

          <div className="p-4 space-y-3 bg-[#080d1a] flex-1">
            {activeHook && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-950/25 p-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-rose-300">Gancho 0–3s</span>
                  <span className="text-[10px] font-mono text-emerald-300">
                    {activeHook.category}
                  </span>
                </div>
                <p className="text-xs text-white font-medium">
                  &ldquo;{activeHook.hook_text}&rdquo;
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              {blocks.map((b, i) => (
                <div
                  key={b.block_id || i}
                  className="rounded-xl border border-slate-700/80 bg-slate-900/75 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-rose-200">
                      {i + 1}. {b.section_label}
                    </span>
                    <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> ~{b.estimated_seconds}s
                    </span>
                  </div>
                  <p className="text-xs text-slate-100 leading-relaxed">
                    {b.audio_voiceover}
                  </p>
                  {b.on_screen_text && (
                    <div className="text-[11px] font-mono text-cyan-200 bg-[#050811] border border-slate-700/70 rounded px-2 py-1">
                      Overlay: {b.on_screen_text}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: SEO + Thumbnail Studio (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
            <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-rose-400" />
                Título y Descripción SEO para YouTube
              </h4>
              <button
                type="button"
                onClick={() =>
                  void onCopy(
                    "yt-meta-all",
                    `TÍTULO:\n${videoTitle}\n\nDESCRIPCIÓN:\n${videoDescription}\n\nETIQUETAS:\n${formattedTagsString}`,
                    "Metadatos YouTube"
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-bold transition"
              >
                {copiedKey === "yt-meta-all" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copiar Todo
              </button>
            </div>

            <div className="p-4 space-y-3 bg-[#080d1a]">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="text-slate-200 font-semibold">
                    Título (Recomendado &lt; 60 caracteres)
                  </label>
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      videoTitle.length > 60 ? "text-amber-300" : "text-emerald-300"
                    }`}
                  >
                    {videoTitle.length} / 60
                  </span>
                </div>
                <input
                  type="text"
                  value={videoTitle}
                  onChange={(e) => onUpdateTitle(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
                  <label className="text-slate-200 font-semibold">Descripción</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleInsertChapters}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
                    >
                      <ListOrdered className="w-3 h-3" /> + Capítulos
                    </button>
                    <button
                      type="button"
                      onClick={handleInsertLeadMagnetCta}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
                    >
                      <Sparkles className="w-3 h-3" /> + CTA Recurso
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={videoDescription}
                  onChange={(e) => onUpdateDescription(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 font-semibold flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-rose-400" />
                    Etiquetas SEO
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void onCopy("yt-tags", formattedTagsString, "Etiquetas SEO")
                    }
                    className="text-[11px] font-semibold text-slate-300 hover:text-white"
                  >
                    {copiedKey === "yt-tags" ? "Copiado ✓" : "Copiar Tags"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {seoKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/30 text-rose-200 font-mono text-[11px]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
            <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                Portada / Miniatura A/B ({subFormat === "shorts" ? "9:16" : "16:9"})
              </h4>
              <span className="text-[11px] font-mono text-emerald-300">
                Canvas + IA Z-Image
              </span>
            </div>
            <div className="p-4 bg-[#080d1a]">
              <ThumbnailCoverStudio
                assetCode={assetCode}
                projectTitle={projectTitle}
                abVariants={abVariants}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
