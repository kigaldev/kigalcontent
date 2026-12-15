"use client";

import React from "react";
import { Check, Copy, ExternalLink, Mail, Send, Sparkles } from "lucide-react";
import {
  countWords,
  detectSpanishSlop,
  formatPlainSocialText,
  hasAbruptCutoff,
  inferSiteLabel,
} from "@/lib/copyQuality";
import type { EmailNewsletterPayload } from "@/types/engine";
import { StepQualityBar } from "./StepQualityBar";

interface Step5EmailNewsletterProps {
  email: EmailNewsletterPayload;
  articleUrl: string;
  generating: boolean;
  sending: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeEmail: (next: EmailNewsletterPayload) => void;
  onGenerate: () => void;
  onSendBrevo: (sendNow: boolean) => void;
  onCopy: (key: string, text: string, label: string) => void;
}

export function Step5EmailNewsletter({
  email,
  articleUrl,
  generating,
  sending,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeEmail,
  onGenerate,
  onSendBrevo,
  onCopy,
}: Step5EmailNewsletterProps) {
  const subjects = email.subject_options ?? [];
  const selectedSubject = email.selected_subject ?? subjects[0] ?? "";
  const previewText = email.preview_text ?? "";
  const bodyMarkdown = email.body_markdown ?? "";
  const cleanPreviewBody = formatPlainSocialText(bodyMarkdown);
  const ctaLabel = email.cta_label ?? "Leer el artículo completo →";
  const ctaUrl = email.cta_url || articleUrl;
  const siteInfo = inferSiteLabel(ctaUrl || articleUrl);

  const wordCount = countWords(cleanPreviewBody);
  const slopMatches = detectSpanishSlop(`${selectedSubject}\n${previewText}\n${cleanPreviewBody}`);
  const cutoffDetected =
    hasAbruptCutoff(selectedSubject) ||
    hasAbruptCutoff(previewText) ||
    hasAbruptCutoff(cleanPreviewBody);

  const plainEmail = `Asunto: ${selectedSubject}\n\n${cleanPreviewBody}\n\n${ctaLabel}: ${ctaUrl}`.trim();

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Paso 5 de 8 · Newsletter a tu Base de Datos ({siteInfo.domain})
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Mail className="w-5 h-5 text-amber-400" />
              Email Resumen con Enlace al Artículo
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Prepara un correo cercano que despierte curiosidad y mande a tus suscriptores a leer el artículo completo en la web.
            </p>
          </div>
          {email.send_status && (
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-300">
              Estado envío: {email.send_status}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para el email (opcional, ej: tono muy personal, menos de 180 palabras)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Redactando email..." : "Crear Email Resumen"}
          </button>
        </div>

        <StepQualityBar
          title="Calidad Email"
          checks={[
            {
              label: `Asunto ${selectedSubject.length}/55c`,
              ok: selectedSubject.trim().length >= 10 && selectedSubject.length <= 58,
            },
            {
              label: `Preview ${previewText.length}/90c`,
              ok: previewText.trim().length >= 15 && previewText.length <= 95,
            },
            {
              label: `${wordCount} palabras (110–260)`,
              ok: wordCount >= 110 && wordCount <= 260,
            },
            { label: "Enlace CTA listo", ok: Boolean(ctaUrl.trim()) },
            { label: "Sin cortes", ok: !cutoffDetected && wordCount > 0 },
            { label: "Tono humano", ok: slopMatches.length === 0 },
          ]}
          slopMatches={slopMatches}
          cutoffDetected={cutoffDetected}
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-200">
                1. Elige o edita el Asunto del correo
              </label>
              <span
                className={`text-xs font-mono font-bold ${
                  selectedSubject.length <= 58 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {selectedSubject.length}/55
              </span>
            </div>
            {subjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                {subjects.map((sub, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onChangeEmail({ ...email, selected_subject: sub })}
                    className={`px-2.5 py-1 rounded-lg border text-xs transition ${
                      selectedSubject === sub
                        ? "border-amber-400 bg-amber-500/20 text-amber-200 font-bold"
                        : "border-slate-700 bg-[#050811] text-slate-400 hover:text-white"
                    }`}
                  >
                    Opción {i + 1}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={selectedSubject}
              onChange={(e) => onChangeEmail({ ...email, selected_subject: e.target.value })}
              placeholder="Ej: Lo que frena la IA en muchas pymes"
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-200">
                2. Texto previo (Preview text en bandeja de entrada)
              </label>
              <span
                className={`text-xs font-mono font-bold ${
                  previewText.length <= 95 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {previewText.length}/90
              </span>
            </div>
            <input
              type="text"
              value={previewText}
              onChange={(e) => onChangeEmail({ ...email, preview_text: e.target.value })}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-200">
                3. Cuerpo del Email
              </label>
              <span className="text-[11px] font-mono text-slate-400">{wordCount} palabras</span>
            </div>
            <textarea
              rows={9}
              value={bodyMarkdown}
              onChange={(e) => onChangeEmail({ ...email, body_markdown: e.target.value })}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Texto del botón</label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => onChangeEmail({ ...email, cta_label: e.target.value })}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Enlace del botón</label>
              <input
                type="url"
                value={ctaUrl}
                onChange={(e) => onChangeEmail({ ...email, cta_url: e.target.value })}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-cyan-300"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-white">Vista Previa del Correo</h4>
            <span className="text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded-full">
              {siteInfo.domain}
            </span>
          </div>
          <div className="rounded-xl border border-slate-700 bg-white text-slate-900 p-5 space-y-4 shadow-lg">
            <div className="border-b border-slate-200 pb-3">
              <p className="text-xs text-slate-500">Asunto:</p>
              <p className="text-base font-bold text-slate-950">{selectedSubject || "Sin asunto todavía"}</p>
              {previewText && <p className="text-xs text-slate-500 mt-0.5">{previewText}</p>}
            </div>
            <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
              {cleanPreviewBody || "Pulsa 'Crear Email Resumen' para redactar el correo."}
            </div>
            {ctaUrl && (
              <div className="pt-2">
                <a
                  href={ctaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white no-underline"
                >
                  <span>{ctaLabel}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              disabled={!selectedSubject}
              onClick={() => onCopy("step5-email-sub", selectedSubject, "Asunto del email")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white disabled:opacity-50"
            >
              {copiedKey === "step5-email-sub" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              Copiar Asunto
            </button>
            <button
              type="button"
              disabled={!bodyMarkdown}
              onClick={() => onCopy("step5-email-txt", plainEmail, "Email en texto")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white disabled:opacity-50"
            >
              {copiedKey === "step5-email-txt" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              Copiar Texto
            </button>
            <button
              type="button"
              disabled={!email.html_preview}
              onClick={() => onCopy("step5-email-html", email.html_preview || "", "HTML del email")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white disabled:opacity-50"
            >
              {copiedKey === "step5-email-html" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              Copiar HTML
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={sending || !bodyMarkdown}
              onClick={() => onSendBrevo(false)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-bold disabled:opacity-50"
            >
              <Mail className="w-4 h-4" />
              {sending ? "Enviando..." : "Probar / Borrador"}
            </button>
            <button
              type="button"
              disabled={sending || !bodyMarkdown}
              onClick={() => onSendBrevo(true)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Enviar Newsletter Ahora
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
