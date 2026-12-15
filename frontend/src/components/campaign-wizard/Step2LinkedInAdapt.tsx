"use client";

import React from "react";
import { Briefcase, CalendarPlus, Check, Copy, ExternalLink, Globe, Link2, MessageSquare, Sparkles, ThumbsUp } from "lucide-react";
import {
  countWords,
  detectSpanishSlop,
  formatPlainSocialText,
  hasAbruptCutoff,
  inferSiteLabel,
} from "@/lib/copyQuality";
import type { LinkedInAdaptPayload } from "@/types/engine";
import { StepQualityBar } from "./StepQualityBar";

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

  const cleanHook = formatPlainSocialText(hook);
  const cleanBody = formatPlainSocialText(postBody);
  const hashtagsLine = linkedin.hashtags?.length ? linkedin.hashtags.join(" ") : "";
  const siteInfo = inferSiteLabel(linkedin.article_url || articleUrl);

  const fullText = [cleanHook, cleanBody, hashtagsLine]
    .filter(Boolean)
    .join("\n\n")
    .trim();

  const totalWords = countWords(`${cleanHook} ${cleanBody}`);
  const slopMatches = detectSpanishSlop(`${cleanHook}\n${cleanBody}`);
  const cutoffDetected = hasAbruptCutoff(cleanHook) || hasAbruptCutoff(cleanBody);
  const hasBlogLink =
    Boolean(articleUrl) &&
    (includeInBody ? postBody.includes(articleUrl) : firstComment.includes(articleUrl));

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

  const handleHashtagsInput = (raw: string) => {
    const tags = raw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`))
      .slice(0, 6);
    onChangeLinkedin({ ...linkedin, hashtags: tags });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Paso 2 de 8 · Tráfico B2B ({siteInfo.domain})
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-sky-400" />
              Adaptación para LinkedIn con Enlace al Blog
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Convierte el artículo en un post directo y humano para LinkedIn que lleve lectores directamente a tu web.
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

        <StepQualityBar
          title="Calidad LinkedIn"
          checks={[
            { label: `Gancho ${hook.length}/135c`, ok: hook.trim().length >= 15 && hook.length <= 135 },
            { label: `${totalWords} palabras (60–280)`, ok: totalWords >= 60 && totalWords <= 320 },
            { label: "Enlace al artículo", ok: hasBlogLink },
            { label: "Sin cortes", ok: !cutoffDetected && hook.trim().length > 0 },
            { label: "Tono humano", ok: slopMatches.length === 0 },
          ]}
          slopMatches={slopMatches}
          cutoffDetected={cutoffDetected}
        />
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
              rows={9}
              value={postBody}
              onChange={(e) => onChangeLinkedin({ ...linkedin, post_body: e.target.value })}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                3. Primer Comentario (opcional)
              </label>
              <input
                type="text"
                value={firstComment}
                onChange={(e) => onChangeLinkedin({ ...linkedin, first_comment: e.target.value })}
                className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs font-mono text-sky-200 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                4. Hashtags (separados por espacio)
              </label>
              <input
                type="text"
                value={hashtagsLine}
                onChange={(e) => handleHashtagsInput(e.target.value)}
                placeholder="#Pymes #Automatizacion #Operaciones"
                className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs text-sky-200 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-white">Vista Previa Realista en LinkedIn</h4>
            <span className="text-[10px] font-semibold text-sky-300 bg-sky-500/10 border border-sky-400/30 px-2 py-0.5 rounded-full">
              Sin símbolos Markdown
            </span>
          </div>

          <div className="rounded-xl border border-slate-300 bg-white text-slate-900 p-4 space-y-3 shadow-lg">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-sky-600 to-indigo-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
                KG
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-950 truncate">
                  Kike Gallego · {siteInfo.domain}
                </p>
                <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                  <span>{siteInfo.tagline} · Ahora ·</span>
                  <Globe className="w-2.5 h-2.5 inline" />
                </p>
              </div>
            </div>

            <div className="text-[13px] text-slate-800 whitespace-pre-wrap leading-relaxed space-y-2.5">
              <p className="font-bold text-slate-950">{cleanHook || "Tu frase de apertura aquí..."}</p>
              <p className="text-[10px] text-slate-400 border-b border-dashed border-slate-300 pb-1">
                --- Corte visual de &ldquo;...ver más&rdquo; en LinkedIn ---
              </p>
              <p>{cleanBody || "Genera o edita el texto de LinkedIn."}</p>
              {hashtagsLine && (
                <p className="text-xs font-semibold text-sky-700 pt-1">{hashtagsLine}</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span>👍 💡 👏 24</span>
              <span>3 comentarios · 2 compartidos</span>
            </div>
            <div className="pt-1.5 border-t border-slate-100 flex items-center justify-around text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <ThumbsUp className="w-3.5 h-3.5" /> Recomendar
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="w-3.5 h-3.5" /> Comentar
              </span>
            </div>
          </div>

          {!includeInBody && firstComment && (
            <div className="rounded-xl border border-slate-700 bg-[#050811] p-3 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-sky-300">
                  1er Comentario (con el enlace)
                </span>
                <button
                  type="button"
                  onClick={() => onCopy("step2-li-comment", firstComment, "1er Comentario LinkedIn")}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-200 hover:text-white"
                >
                  {copiedKey === "step2-li-comment" ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copiar comentario
                </button>
              </div>
              <p className="text-xs text-slate-300 break-all">{firstComment}</p>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={!fullText}
              onClick={() => onCopy("step2-li", fullText, "Post listo para LinkedIn")}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
            >
              {copiedKey === "step2-li" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              Copiar Post Listo para Pegar en LinkedIn
            </button>
            <div className="grid grid-cols-2 gap-2">
              <a
                href="https://www.linkedin.com/feed/?shareActive=true"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir LinkedIn
              </a>
              <button
                type="button"
                disabled={syncing || !postBody}
                onClick={onSyncToPlanner}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-xs transition disabled:opacity-50"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                {syncing ? "Guardando..." : "Planificador"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
