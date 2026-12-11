"use client";

import React from "react";
import { Briefcase, CalendarPlus, Check, Copy, Link2, Sparkles } from "lucide-react";
import type { LinkedInAdaptPayload } from "@/types/engine";

interface Step2LinkedInAdaptProps {
  linkedin: LinkedInAdaptPayload;
  articleUrl: string;
  generating: boolean;
  syncing: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeLinkedin: (next: LinkedInAdaptPayload) => void;
  onGenerate: () => void;
  onSyncToPlanner: () => void;
  onCopy: (key: string, text: string, label: string) => void;
}

export function Step2LinkedInAdapt({
  linkedin,
  articleUrl,
  generating,
  syncing,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeLinkedin,
  onGenerate,
  onSyncToPlanner,
  onCopy,
}: Step2LinkedInAdaptProps) {
  const hook = linkedin.hook ?? "";
  const postBody = linkedin.post_body ?? "";
  const firstComment = linkedin.first_comment ?? "";
  const includeInBody = linkedin.include_link_in_body ?? true;

  const fullText = `${hook}\n\n${postBody}${
    linkedin.hashtags?.length ? `\n\n${linkedin.hashtags.join(" ")}` : ""
  }`.trim();

  const handleToggleLinkPlacement = (inBody: boolean) => {
    let nextBody = postBody;
    let nextComment = firstComment;
    if (inBody && articleUrl && !nextBody.includes(articleUrl)) {
      nextBody = `${nextBody.trim()}\n\n🔗 Lee el artículo completo aquí: ${articleUrl}`.trim();
    } else if (!inBody && articleUrl) {
      nextBody = nextBody
        .split("\n")
        .filter((line) => !line.includes(articleUrl))
        .join("\n")
        .trim();
      if (!nextComment.includes(articleUrl)) {
        nextComment = `📌 Enlace directo al artículo completo: ${articleUrl}`;
      }
    }
    onChangeLinkedin({
      ...linkedin,
      include_link_in_body: inBody,
      post_body: nextBody,
      first_comment: nextComment,
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Paso 2 de 7 · Tráfico B2B
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-sky-400" />
              Adaptación para LinkedIn con Enlace al Blog
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Convierte el artículo en un post claro para LinkedIn que lleve lectores directamente a tu web.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para la IA (opcional, ej: enfócalo a directores de operaciones)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Adaptando..." : "Adaptar Artículo para LinkedIn"}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-200">
                1. Frase de Apertura (visible antes de &ldquo;...ver más&rdquo;)
              </label>
              <span
                className={`text-xs font-mono font-bold ${
                  hook.length <= 135 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {hook.length}/135
              </span>
            </div>
            <input
              type="text"
              value={hook}
              onChange={(e) => onChangeLinkedin({ ...linkedin, hook: e.target.value })}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#050811] border border-slate-700/80 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-sky-400" />
              ¿Dónde ponemos el enlace al artículo?
            </span>
            <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleToggleLinkPlacement(true)}
                className={`px-3 py-1 rounded-md font-semibold transition ${
                  includeInBody ? "bg-sky-500 text-slate-950" : "text-slate-300"
                }`}
              >
                En el texto del post
              </button>
              <button
                type="button"
                onClick={() => handleToggleLinkPlacement(false)}
                className={`px-3 py-1 rounded-md font-semibold transition ${
                  !includeInBody ? "bg-sky-500 text-slate-950" : "text-slate-300"
                }`}
              >
                En el 1er comentario
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1.5">
              2. Cuerpo de la Publicación
            </label>
            <textarea
              rows={10}
              value={postBody}
              onChange={(e) => onChangeLinkedin({ ...linkedin, post_body: e.target.value })}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1.5">
              3. Primer Comentario (opcional / enlace al artículo)
            </label>
            <input
              type="text"
              value={firstComment}
              onChange={(e) => onChangeLinkedin({ ...linkedin, first_comment: e.target.value })}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs font-mono text-sky-200 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white">Vista Previa Lista para Publicar</h4>
          <div className="rounded-xl border border-slate-700 bg-white text-slate-900 p-4 space-y-3 text-sm whitespace-pre-wrap leading-relaxed shadow">
            <p className="font-bold text-slate-950">{hook || "Tu frase de apertura aquí..."}</p>
            <p className="text-slate-800">{postBody || "Genera o edita el texto de LinkedIn."}</p>
            {linkedin.hashtags && linkedin.hashtags.length > 0 && (
              <p className="text-xs font-semibold text-sky-700">{linkedin.hashtags.join(" ")}</p>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={!fullText}
              onClick={() => onCopy("step2-li", fullText, "Post de LinkedIn")}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
            >
              {copiedKey === "step2-li" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              Copiar Post Completo
            </button>
            <button
              type="button"
              disabled={syncing || !postBody}
              onClick={onSyncToPlanner}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-xs transition disabled:opacity-50"
            >
              <CalendarPlus className="w-4 h-4" />
              {syncing ? "Guardando..." : "Guardar en Planificador / LinkedIn"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
