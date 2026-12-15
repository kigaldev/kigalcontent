"use client";

import React from "react";
import { CheckCircle2, Circle, ExternalLink, Link2 } from "lucide-react";
import { toSafeHttpUrl } from "@/lib/urlSafety";
import type { CampaignStepId, PublishedChannelStatus } from "@/types/engine";

interface StepPublishTrackerProps {
  stepId: CampaignStepId;
  stepNum: number;
  stepTitle: string;
  status?: PublishedChannelStatus;
  suggestedUrl?: string;
  saving?: boolean;
  onUpdate: (next: PublishedChannelStatus) => void;
}

export function StepPublishTracker({
  stepNum,
  stepTitle,
  status,
  suggestedUrl = "",
  saving = false,
  onUpdate,
}: StepPublishTrackerProps) {
  const isPublished = Boolean(status?.published);
  const currentUrl = status?.published_url ?? "";
  const safeOpenUrl = toSafeHttpUrl(currentUrl || suggestedUrl);

  const handleTogglePublished = () => {
    const nextPublished = !isPublished;
    onUpdate({
      published: nextPublished,
      published_url: currentUrl || (nextPublished ? suggestedUrl : ""),
      published_at: nextPublished
        ? status?.published_at || new Date().toISOString()
        : null,
      notes: status?.notes || "",
    });
  };

  return (
    <div
      className={`rounded-2xl border px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition ${
        isPublished
          ? "border-emerald-500/45 bg-emerald-950/20"
          : "border-slate-700/80 bg-slate-900/75"
      }`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={handleTogglePublished}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            isPublished
              ? "border-emerald-400 bg-emerald-500 text-slate-950"
              : "border-slate-600 bg-[#050811] text-slate-200 hover:border-emerald-400/60"
          }`}
        >
          {isPublished ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <Circle className="w-4 h-4 text-slate-400" />
          )}
          <span>
            {isPublished
              ? `Publicado · Paso ${stepNum} (${stepTitle})`
              : `Marcar Paso ${stepNum} (${stepTitle}) como publicado`}
          </span>
        </button>

        {isPublished && status?.published_at && (
          <span className="text-[11px] font-medium text-emerald-300">
            El{" "}
            {new Date(status.published_at).toLocaleDateString("es-ES", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </span>
        )}
      </div>

      <div className="flex flex-1 max-w-xl items-center gap-2">
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            value={currentUrl}
            onChange={(e) =>
              onUpdate({
                published: isPublished,
                published_url: e.target.value,
                published_at: status?.published_at ?? null,
                notes: status?.notes || "",
              })
            }
            placeholder={
              suggestedUrl
                ? `URL publicada (ej: ${suggestedUrl})`
                : "Pega la URL donde se publicó (opcional)"
            }
            className="w-full rounded-xl bg-[#050811] border border-slate-700 pl-8 pr-3 py-2 text-xs font-mono text-cyan-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />
        </div>
        {safeOpenUrl && (
          <a
            href={safeOpenUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-700 bg-[#050811] hover:border-cyan-400 text-xs font-bold text-slate-200 shrink-0"
            title="Abrir enlace publicado"
          >
            <ExternalLink className="w-3.5 h-3.5 text-cyan-300" />
            Abrir
          </a>
        )}
      </div>
    </div>
  );
}
