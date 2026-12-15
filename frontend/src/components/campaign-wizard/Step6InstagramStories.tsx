"use client";

import React from "react";
import { Check, Copy, Link2, MessageSquare, Plus, Smartphone, Sparkles, Trash2 } from "lucide-react";
import {
  detectSpanishSlop,
  hasAbruptCutoff,
  inferSiteLabel,
} from "@/lib/copyQuality";
import type { InstagramStoryPayload } from "@/types/engine";
import { StepQualityBar } from "./StepQualityBar";

interface Step6InstagramStoriesProps {
  stories: InstagramStoryPayload[];
  articleUrl: string;
  generating: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeStories: (next: InstagramStoryPayload[]) => void;
  onGenerate: () => void;
  onCopy: (key: string, text: string, label: string) => void;
}

export function Step6InstagramStories({
  stories,
  articleUrl,
  generating,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeStories,
  onGenerate,
  onCopy,
}: Step6InstagramStoriesProps) {
  const siteInfo = inferSiteLabel(stories[stories.length - 1]?.link_url || articleUrl);

  const updateStory = (index: number, patch: Partial<InstagramStoryPayload>) => {
    onChangeStories(stories.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const handleAddMiddleStory = () => {
    if (stories.length >= 5 || stories.length < 2) return;
    const insertAt = stories.length - 1;
    const newStory: InstagramStoryPayload = {
      story_number: insertAt + 1,
      story_type: "VALUE",
      headline: "Punto clave adicional",
      on_screen_text: "Idea práctica directa del artículo para aplicar esta semana.",
      visual_hint: "Captura rápida o nota visual vertical en tu escritorio.",
      poll_question: "",
      poll_options: [],
      link_sticker_label: "",
      link_url: "",
    };
    const next = [...stories.slice(0, insertAt), newStory, ...stories.slice(insertAt)].map(
      (s, i) => ({ ...s, story_number: i + 1 })
    );
    onChangeStories(next);
  };

  const handleRemoveMiddleStory = (idx: number) => {
    if (stories.length <= 3 || idx === 0 || idx === stories.length - 1) return;
    const next = stories
      .filter((_, i) => i !== idx)
      .map((s, i) => ({ ...s, story_number: i + 1 }));
    onChangeStories(next);
  };

  const combinedText = stories
    .map((s) => `${s.on_screen_text}\n${s.poll_question || ""}`)
    .join("\n");
  const slopMatches = detectSpanishSlop(combinedText);
  const cutoffDetected = stories.some(
    (s) => hasAbruptCutoff(s.on_screen_text) || hasAbruptCutoff(s.poll_question || "")
  );

  const exportText = stories
    .map((s) => {
      if (s.story_type === "POLL") {
        return `STORY ${s.story_number} (ENCUESTA)\nTexto: ${s.on_screen_text}\nPregunta encuesta: ${s.poll_question}\nOpciones: ${(s.poll_options ?? []).join(" | ")}\nFondo: ${s.visual_hint}`;
      }
      if (s.story_type === "CTA_LINK") {
        return `STORY ${s.story_number} (ENLACE FINAL)\nTexto: ${s.on_screen_text}\nSticker enlace: ${s.link_sticker_label || "Leer artículo"} -> ${s.link_url || articleUrl}\nFondo: ${s.visual_hint}`;
      }
      return `STORY ${s.story_number}\nTexto: ${s.on_screen_text}\nFondo: ${s.visual_hint}`;
    })
    .join("\n\n---\n\n");

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
              Paso 6 de 8 · Stories de Instagram ({siteInfo.handle})
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-fuchsia-400" />
              Secuencia de 3–5 Stories (Encuesta inicial + Enlace final)
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              La Historia 1 siempre empieza con una encuesta para activar respuestas; la última lleva el sticker con enlace directo al artículo.
            </p>
          </div>
          {stories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {stories.length < 5 && (
                <button
                  type="button"
                  onClick={handleAddMiddleStory}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Añadir Story
                </button>
              )}
              <button
                type="button"
                onClick={() => onCopy("step6-stories-all", exportText, "Secuencia de Stories")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white"
              >
                {copiedKey === "step6-stories-all" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                Copiar las {stories.length} Stories
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para las Stories (opcional, ej: haz 4 stories con una pregunta directa en la 1)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-fuchsia-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:from-fuchsia-400 hover:to-pink-400 text-white font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Creando Stories..." : "Generar 3–5 Stories"}
          </button>
        </div>

        {stories.length > 0 && (
          <StepQualityBar
            title="Calidad Stories"
            checks={[
              { label: `${stories.length} Stories (3–5)`, ok: stories.length >= 3 && stories.length <= 5 },
              {
                label: "Story 1 Encuesta",
                ok:
                  stories[0]?.story_type === "POLL" &&
                  (stories[0]?.poll_options?.length ?? 0) >= 2 &&
                  (stories[0]?.poll_question?.trim().length ?? 0) >= 8,
              },
              {
                label: "Última con enlace",
                ok:
                  stories[stories.length - 1]?.story_type === "CTA_LINK" &&
                  Boolean(stories[stories.length - 1]?.link_url || articleUrl),
              },
              { label: "Sin cortes", ok: !cutoffDetected },
              { label: "Tono humano", ok: slopMatches.length === 0 },
            ]}
            slopMatches={slopMatches}
            cutoffDetected={cutoffDetected}
          />
        )}
      </div>

      {stories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Pulsa &ldquo;Generar 3–5 Stories&rdquo; para preparar la secuencia interactiva.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
                Vista Previa 9:16 · Cómo se verán en Instagram
              </h4>
              <span className="text-[11px] text-slate-400">
                {stories.length} Stories en secuencia
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-3">
              {stories.map((st, idx) => {
                const isPoll = st.story_type === "POLL";
                const isLink = st.story_type === "CTA_LINK";
                return (
                  <div
                    key={`preview-${st.story_number || idx}`}
                    className="aspect-[9/14] rounded-2xl border border-slate-700 bg-gradient-to-b from-[#0f172a] via-[#131d36] to-[#050811] p-3 flex flex-col justify-between shadow-lg relative overflow-hidden"
                  >
                    <div className="space-y-2">
                      <div className="flex gap-1">
                        {stories.map((_, barIdx) => (
                          <span
                            key={barIdx}
                            className={`h-0.5 flex-1 rounded-full ${
                              barIdx <= idx ? "bg-white" : "bg-white/25"
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-300">
                        <span className="font-bold">{siteInfo.handle.replace("@", "")}</span>
                        <span>Story {st.story_number}</span>
                      </div>
                    </div>

                    <div className="my-auto py-2 text-center space-y-2">
                      <p className="inline-block rounded-xl bg-black/55 border border-white/15 px-2.5 py-2 text-[11px] font-bold text-white leading-snug">
                        {st.on_screen_text}
                      </p>

                      {isPoll && (
                        <div className="rounded-xl bg-white text-slate-900 p-2 shadow space-y-1 text-left">
                          <p className="text-[10px] font-extrabold text-center text-slate-950">
                            {st.poll_question || "Encuesta"}
                          </p>
                          {(st.poll_options ?? []).slice(0, 3).map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className="rounded-md bg-slate-100 border border-slate-200 px-2 py-1 text-[9px] font-semibold text-slate-800 truncate"
                            >
                              {opt}
                            </div>
                          ))}
                        </div>
                      )}

                      {isLink && (
                        <div className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-sky-600 shadow">
                          <Link2 className="w-3 h-3" />
                          <span>{st.link_sticker_label || "Leer artículo"}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onCopy(
                          `step6-s-${idx}`,
                          st.on_screen_text,
                          `Texto Story ${st.story_number}`
                        )
                      }
                      className="w-full py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white transition"
                    >
                      {copiedKey === `step6-s-${idx}` ? "✓ Copiado" : "Copiar texto"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
            {stories.map((st, idx) => {
              const isPoll = st.story_type === "POLL";
              const isLink = st.story_type === "CTA_LINK";
              const canRemove = stories.length > 3 && idx > 0 && idx < stories.length - 1;
              return (
                <div
                  key={st.story_number || idx}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    isPoll
                      ? "border-amber-400/60 bg-amber-950/20"
                      : isLink
                        ? "border-emerald-400/60 bg-emerald-950/20"
                        : "border-slate-700/80 bg-slate-900/85"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white">
                        Story {st.story_number}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            isPoll
                              ? "bg-amber-400 text-slate-950 border-amber-300"
                              : isLink
                                ? "bg-emerald-400 text-slate-950 border-emerald-300"
                                : "bg-slate-800 text-slate-300 border-slate-600"
                          }`}
                        >
                          {isPoll ? "🗳️ Encuesta" : isLink ? "🔗 Enlace Blog" : "💡 Valor"}
                        </span>
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMiddleStory(idx)}
                            title="Eliminar Story intermedia"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                        Texto visible en la historia
                      </label>
                      <textarea
                        rows={3}
                        value={st.on_screen_text}
                        onChange={(e) => updateStory(idx, { on_screen_text: e.target.value })}
                        className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-400"
                      />
                    </div>

                    {isPoll && (
                      <div className="rounded-xl bg-[#050811] border border-amber-400/40 p-3 space-y-2">
                        <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5" /> Sticker de Encuesta
                        </span>
                        <input
                          type="text"
                          value={st.poll_question ?? ""}
                          onChange={(e) => updateStory(idx, { poll_question: e.target.value })}
                          placeholder="Pregunta de la encuesta"
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-white"
                        />
                        <div className="space-y-1">
                          {(st.poll_options ?? []).map((opt, optIdx) => (
                            <input
                              key={optIdx}
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...(st.poll_options ?? [])];
                                nextOpts[optIdx] = e.target.value;
                                updateStory(idx, { poll_options: nextOpts });
                              }}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-[11px] text-amber-200"
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {isLink && (
                      <div className="rounded-xl bg-[#050811] border border-emerald-400/40 p-3 space-y-2">
                        <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                          <Link2 className="w-3.5 h-3.5" /> Sticker de Enlace Final
                        </span>
                        <input
                          type="text"
                          value={st.link_sticker_label ?? "Leer artículo completo"}
                          onChange={(e) => updateStory(idx, { link_sticker_label: e.target.value })}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-white"
                        />
                        <input
                          type="url"
                          value={st.link_url || articleUrl}
                          onChange={(e) => updateStory(idx, { link_url: e.target.value })}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-[11px] font-mono text-emerald-300"
                        />
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-400 border-t border-slate-800 pt-2">
                    <strong className="text-slate-300">Qué poner de fondo:</strong> {st.visual_hint}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
