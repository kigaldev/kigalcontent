"use client";

import React from "react";
import { ArrowRight, BookOpen, ExternalLink, Sparkles } from "lucide-react";
import type { BlogTargetSite } from "@/types/engine";

interface BlogArticleReaderPreviewProps {
  title: string;
  answerFirst: string;
  bodyMarkdown: string;
  coverImageUrl?: string;
  targetSite: BlogTargetSite;
  wordCount: number;
  ctaLabel?: string;
  ctaUrl?: string;
  pubDate?: string;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1];
        const rawHref = linkMatch[2].trim();
        const safeHref =
          rawHref.startsWith("http://") ||
          rawHref.startsWith("https://") ||
          rawHref.startsWith("/")
            ? rawHref
            : "#";
        nodes.push(
          <a
            key={`${match.index}-lnk`}
            href={safeHref}
            target={safeHref.startsWith("http") ? "_blank" : undefined}
            rel={safeHref.startsWith("http") ? "noopener noreferrer" : undefined}
            className="font-semibold text-sky-700 underline decoration-sky-400 underline-offset-2 hover:text-sky-900"
          >
            {label}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("**")) {
      nodes.push(
        <strong key={`${match.index}-b`} className="font-bold text-slate-950">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={`${match.index}-c`}
          className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[12px] font-mono text-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*")) {
      nodes.push(
        <em key={`${match.index}-i`} className="italic text-slate-800">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

export function BlogArticleReaderPreview({
  title,
  answerFirst,
  bodyMarkdown,
  coverImageUrl,
  targetSite,
  wordCount,
  ctaLabel,
  ctaUrl,
  pubDate,
}: BlogArticleReaderPreviewProps) {
  const isStrategic = targetSite === "kikegallego";
  const readingMinutes = Math.max(1, Math.round(wordCount / 190));

  const renderBlocks = () => {
    const raw = (bodyMarkdown || "").replace(/\r\n/g, "\n").trim();
    if (!raw) {
      return (
        <p className="text-sm text-slate-500 italic">
          Pulsa &ldquo;Redactar Artículo con IA&rdquo; para ver la maquetación completa del artículo.
        </p>
      );
    }

    const lines = raw.split("\n");
    const elements: React.ReactNode[] = [];
    let idx = 0;

    while (idx < lines.length) {
      const line = lines[idx].trimEnd();
      const trimmed = line.trim();

      if (!trimmed) {
        idx += 1;
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        elements.push(<hr key={`hr-${idx}`} className="my-5 border-slate-200" />);
        idx += 1;
        continue;
      }

      if (trimmed.startsWith("## ")) {
        elements.push(
          <h2
            key={`h2-${idx}`}
            className="text-lg sm:text-xl font-extrabold text-slate-950 pt-4 pb-1 border-b border-slate-200"
          >
            {renderInlineMarkdown(trimmed.slice(3))}
          </h2>
        );
        idx += 1;
        continue;
      }

      if (trimmed.startsWith("### ")) {
        elements.push(
          <h3
            key={`h3-${idx}`}
            className="text-base font-bold text-slate-900 pt-3"
          >
            {renderInlineMarkdown(trimmed.slice(4))}
          </h3>
        );
        idx += 1;
        continue;
      }

      if (trimmed.startsWith("> ")) {
        const quoteLines: string[] = [];
        while (idx < lines.length && lines[idx].trim().startsWith("> ")) {
          quoteLines.push(lines[idx].trim().slice(2));
          idx += 1;
        }
        elements.push(
          <blockquote
            key={`bq-${idx}`}
            className="border-l-4 border-sky-500 bg-sky-50/70 pl-4 pr-3 py-2.5 rounded-r-lg text-sm text-slate-800 italic"
          >
            {renderInlineMarkdown(quoteLines.join(" "))}
          </blockquote>
        );
        continue;
      }

      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
          items.push(lines[idx].trim().replace(/^[-*•]\s+/, ""));
          idx += 1;
        }
        elements.push(
          <ul key={`ul-${idx}`} className="list-disc pl-5 space-y-1.5 text-sm text-slate-800">
            {items.map((it, k) => (
              <li key={k} className="leading-relaxed">
                {renderInlineMarkdown(it)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (idx < lines.length && /^\d+\.\s+/.test(lines[idx].trim())) {
          items.push(lines[idx].trim().replace(/^\d+\.\s+/, ""));
          idx += 1;
        }
        elements.push(
          <ol key={`ol-${idx}`} className="list-decimal pl-5 space-y-1.5 text-sm text-slate-800">
            {items.map((it, k) => (
              <li key={k} className="leading-relaxed">
                {renderInlineMarkdown(it)}
              </li>
            ))}
          </ol>
        );
        continue;
      }

      // Paragraph block
      const paraLines: string[] = [];
      while (
        idx < lines.length &&
        lines[idx].trim() &&
        !/^(#{2,3}\s+|[-*•]\s+|\d+\.\s+|>\s+|---+$)/.test(lines[idx].trim())
      ) {
        paraLines.push(lines[idx].trim());
        idx += 1;
      }
      elements.push(
        <p key={`p-${idx}`} className="text-[15px] text-slate-800 leading-relaxed">
          {renderInlineMarkdown(paraLines.join(" "))}
        </p>
      );
    }

    return elements;
  };

  return (
    <article className="rounded-2xl border border-slate-300 bg-white text-slate-900 shadow-2xl overflow-hidden">
      {/* Editorial Top Meta Strip */}
      <div
        className={`px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
          isStrategic
            ? "bg-amber-50 border-amber-200 text-amber-950"
            : "bg-slate-50 border-slate-200 text-slate-700"
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          <BookOpen className="w-4 h-4" />
          <span>
            {isStrategic
              ? "kikegallego.com · Artículo Estratégico"
              : "kigaldev.com · Recurso Técnico e IA"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold">
          {pubDate && <span>{pubDate}</span>}
          <span>~{readingMinutes} min lectura</span>
          <span
            className={`px-2 py-0.5 rounded-full ${
              wordCount >= 500
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-200 text-amber-950"
            }`}
          >
            {wordCount} palabras
          </span>
        </div>
      </div>

      {/* Article Canvas */}
      <div className="p-6 sm:p-8 max-h-[640px] overflow-y-auto space-y-5">
        {coverImageUrl && (
          <img
            src={coverImageUrl}
            alt={title}
            className="w-full rounded-xl border border-slate-200 object-cover aspect-video"
          />
        )}

        <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight leading-tight">
          {title || "Título del artículo"}
        </h1>

        {answerFirst && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-800">
              <Sparkles className="w-3.5 h-3.5" /> En resumen (Respuesta directa AEO)
            </span>
            <p className="text-sm font-medium text-slate-800 leading-relaxed">
              {answerFirst}
            </p>
          </div>
        )}

        <div className="space-y-4">{renderBlocks()}</div>

        {ctaUrl && (
          <div
            className={`mt-6 rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isStrategic
                ? "bg-slate-950 text-white border-amber-400/50"
                : "bg-slate-900 text-white border-cyan-400/50"
            }`}
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Siguiente paso recomendado
              </p>
              <p className="text-sm font-bold text-white mt-0.5">
                {ctaLabel || "Ver servicio relacionado"}
              </p>
            </div>
            <a
              href={ctaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs no-underline shrink-0"
            >
              <span>Abrir servicio</span>
              {ctaUrl.startsWith("http") ? (
                <ExternalLink className="w-3.5 h-3.5" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" />
              )}
            </a>
          </div>
        )}
      </div>
    </article>
  );
}
