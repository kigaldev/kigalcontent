"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Twitter,
} from "lucide-react";
import { ThumbnailCoverStudio } from "@/components/ThumbnailCoverStudio";
import type { ABPackagingVariant, HookCandidate, TwoColumnScriptBlock } from "@/types/engine";

interface XPlatformVisorProps {
  assetCode: string;
  projectTitle: string;
  abVariants: ABPackagingVariant[];
  blocks: TwoColumnScriptBlock[];
  activeHook: HookCandidate | null;
  singleTweet: string;
  threadTweets: string[];
  leadMagnetKeyword: string;
  optimizing?: boolean;
  onUpdateSingleTweet: (tweet: string) => void;
  onUpdateThreadTweet: (index: number, tweet: string) => void;
  onAddThreadTweet: () => void;
  onRemoveThreadTweet: (index: number) => void;
  onCopy: (key: string, text: string, label: string) => Promise<void>;
  copiedKey: string | null;
  onSyncFromMaster: () => void;
  onOptimizeWithAI: () => void;
}

export function XPlatformVisor({
  assetCode,
  projectTitle,
  abVariants,
  singleTweet,
  threadTweets,
  optimizing = false,
  onUpdateSingleTweet,
  onUpdateThreadTweet,
  onAddThreadTweet,
  onRemoveThreadTweet,
  onCopy,
  copiedKey,
  onSyncFromMaster,
  onOptimizeWithAI,
}: XPlatformVisorProps) {
  const [mode, setMode] = useState<"thread" | "single">("thread");

  const handleCopyThreadAll = () => {
    const fullThread = threadTweets.join("\n\n---\n\n");
    void onCopy("x-full-thread", fullThread, "Hilo completo de X");
  };

  return (
    <div className="space-y-5">
      {/* Unified Action Header */}
      <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300">
              <Twitter className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-white tracking-tight">
              X / Twitter (Tweet &amp; Hilo)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 font-mono text-[11px] font-semibold">
              ≤280c/tweet · Solo copiar (sin API)
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Redacta un hilo o tweet con IA, crea la tarjeta 16:9 y cópialo en 1 clic.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-[#050811] p-0.5">
            <button
              type="button"
              onClick={() => setMode("thread")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                mode === "thread"
                  ? "bg-amber-400 text-slate-950 font-bold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Hilo (Thread)
            </button>
            <button
              type="button"
              onClick={() => setMode("single")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                mode === "single"
                  ? "bg-amber-400 text-slate-950 font-bold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Tweet Único
            </button>
          </div>

          <button
            type="button"
            onClick={onOptimizeWithAI}
            disabled={optimizing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-amber-500 hover:from-violet-400 hover:to-amber-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {optimizing ? "Redactando..." : "Optimizar Hilo con IA"}
          </button>

          <button
            type="button"
            onClick={onSyncFromMaster}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:border-cyan-400 text-xs font-semibold text-slate-100 transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-300" />
            Sincronizar
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Tweets Editor (6 cols) */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
          <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Twitter className="w-4 h-4 text-amber-400" />
                {mode === "thread"
                  ? `Hilo en X (${threadTweets.length} Tweets)`
                  : "Tweet Único"}
              </h4>
              <p className="text-[11px] text-slate-300">
                Máximo estricto de 280 caracteres por tweet
              </p>
            </div>

            {mode === "thread" ? (
              <button
                type="button"
                onClick={handleCopyThreadAll}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition"
              >
                {copiedKey === "x-full-thread" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copiar Hilo
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onCopy("x-single-tweet", singleTweet, "Tweet único")}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition"
              >
                {copiedKey === "x-single-tweet" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copiar Tweet
              </button>
            )}
          </div>

          <div className="p-4 bg-[#080d1a]">
            {mode === "single" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="x-single-input" className="font-semibold text-slate-200">
                    Contenido del Tweet
                  </label>
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      singleTweet.length <= 280 ? "text-emerald-300" : "text-rose-400"
                    }`}
                  >
                    {singleTweet.length} / 280
                  </span>
                </div>
                <textarea
                  id="x-single-input"
                  rows={6}
                  value={singleTweet}
                  onChange={(e) => onUpdateSingleTweet(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-400"
                />
              </div>
            )}

            {mode === "thread" && (
              <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
                {threadTweets.map((tweet, idx) => {
                  const overLimit = tweet.length > 280;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-700/80 bg-slate-900/75 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/25 text-amber-200 font-mono text-[10px] font-bold">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-slate-200">
                            {idx === 0
                              ? "Tweet 1: Gancho"
                              : idx === threadTweets.length - 1
                              ? "Tweet Final: CTA"
                              : `Tweet ${idx + 1}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[11px] font-bold ${
                              !overLimit ? "text-emerald-300" : "text-rose-400"
                            }`}
                          >
                            {tweet.length} / 280
                          </span>
                          <button
                            type="button"
                            onClick={() => void onCopy(`x-tweet-${idx}`, tweet, `Tweet ${idx + 1}`)}
                            className="p-1 text-slate-300 hover:text-white"
                            title="Copiar tweet"
                          >
                            {copiedKey === `x-tweet-${idx}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {threadTweets.length > 2 && (
                            <button
                              type="button"
                              onClick={() => onRemoveThreadTweet(idx)}
                              className="p-1 text-slate-400 hover:text-rose-400"
                              title="Eliminar tweet"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <textarea
                        rows={3}
                        value={tweet}
                        onChange={(e) => onUpdateThreadTweet(idx, e.target.value)}
                        className={`w-full rounded-lg bg-[#050811] border px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none ${
                          overLimit ? "border-rose-500" : "border-slate-700/80 focus:border-amber-400"
                        }`}
                      />
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={onAddThreadTweet}
                  className="w-full py-2.5 rounded-lg border border-dashed border-slate-600 hover:border-amber-400 text-xs font-semibold text-slate-200 hover:text-amber-300 transition flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Añadir Tweet al Hilo
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: 16:9 Card Generator (6 cols) */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
          <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 flex items-center justify-between">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              Tarjeta Visual 16:9 para Tweet 1
            </h4>
            <span className="text-[11px] font-mono text-amber-200">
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
  );
}
