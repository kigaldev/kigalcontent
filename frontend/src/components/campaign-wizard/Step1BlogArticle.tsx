"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  Globe,
  Image as ImageIcon,
  Pencil,
  Sparkles,
} from "lucide-react";
import type { BlogArticlePayload } from "@/types/engine";

interface Step1BlogArticleProps {
  article: BlogArticlePayload;
  articleSlug: string;
  articleUrl: string;
  articleStatus: string;
  generating: boolean;
  publishing: boolean;
  generatingImage: boolean;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeArticle: (next: BlogArticlePayload) => void;
  onChangeSlug: (slug: string) => void;
  onChangeUrl: (url: string) => void;
  onGenerate: () => void;
  onGenerateCover: () => void;
  onPublishToWeb: () => void;
  onDownloadMarkdown: () => void;
}

export function Step1BlogArticle({
  article,
  articleSlug,
  articleUrl,
  articleStatus,
  generating,
  publishing,
  generatingImage,
  instructions,
  onChangeInstructions,
  onChangeArticle,
  onChangeSlug,
  onChangeUrl,
  onGenerate,
  onGenerateCover,
  onPublishToWeb,
  onDownloadMarkdown,
}: Step1BlogArticleProps) {
  const [previewMode, setPreviewMode] = useState(false);

  const seoScore = article.seo_score;
  const checks = seoScore?.checks ?? {};
  const faqs = article.faq_items ?? [];

  const updateField = <K extends keyof BlogArticlePayload>(key: K, val: BlogArticlePayload[K]) => {
    onChangeArticle({ ...article, [key]: val });
  };

  return (
    <div className="space-y-5">
      {/* Header + AI Generation Box */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Paso 1 de 7 · Fuente Principal
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5">
              Artículo SEO / GEO / AEO para tu Web
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Primero creamos un artículo completo en tu web (optimizado para Google y respuestas de IA). Todos los demás pasos partirán de aquí.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              articleStatus === "PUBLISHED"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                : "bg-slate-800 text-slate-300 border-slate-600"
            }`}
          >
            {articleStatus === "PUBLISHED" ? "✓ Publicado en Web" : "Borrador"}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="¿Qué quieres destacar o cambiar en el artículo? (opcional, ej: pon un ejemplo de tienda online)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950 font-bold text-sm transition shadow-md disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Redactando..." : article.body_markdown ? "Reescribir con IA" : "Redactar Artículo con IA"}
          </button>
        </div>

        {/* Simple Traffic-Light SEO / GEO / AEO Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 font-bold text-white">
            Nota SEO/GEO: {seoScore?.score ?? 0}%
          </span>
          {[
            { label: "Título Google", ok: checks.seo_title_ok },
            { label: "Respuesta rápida IA (AEO)", ok: checks.answer_first_ok },
            { label: "Palabra clave", ok: checks.keyword_ok },
            { label: "Estructura H2", ok: checks.structure_ok },
            { label: "Preguntas FAQ", ok: checks.faq_ok },
          ].map((item) => (
            <span
              key={item.label}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                item.ok
                  ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                  : "bg-slate-950 border-slate-700 text-slate-400"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Main Editor Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Title, AEO Answer, Body (8 cols) */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1.5">
              1. Titular del Artículo (H1)
            </label>
            <input
              type="text"
              value={article.title ?? ""}
              onChange={(e) => updateField("title", e.target.value)}
              placeholder="Ej: Cómo automatizar el alta de clientes sin olvidos"
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-cyan-200">
                2. Respuesta Rápida para Buscadores e IA (GEO / AEO · 40–60 palabras)
              </label>
              <span className="text-[11px] font-mono text-cyan-300">
                {(article.answer_first ?? "").trim() ? (article.answer_first ?? "").trim().split(/\s+/).length : 0} pal
              </span>
            </div>
            <textarea
              rows={3}
              value={article.answer_first ?? ""}
              onChange={(e) => updateField("answer_first", e.target.value)}
              placeholder="Resumen directo que responde la duda principal en 2-3 frases claras (lo que leen Google, ChatGPT y Perplexity)."
              className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200">
                3. Contenido del Artículo ({seoScore?.word_count ?? 0} palabras)
              </label>
              <div className="inline-flex rounded-lg border border-slate-700 bg-[#050811] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition ${
                    !previewMode ? "bg-cyan-500 text-slate-950" : "text-slate-300"
                  }`}
                >
                  <Pencil className="w-3 h-3" /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition ${
                    previewMode ? "bg-cyan-500 text-slate-950" : "text-slate-300"
                  }`}
                >
                  <Eye className="w-3 h-3" /> Vista lectura
                </button>
              </div>
            </div>

            {previewMode ? (
              <div className="rounded-xl border border-slate-700 bg-[#050811] p-4 max-h-[420px] overflow-y-auto space-y-3 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {article.body_markdown || "Pulsa 'Redactar Artículo con IA' para generar el contenido."}
              </div>
            ) : (
              <textarea
                rows={14}
                value={article.body_markdown ?? ""}
                onChange={(e) => updateField("body_markdown", e.target.value)}
                placeholder="Aquí aparecerá tu artículo con títulos ##, listas y pasos prácticos..."
                className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400"
              />
            )}
          </div>

          {faqs.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <span className="text-xs font-bold text-slate-200">
                Preguntas Frecuentes incluidas ({faqs.length})
              </span>
              <div className="space-y-2">
                {faqs.map((f, i) => (
                  <div key={i} className="rounded-xl bg-[#050811] border border-slate-700/80 p-3 space-y-1">
                    <p className="text-xs font-bold text-cyan-200">{f.question}</p>
                    <p className="text-xs text-slate-300">{f.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: SEO fields, Cover Image, Publish Actions (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-fuchsia-400" />
              Imagen de Portada del Artículo
            </h4>
            {article.cover_image_url ? (
              <img
                src={article.cover_image_url}
                alt="Portada del artículo"
                className="w-full rounded-xl border border-slate-700 object-cover aspect-video"
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-700 bg-[#050811] p-6 text-center text-xs text-slate-400">
                Sin imagen todavía. Genera una portada editorial para tu web.
              </div>
            )}
            <button
              type="button"
              disabled={generatingImage}
              onClick={onGenerateCover}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-xs font-bold transition disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generatingImage ? "Generando portada..." : "Generar Imagen con IA"}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              Enlace y Publicación en tu Web
            </h4>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Nombre de la URL (slug)
              </label>
              <input
                type="text"
                value={articleSlug}
                onChange={(e) => onChangeSlug(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Enlace final del artículo (se usará en los Pasos 2, 5, 6 y 7)
              </label>
              <input
                type="url"
                value={articleUrl}
                onChange={(e) => onChangeUrl(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Palabra clave SEO
              </label>
              <input
                type="text"
                value={article.keyword ?? ""}
                onChange={(e) => updateField("keyword", e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Meta descripción Google ({(article.description ?? "").length}/155)
              </label>
              <textarea
                rows={2}
                value={article.description ?? ""}
                onChange={(e) => updateField("description", e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                disabled={publishing || !article.body_markdown}
                onClick={onPublishToWeb}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
              >
                <Globe className="w-4 h-4" />
                {publishing ? "Subiendo a tu web..." : "Subir Artículo a mi Web"}
              </button>

              <button
                type="button"
                disabled={!article.body_markdown}
                onClick={onDownloadMarkdown}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:border-cyan-400 text-slate-200 font-semibold text-xs transition disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar archivo .md
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
