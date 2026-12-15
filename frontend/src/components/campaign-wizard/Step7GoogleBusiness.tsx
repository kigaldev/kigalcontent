"use client";

import React from "react";
import { Check, Copy, ExternalLink, MapPin, Send, Sparkles } from "lucide-react";
import {
  countWords,
  detectSpanishSlop,
  formatPlainSocialText,
  hasAbruptCutoff,
  inferSiteLabel,
} from "@/lib/copyQuality";
import type { GmbPostPayload } from "@/types/engine";
import { StepQualityBar } from "./StepQualityBar";

interface Step7GoogleBusinessProps {
  gmb: GmbPostPayload;
  articleUrl: string;
  generating: boolean;
  publishing: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeGmb: (next: GmbPostPayload) => void;
  onGenerate: () => void;
  onPublishGmb: () => void;
  onCopy: (key: string, text: string, label: string) => void;
}

export function Step7GoogleBusiness({
  gmb,
  articleUrl,
  generating,
  publishing,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeGmb,
  onGenerate,
  onPublishGmb,
  onCopy,
}: Step7GoogleBusinessProps) {
  const summaryText = formatPlainSocialText(gmb.summary_text ?? "");
  const charCount = summaryText.length;
  const wordCount = countWords(summaryText);
  const ctaType = gmb.cta_type ?? "LEARN_MORE";
  const targetUrl = gmb.article_url || articleUrl;
  const siteInfo = inferSiteLabel(targetUrl);
  const withinLimits = charCount <= 1500 && wordCount < 1500;

  const slopMatches = detectSpanishSlop(summaryText);
  const cutoffDetected = hasAbruptCutoff(summaryText);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Paso 7 de 8 · SEO Local en Google Maps ({siteInfo.domain})
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-400" />
              Novedad para Google My Business (con enlace al artículo)
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Versión resumida de menos de 1.500 caracteres/palabras lista para las Novedades de tu ficha de Google Business Profile.
            </p>
          </div>
          {gmb.published && (
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-300">
              ✓ Publicado en Google
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para Google My Business (opcional, ej: menciona servicio en toda España)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Redactando novedad..." : "Generar Novedad Google"}
          </button>
        </div>

        <StepQualityBar
          title="Calidad Google Maps"
          checks={[
            { label: `${charCount}/1.500 caracteres`, ok: charCount >= 250 && withinLimits },
            { label: `${wordCount} palabras (<1.500)`, ok: wordCount >= 40 && wordCount < 1500 },
            { label: "Enlace incluido", ok: Boolean(targetUrl) && summaryText.includes(targetUrl) },
            { label: "Sin cortes", ok: !cutoffDetected && charCount > 0 },
            { label: "Tono humano", ok: slopMatches.length === 0 },
          ]}
          slopMatches={slopMatches}
          cutoffDetected={cutoffDetected}
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-200">
              Texto de la Novedad en Google Business
            </label>
            <div className="flex items-center gap-2 text-xs font-mono font-bold">
              <span className={withinLimits ? "text-emerald-400" : "text-rose-400"}>
                {charCount} / 1.500 caracteres · {wordCount} palabras
              </span>
            </div>
          </div>

          <textarea
            rows={10}
            value={gmb.summary_text ?? ""}
            onChange={(e) =>
              onChangeGmb({
                ...gmb,
                summary_text: e.target.value,
                char_count: e.target.value.length,
                word_count: countWords(e.target.value),
              })
            }
            placeholder="Aquí aparecerá el resumen adaptado para las Novedades de tu ficha de Google..."
            className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-400"
          />

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Botón de Google</label>
              <select
                value={ctaType}
                onChange={(e) => onChangeGmb({ ...gmb, cta_type: e.target.value })}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="LEARN_MORE">Más información</option>
                <option value="BOOK">Reservar</option>
                <option value="SIGN_UP">Registrarse</option>
                <option value="ORDER">Pedir</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Enlace hacia tu artículo web
              </label>
              <input
                type="url"
                value={targetUrl}
                onChange={(e) => onChangeGmb({ ...gmb, article_url: e.target.value })}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white">Vista Previa en Ficha de Google</h4>
          <div className="rounded-xl border border-slate-700 bg-white text-slate-900 p-4 space-y-3 shadow-lg">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs">
                G
              </div>
              <div>
                <p className="text-xs font-bold text-slate-950">Kike Gallego · {siteInfo.domain}</p>
                <p className="text-[10px] text-slate-500">Novedad en Google Business Profile</p>
              </div>
            </div>
            <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
              {summaryText || "Genera la novedad para ver cómo quedará en Google Maps."}
            </p>
            {targetUrl && (
              <a
                href={targetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white no-underline"
              >
                <span>
                  {ctaType === "BOOK"
                    ? "Reservar"
                    : ctaType === "SIGN_UP"
                      ? "Registrarse"
                      : ctaType === "ORDER"
                        ? "Pedir"
                        : "Más información"}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={!summaryText}
              onClick={() => onCopy("step7-gmb", summaryText, "Texto listo para Google My Business")}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
            >
              {copiedKey === "step7-gmb" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              Copiar Novedad Lista para Pegar
            </button>
            <div className="grid grid-cols-2 gap-2">
              <a
                href="https://business.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir Google Maps
              </a>
              <button
                type="button"
                disabled={publishing || !summaryText || !withinLimits}
                onClick={onPublishGmb}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-xs transition disabled:opacity-50"
                title="Publica automáticamente si conectaste un Webhook de Make.com en Conexiones"
              >
                <Send className="w-3.5 h-3.5" />
                {publishing ? "Enviando..." : "Enviar (Make)"}
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              💡 Puedes publicar gratis en automático usando un Webhook de <strong>Make.com</strong> o copiar el texto y pegarlo en 10 segundos en tu ficha.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
