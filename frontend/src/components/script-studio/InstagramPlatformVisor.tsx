"use client";

import React, { useMemo } from "react";
import {
  Check,
  Clock,
  Copy,
  Hash,
  Instagram,
  MessageCircle,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Tv,
} from "lucide-react";
import { ThumbnailCoverStudio } from "@/components/ThumbnailCoverStudio";
import type { ABPackagingVariant, HookCandidate, TwoColumnScriptBlock } from "@/types/engine";

interface InstagramPlatformVisorProps {
  assetCode: string;
  projectTitle: string;
  abVariants: ABPackagingVariant[];
  blocks: TwoColumnScriptBlock[];
  activeHook: HookCandidate | null;
  reelCaption: string;
  manychatKeyword: string;
  hashtags: string[];
  saving?: boolean;
  optimizing?: boolean;
  onUpdateCaption: (caption: string) => void;
  onOpenTeleprompter: () => void;
  onCopy: (key: string, text: string, label: string) => Promise<void>;
  copiedKey: string | null;
  onSyncFromMaster: () => void;
  onOptimizeWithAI: () => void;
  onSave: () => void;
}

export function InstagramPlatformVisor({
  assetCode,
  projectTitle,
  abVariants,
  blocks,
  activeHook,
  reelCaption,
  manychatKeyword,
  hashtags,
  saving = false,
  optimizing = false,
  onUpdateCaption,
  onOpenTeleprompter,
  onCopy,
  copiedKey,
  onSyncFromMaster,
  onOptimizeWithAI,
  onSave,
}: InstagramPlatformVisorProps) {
  const firstLine = useMemo(() => reelCaption.split("\n")[0] || "", [reelCaption]);

  const formattedHashtags = useMemo(
    () =>
      hashtags
        .slice(0, 5)
        .map((h) => (h.startsWith("#") ? h : `#${h}`))
        .join(" "),
    [hashtags]
  );

  const handleInsertManyChatCta = () => {
    const ctaText = `\n\n💬 Comenta "${manychatKeyword}" y te envío el recurso completo por privado.`;
    onUpdateCaption(`${reelCaption.trim()}${ctaText}`);
  };

  const handleInsertHashtags = () => {
    if (!formattedHashtags) return;
    onUpdateCaption(`${reelCaption.trim()}\n\n${formattedHashtags}`);
  };

  return (
    <div className="space-y-5">
      {/* Unified Action Header */}
      <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-pink-500/20 border border-pink-400/40 text-pink-300">
              <Instagram className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Instagram (Reels 9:16 &amp; KigalChat DM)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-pink-500/15 border border-pink-400/30 text-pink-200 font-mono text-[11px] font-semibold">
              Gancho &lt;125c · Trigger {manychatKeyword} · Grid 4:5
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Redacta el caption con IA, genera la portada del Reel con guía de recorte 4:5 y guarda para el Planificador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOptimizeWithAI}
            disabled={optimizing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-pink-500 hover:from-violet-400 hover:to-pink-400 disabled:opacity-60 text-white text-xs font-bold transition shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {optimizing ? "Redactando..." : "Redactar Caption con IA"}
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
            {saving ? "Guardando..." : "Guardar Instagram"}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Reel Script (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden flex flex-col">
          <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-pink-400" />
                Guión de Reel (9:16)
              </h4>
              <p className="text-[11px] text-slate-300">
                Texto en pantalla dentro de zona segura central
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const fullText = blocks
                  .map(
                    (b) =>
                      `[${b.section_label}]\n${b.audio_voiceover}${
                        b.on_screen_text ? `\n(Texto: ${b.on_screen_text})` : ""
                      }`
                  )
                  .join("\n\n");
                void onCopy("ig-script", fullText, "Guión de Instagram");
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-600 bg-slate-800 hover:border-pink-400 text-xs font-semibold text-slate-100 transition"
            >
              {copiedKey === "ig-script" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-300" />
              )}
              Copiar
            </button>
          </div>

          <div className="p-4 space-y-3 bg-[#080d1a] flex-1">
            {activeHook && (
              <div className="rounded-xl border border-pink-400/35 bg-pink-950/25 p-3 space-y-1">
                <span className="text-xs font-bold text-pink-300">Gancho 0–3s</span>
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
                    <span className="font-bold text-pink-200">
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
                      En pantalla: {b.on_screen_text}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Caption + Real ThumbnailCoverStudio (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
            <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-pink-400" />
                Caption del Post &amp; Disparador DM
              </h4>
              <button
                type="button"
                onClick={() => void onCopy("ig-caption", reelCaption, "Caption de Instagram")}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-pink-500 hover:bg-pink-400 text-slate-950 text-xs font-bold transition"
              >
                {copiedKey === "ig-caption" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copiar Caption
              </button>
            </div>

            <div className="p-4 space-y-3 bg-[#080d1a]">
              <div className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">
                    Línea 1 visible antes de &quot;...más&quot;:
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      firstLine.length > 125 ? "text-amber-300" : "text-emerald-300"
                    }`}
                  >
                    {firstLine.length} / 125 chars
                  </span>
                </div>
                <p className="text-xs text-white font-medium truncate">{firstLine}</p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="text-slate-200 font-semibold">Texto Completo</label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleInsertManyChatCta}
                      className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
                    >
                      + CTA &quot;{manychatKeyword}&quot;
                    </button>
                    <button
                      type="button"
                      onClick={handleInsertHashtags}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-pink-300 hover:text-pink-200"
                    >
                      <Hash className="w-3 h-3" /> + Hashtags
                    </button>
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={reelCaption}
                  onChange={(e) => onUpdateCaption(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-pink-400"
                />
              </div>

              <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-emerald-200 font-medium">
                  Disparador KigalChat activo:{" "}
                  <strong className="font-mono text-white">{manychatKeyword}</strong>
                </span>
                <span className="text-[11px] text-emerald-300">Auto-DM al comentar</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
            <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                Portada de Reel 9:16 (con guía de recorte 4:5 de perfil)
              </h4>
              <span className="text-[11px] font-mono text-pink-200">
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
