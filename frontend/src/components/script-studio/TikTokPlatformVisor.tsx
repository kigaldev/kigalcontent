"use client";

import React, { useMemo } from "react";
import {
  Check,
  Clock,
  Copy,
  Hash,
  RefreshCw,
  Repeat,
  Save,
  Search,
  Sparkles,
  Tv,
  Zap,
} from "lucide-react";
import { ThumbnailCoverStudio } from "@/components/ThumbnailCoverStudio";
import type { ABPackagingVariant, HookCandidate, TwoColumnScriptBlock } from "@/types/engine";

interface TikTokPlatformVisorProps {
  assetCode: string;
  projectTitle: string;
  abVariants: ABPackagingVariant[];
  blocks: TwoColumnScriptBlock[];
  activeHook: HookCandidate | null;
  tiktokCaption: string;
  searchHook: string;
  hashtags: string[];
  saving?: boolean;
  optimizing?: boolean;
  onUpdateCaption: (caption: string) => void;
  onUpdateSearchHook: (searchHook: string) => void;
  onOpenTeleprompter: () => void;
  onCopy: (key: string, text: string, label: string) => Promise<void>;
  copiedKey: string | null;
  onSyncFromMaster: () => void;
  onOptimizeWithAI: () => void;
  onSave: () => void;
}

export function TikTokPlatformVisor({
  assetCode,
  projectTitle,
  abVariants,
  blocks,
  activeHook,
  tiktokCaption,
  searchHook,
  hashtags,
  saving = false,
  optimizing = false,
  onUpdateCaption,
  onUpdateSearchHook,
  onOpenTeleprompter,
  onCopy,
  copiedKey,
  onSyncFromMaster,
  onOptimizeWithAI,
  onSave,
}: TikTokPlatformVisorProps) {
  const firstSentence = useMemo(
    () => activeHook?.hook_text || blocks[0]?.audio_voiceover || "",
    [activeHook, blocks]
  );

  const lastSentence = useMemo(() => {
    const last = blocks[blocks.length - 1];
    return last?.audio_voiceover || "";
  }, [blocks]);

  const formattedHashtags = useMemo(
    () =>
      hashtags
        .slice(0, 4)
        .map((h) => (h.startsWith("#") ? h : `#${h}`))
        .join(" "),
    [hashtags]
  );

  return (
    <div className="space-y-5">
      {/* Unified Action Header */}
      <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300">
              <Zap className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-white tracking-tight">
              TikTok (Search SEO &amp; Bucle)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-mono text-[11px] font-semibold">
              Search &lt;100c · Loop · Portada 9:16
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Optimiza búsqueda SEO y caption con IA, crea la portada y guarda para el Planificador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOptimizeWithAI}
            disabled={optimizing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {optimizing ? "Optimizando..." : "Optimizar TikTok con IA"}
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
            {saving ? "Guardando..." : "Guardar TikTok"}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Script + Seamless Loop (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden flex flex-col">
          <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-cyan-400" />
                Guión de Retención TikTok
              </h4>
              <p className="text-[11px] text-slate-300">
                Frases directas con conexión en bucle
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const fullText = blocks.map((b) => b.audio_voiceover).join("\n\n");
                void onCopy("tiktok-script", fullText, "Guión de TikTok");
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-600 bg-slate-800 hover:border-cyan-400 text-xs font-semibold text-slate-100 transition"
            >
              {copiedKey === "tiktok-script" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-300" />
              )}
              Copiar
            </button>
          </div>

          <div className="p-4 space-y-3 bg-[#080d1a] flex-1">
            <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/25 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5" />
                  Bucle (Cierre → Inicio)
                </span>
                <span className="text-[10px] font-mono text-emerald-300 font-bold">
                  Loop
                </span>
              </div>
              <p className="text-[11px] text-slate-200 line-clamp-2">
                <strong className="text-white">Cierre:</strong> &ldquo;{lastSentence}&rdquo;
              </p>
              <p className="text-[11px] text-cyan-200 line-clamp-2">
                <strong className="text-white">Empalma con:</strong> &ldquo;{firstSentence}&rdquo;
              </p>
            </div>

            <div className="space-y-2.5">
              {blocks.map((b, i) => (
                <div
                  key={b.block_id || i}
                  className="rounded-xl border border-slate-700/80 bg-slate-900/75 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-cyan-200">
                      {i + 1}. {b.section_label}
                    </span>
                    <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> ~{b.estimated_seconds}s
                    </span>
                  </div>
                  <p className="text-xs text-slate-100 leading-relaxed">
                    {b.audio_voiceover}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: SEO & Caption + ThumbnailCoverStudio (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
            <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-400" />
                TikTok Search SEO &amp; Caption
              </h4>
              <button
                type="button"
                onClick={() =>
                  void onCopy(
                    "tiktok-meta",
                    `${searchHook}\n\n${tiktokCaption}`,
                    "SEO y Caption TikTok"
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition"
              >
                {copiedKey === "tiktok-meta" ? (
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
                    Frase de Búsqueda (TikTok Search &lt;100 chars)
                  </label>
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      searchHook.length > 100 ? "text-amber-300" : "text-emerald-300"
                    }`}
                  >
                    {searchHook.length} / 100
                  </span>
                </div>
                <input
                  type="text"
                  value={searchHook}
                  onChange={(e) => onUpdateSearchHook(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="text-slate-200 font-semibold">
                    Descripción Corta &amp; Hashtags
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (formattedHashtags) {
                        onUpdateCaption(`${tiktokCaption.trim()}\n\n${formattedHashtags}`);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    <Hash className="w-3 h-3" /> + Hashtags
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={tiktokCaption}
                  onChange={(e) => onUpdateCaption(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400"
                />
              </div>

              {hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {hashtags.slice(0, 5).map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-mono text-[11px]"
                    >
                      {tag.startsWith("#") ? tag : `#${tag}`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
            <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                Portada de Vídeo TikTok (9:16)
              </h4>
              <span className="text-[11px] font-mono text-cyan-200">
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
