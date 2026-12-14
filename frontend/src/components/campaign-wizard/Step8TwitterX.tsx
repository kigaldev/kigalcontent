"use client";

import React from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  MessageCircle,
  Plus,
  Repeat2,
  Share,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { TwitterCampaignPayload } from "@/types/engine";

interface Step8TwitterXProps {
  twitter: TwitterCampaignPayload;
  articleUrl: string;
  twitterMode: "single" | "thread";
  threadCount: 2 | 3;
  generating: boolean;
  copiedKey: string | null;
  instructions: string;
  authorName?: string;
  onChangeMode: (mode: "single" | "thread", threadCount: 2 | 3) => void;
  onChangeInstructions: (v: string) => void;
  onChangeTwitter: (next: TwitterCampaignPayload) => void;
  onGenerate: (mode?: "single" | "thread", threadCount?: 2 | 3) => void;
  onCopy: (key: string, text: string, label: string) => void;
}

export function Step8TwitterX({
  twitter,
  articleUrl,
  twitterMode,
  threadCount,
  generating,
  copiedKey,
  instructions,
  authorName = "Kike Gallego",
  onChangeMode,
  onChangeInstructions,
  onChangeTwitter,
  onGenerate,
  onCopy,
}: Step8TwitterXProps) {
  const effectiveMode: "single" | "thread" = twitter.mode || twitterMode;
  const tweets =
    twitter.tweets && twitter.tweets.length > 0
      ? twitter.tweets
      : effectiveMode === "single"
        ? [""]
        : threadCount === 2
          ? ["", ""]
          : ["", "", ""];

  const handleUpdateTweet = (idx: number, val: string) => {
    const next = [...tweets];
    next[idx] = val;
    onChangeTwitter({
      ...twitter,
      mode: next.length === 1 ? "single" : "thread",
      thread_count: next.length,
      tweets: next,
      article_url: twitter.article_url || articleUrl,
    });
  };

  const handleAddTweet = () => {
    if (tweets.length >= 3) return;
    const next = [...tweets, ""];
    onChangeTwitter({
      ...twitter,
      mode: "thread",
      thread_count: next.length,
      tweets: next,
    });
  };

  const handleRemoveTweet = (idx: number) => {
    if (tweets.length <= 1) return;
    const next = tweets.filter((_, i) => i !== idx);
    onChangeTwitter({
      ...twitter,
      mode: next.length === 1 ? "single" : "thread",
      thread_count: next.length,
      tweets: next,
    });
  };

  const fullThreadText = tweets
    .map((t, i) => (tweets.length > 1 ? `[${i + 1}/${tweets.length}]\n${t.trim()}` : t.trim()))
    .join("\n\n---\n\n");

  const firstTweetIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweets[0] || "")}`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Paso 8 de 8 · Alcance y Conversación en X (Twitter)
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-950 border border-slate-600 text-xs font-black text-white">
                𝕏
              </span>
              Publicación en X / Twitter (Tweet Simple o Hilo)
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Elige si prefieres un Tweet directo o un Hilo de 2 o 3 tweets con el enlace al artículo en el cierre, listo para copiar y pegar.
            </p>
          </div>
        </div>

        {/* Selector Tweet Simple vs Hilo 2 / Hilo 3 */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-300 mr-1">Formato:</span>
          <button
            type="button"
            onClick={() => onChangeMode("single", 2)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              twitterMode === "single"
                ? "bg-sky-500/20 border-sky-400 text-white shadow"
                : "bg-[#050811] border-slate-700 text-slate-400 hover:text-white"
            }`}
          >
            Tweet Simple (1 tweet)
          </button>
          <button
            type="button"
            onClick={() => onChangeMode("thread", 2)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              twitterMode === "thread" && threadCount === 2
                ? "bg-sky-500/20 border-sky-400 text-white shadow"
                : "bg-[#050811] border-slate-700 text-slate-400 hover:text-white"
            }`}
          >
            Hilo de 2 tweets
          </button>
          <button
            type="button"
            onClick={() => onChangeMode("thread", 3)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              twitterMode === "thread" && threadCount === 3
                ? "bg-sky-500/20 border-sky-400 text-white shadow"
                : "bg-[#050811] border-slate-700 text-slate-400 hover:text-white"
            }`}
          >
            Hilo de 3 tweets
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para X (opcional, ej: tono más directo o incluye un dato clave)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={() => onGenerate(twitterMode, threadCount)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating
              ? "Generando..."
              : twitterMode === "single"
                ? "Generar Tweet Simple"
                : `Generar Hilo (${threadCount} tweets)`}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Editable Tweets */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Editor de {tweets.length === 1 ? "Tweet Simple" : `Hilo (${tweets.length} tweets)`}
            </h4>
            {tweets.length < 3 && (
              <button
                type="button"
                onClick={handleAddTweet}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir tweet
              </button>
            )}
          </div>

          <div className="space-y-3">
            {tweets.map((tweetText, idx) => {
              const len = tweetText.length;
              const overLimit = len > 280;
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-700 bg-[#050811] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">
                      {tweets.length === 1 ? "Tweet único" : `Tweet ${idx + 1} de ${tweets.length}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-mono font-bold ${
                          overLimit ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        {len}/280
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onCopy(`tw-${idx}`, tweetText, `Tweet ${idx + 1}`)
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-white"
                      >
                        {copiedKey === `tw-${idx}` ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Copiar
                      </button>
                      {tweets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTweet(idx)}
                          title="Eliminar tweet"
                          className="p-1 rounded-md text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    value={tweetText}
                    onChange={(e) => handleUpdateTweet(idx, e.target.value)}
                    placeholder={`Escribe aquí el texto del tweet ${idx + 1}...`}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-sky-400"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Realistic X (Twitter) Thread Preview + Manual Copy/Open Actions */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Vista Previa Real en X (Twitter)
              </h4>
              <span className="text-[11px] text-slate-400">
                Listo para copiar y pegar
              </span>
            </div>

            <div className="rounded-2xl border border-slate-700/90 bg-black p-4 space-y-1">
              {tweets.map((tweetText, idx) => {
                const isLast = idx === tweets.length - 1;
                const clean = tweetText.trim();
                return (
                  <div key={idx} className="flex gap-3">
                    {/* Avatar + Vertical Thread Line */}
                    <div className="flex flex-col items-center shrink-0">
                      <div className="h-9 w-9 rounded-full bg-gradient-to-br from-sky-400 to-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center">
                        {authorName.slice(0, 2).toUpperCase()}
                      </div>
                      {!isLast && <div className="w-0.5 flex-1 bg-slate-700 my-1 min-h-[24px]" />}
                    </div>

                    <div className={`flex-1 min-w-0 ${isLast ? "" : "pb-4"}`}>
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-bold text-white truncate">{authorName}</span>
                        <span className="text-slate-500 truncate">@kigaldev · Ahora</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                        {clean || "Pulsa «Generar» arriba para crear tu tweet o hilo."}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between max-w-[260px] text-slate-500 text-[11px]">
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="w-3.5 h-3.5" /> 4
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Repeat2 className="w-3.5 h-3.5" /> 12
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3.5 h-3.5" /> 48
                        </span>
                        <Share className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={!tweets.some((t) => t.trim())}
              onClick={() =>
                onCopy(
                  "tw-all",
                  tweets.length === 1 ? tweets[0] : fullThreadText,
                  tweets.length === 1 ? "Tweet listo para pegar" : "Hilo completo"
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
            >
              {copiedKey === "tw-all" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {tweets.length === 1 ? "Copiar Tweet Completo" : "Copiar Hilo Completo"}
            </button>

            <a
              href={firstTweetIntentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir en X para Publicar
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
