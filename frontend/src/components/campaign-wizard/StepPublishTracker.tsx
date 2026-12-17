"use client";

import React, { useEffect, useState } from "react";
import {
  Ban,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  Link2,
  Plug,
  Save,
  Wifi,
  WifiOff,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import type { StepPlatformConnectionInfo } from "@/lib/platformConnectionStatus";
import { toSafeHttpUrl } from "@/lib/urlSafety";
import type { ConnectionsSubTab } from "@/store/useEngineStore";
import type { CampaignStepId, PublishedChannelStatus } from "@/types/engine";

interface ExistingMetricsSummary {
  view_count: number;
  web_clicks: number;
  likes: number;
  comments: number;
  shares: number;
  leads: number;
}

interface StepPublishTrackerProps {
  projectId: string;
  stepId: CampaignStepId;
  stepNum: number;
  stepTitle: string;
  analyticsChannelLabel: string;
  status?: PublishedChannelStatus;
  suggestedUrl?: string;
  suggestedSecondaryUrl?: string;
  isDualWebSelected?: boolean;
  saving?: boolean;
  existingMetrics?: ExistingMetricsSummary;
  connectionInfo?: StepPlatformConnectionInfo;
  onOpenConnections?: (subTab?: ConnectionsSubTab) => void;
  onUpdate: (next: PublishedChannelStatus) => void;
  onMetricsSaved?: () => Promise<void>;
}

export function StepPublishTracker({
  projectId,
  stepId,
  stepNum,
  stepTitle,
  analyticsChannelLabel,
  status,
  suggestedUrl = "",
  suggestedSecondaryUrl = "",
  isDualWebSelected = false,
  saving = false,
  existingMetrics,
  connectionInfo,
  onOpenConnections,
  onUpdate,
  onMetricsSaved,
}: StepPublishTrackerProps) {
  const isPublished = Boolean(status?.published);
  const isSkipped = Boolean(!isPublished && status?.skipped);
  const isBothSites = Boolean(
    stepId === "article" &&
      (status?.published_both_sites || isDualWebSelected || status?.secondary_published_url)
  );
  const currentUrl = status?.published_url ?? "";
  const secondaryUrl = status?.secondary_published_url ?? suggestedSecondaryUrl ?? "";
  const safeOpenUrl = toSafeHttpUrl(currentUrl || suggestedUrl);
  const safeOpenSecondaryUrl = toSafeHttpUrl(secondaryUrl);

  const [metricsOpen, setMetricsOpen] = useState(false);
  const [windowType, setWindowType] = useState<"24h" | "7d" | "30d">("7d");
  const [views, setViews] = useState(existingMetrics?.view_count ?? 0);
  const [clicks, setClicks] = useState(existingMetrics?.web_clicks ?? 0);
  const [likes, setLikes] = useState(existingMetrics?.likes ?? 0);
  const [comments, setComments] = useState(existingMetrics?.comments ?? 0);
  const [shares, setShares] = useState(existingMetrics?.shares ?? 0);
  const [leads, setLeads] = useState(existingMetrics?.leads ?? 0);
  const [savingMetrics, setSavingMetrics] = useState(false);
  const [metricsMsg, setMetricsMsg] = useState<string | null>(null);

  useEffect(() => {
    setViews(existingMetrics?.view_count ?? 0);
    setClicks(existingMetrics?.web_clicks ?? 0);
    setLikes(existingMetrics?.likes ?? 0);
    setComments(existingMetrics?.comments ?? 0);
    setShares(existingMetrics?.shares ?? 0);
    setLeads(existingMetrics?.leads ?? 0);
    setMetricsMsg(null);
  }, [
    projectId,
    analyticsChannelLabel,
    existingMetrics?.view_count,
    existingMetrics?.web_clicks,
    existingMetrics?.likes,
    existingMetrics?.comments,
    existingMetrics?.shares,
    existingMetrics?.leads,
  ]);

  const handleTogglePublished = () => {
    const nextPublished = !isPublished;
    onUpdate({
      published: nextPublished,
      skipped: false,
      published_both_sites: Boolean(status?.published_both_sites),
      published_url: currentUrl || (nextPublished ? suggestedUrl : ""),
      secondary_published_url: secondaryUrl,
      published_at: nextPublished
        ? status?.published_at || new Date().toISOString()
        : null,
      notes: status?.notes || "",
    });
  };

  const handleToggleBothSites = () => {
    const nextBoth = !Boolean(status?.published_both_sites);
    onUpdate({
      published: nextBoth ? true : isPublished,
      skipped: false,
      published_both_sites: nextBoth,
      published_url: currentUrl || suggestedUrl,
      secondary_published_url: secondaryUrl,
      published_at:
        nextBoth || isPublished
          ? status?.published_at || new Date().toISOString()
          : null,
      notes: status?.notes || "",
    });
  };

  const handleToggleSkipped = () => {
    const nextSkipped = !isSkipped;
    onUpdate({
      published: false,
      skipped: nextSkipped,
      published_both_sites: false,
      published_url: currentUrl,
      secondary_published_url: secondaryUrl,
      published_at: null,
      notes: status?.notes || "",
    });
  };

  const handleSaveMetrics = async () => {
    if (!projectId) return;
    setSavingMetrics(true);
    setMetricsMsg(null);
    try {
      await apiClient.recordManualAnalyticsSnapshot({
        project_id: projectId,
        channel: analyticsChannelLabel,
        canonical_url: currentUrl || suggestedUrl || null,
        window_type: windowType,
        view_count: views,
        web_clicks: clicks,
        likes,
        comments,
        shares,
        leads,
      });
      setMetricsMsg(`Resultados guardados en "${analyticsChannelLabel}".`);
      if (onMetricsSaved) {
        await onMetricsSaved();
      }
    } catch (err) {
      setMetricsMsg(err instanceof Error ? err.message : "Error al guardar métricas.");
    } finally {
      setSavingMetrics(false);
    }
  };

  const hasSavedMetrics = Boolean(
    existingMetrics &&
      (existingMetrics.view_count > 0 ||
        existingMetrics.web_clicks > 0 ||
        existingMetrics.leads > 0 ||
        existingMetrics.likes > 0)
  );

  return (
    <div
      className={`rounded-2xl border px-4 py-3.5 space-y-3 transition ${
        isPublished
          ? "border-emerald-500/45 bg-emerald-950/20"
          : isSkipped
            ? "border-slate-800 bg-slate-950/60 opacity-85"
            : "border-slate-700/80 bg-slate-900/75"
      }`}
    >
      {/* Platform Connection Indicator Bar */}
      {connectionInfo && (
        <div
          className={`rounded-xl border px-3 py-2 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs ${
            connectionInfo.connected
              ? "border-emerald-500/35 bg-emerald-950/20"
              : "border-amber-500/35 bg-amber-950/15"
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {connectionInfo.connected ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span
                className={`font-bold ${
                  connectionInfo.connected ? "text-emerald-300" : "text-amber-200"
                }`}
              >
                {connectionInfo.statusLabel}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                {connectionInfo.canAutoReadMetrics
                  ? "Lectura API + Registro manual"
                  : "Enlace manual + Acceso directo a herramienta"}
              </span>
            </div>
            <p className="text-[11px] text-slate-300/90 leading-snug">
              {connectionInfo.detailNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {toSafeHttpUrl(connectionInfo.resultsToolUrl) && (
              <a
                href={toSafeHttpUrl(connectionInfo.resultsToolUrl)!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-[#050811] hover:border-cyan-400 text-[11px] font-bold text-cyan-200 transition"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Abrir {connectionInfo.resultsToolLabel}</span>
              </a>
            )}
            {!connectionInfo.connected &&
              connectionInfo.canConfigureInApp &&
              onOpenConnections && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenConnections(connectionInfo.targetConnectionsSubTab || "social-apis")
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-bold text-amber-200 transition"
                >
                  <Plug className="w-3 h-3" />
                  <span>Conectar plataforma</span>
                </button>
              )}
          </div>
        </div>
      )}

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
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
                ? `✓ Publicado · Paso ${stepNum} (${stepTitle})`
                : `Marcar Paso ${stepNum} (${stepTitle}) como publicado`}
            </span>
          </button>

          {stepId === "article" && (
            <button
              type="button"
              disabled={saving}
              onClick={handleToggleBothSites}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                status?.published_both_sites || isDualWebSelected
                  ? "border-cyan-300 bg-cyan-400 text-slate-950"
                  : "border-slate-600 bg-[#050811] text-cyan-200 hover:border-cyan-400"
              }`}
              title="Marca si has publicado el artículo en kikegallego.com y kigaldev.com para guardar ambas URLs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {status?.published_both_sites || isDualWebSelected
                  ? "✓ Publicado en las dos webs"
                  : "Publicado en las dos webs"}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleToggleSkipped}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              isSkipped
                ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                : "border-slate-700 bg-[#050811] text-slate-400 hover:text-slate-200"
            }`}
            title="Marca si en esta campaña decides no utilizar este canal"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{isSkipped ? "Canal omitido" : "No usar este canal"}</span>
          </button>

          {isPublished && status?.published_at && (
            <span className="text-[11px] font-medium text-emerald-300">
              {new Date(status.published_at).toLocaleDateString("es-ES", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </span>
          )}
        </div>

        <div className="flex flex-col flex-1 max-w-2xl gap-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={currentUrl}
                onChange={(e) =>
                  onUpdate({
                    published: isPublished,
                    skipped: isSkipped,
                    published_both_sites: Boolean(status?.published_both_sites || isDualWebSelected),
                    published_url: e.target.value,
                    secondary_published_url: secondaryUrl,
                    published_at: status?.published_at ?? null,
                    notes: status?.notes || "",
                  })
                }
                placeholder={
                  isBothSites
                    ? "URL publicada en kigaldev.com (https://kigaldev.com/recursos/...)"
                    : suggestedUrl
                      ? `URL publicada (ej: ${suggestedUrl})`
                      : "Pega la URL donde lo publicaste (para medir resultados)"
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

          {isBothSites && (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-amber-400/70 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={secondaryUrl}
                  onChange={(e) =>
                    onUpdate({
                      published: isPublished,
                      skipped: isSkipped,
                      published_both_sites: true,
                      published_url: currentUrl,
                      secondary_published_url: e.target.value,
                      published_at: status?.published_at ?? null,
                      notes: status?.notes || "",
                    })
                  }
                  placeholder="URL publicada en kikegallego.com (https://kikegallego.com/guias/...)"
                  className="w-full rounded-xl bg-[#050811] border border-amber-500/40 pl-8 pr-3 py-2 text-xs font-mono text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
              {safeOpenSecondaryUrl && (
                <a
                  href={safeOpenSecondaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-700 bg-[#050811] hover:border-amber-400 text-xs font-bold text-amber-200 shrink-0"
                  title="Abrir enlace en kikegallego.com"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                  Abrir
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Results Measurement Bar when Published */}
      {isPublished && (
        <div className="border-t border-emerald-500/25 pt-2.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <BarChart3 className="w-4 h-4 text-cyan-300" />
              <span className="font-bold text-white">Medición de resultados ({analyticsChannelLabel})</span>
              {hasSavedMetrics ? (
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-emerald-300">
                  {existingMetrics?.view_count ?? 0} vistas · {existingMetrics?.web_clicks ?? 0} clics · {existingMetrics?.leads ?? 0} leads
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Sin métricas registradas todavía
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMetricsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-bold text-cyan-200 transition"
            >
              <span>{metricsOpen ? "Ocultar formulario" : "Registrar / Actualizar Resultados"}</span>
              {metricsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {metricsOpen && (
            <div className="rounded-xl bg-[#050811] border border-slate-800 p-3 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
                {[
                  { label: "Visitas / Impr.", value: views, set: setViews },
                  { label: "Clics Web", value: clicks, set: setClicks },
                  { label: "Likes", value: likes, set: setLikes },
                  { label: "Comentarios", value: comments, set: setComments },
                  { label: "Compartidos", value: shares, set: setShares },
                  { label: "Leads", value: leads, set: setLeads },
                ].map((field) => (
                  <label key={field.label} className="space-y-1 block">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      {field.label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={field.value}
                      onChange={(e) => field.set(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                ))}
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Ventana
                  </span>
                  <select
                    value={windowType}
                    onChange={(e) => setWindowType(e.target.value as "24h" | "7d" | "30d")}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="24h">24 horas</option>
                    <option value="7d">7 días</option>
                    <option value="30d">30 días</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-emerald-300">{metricsMsg || ""}</span>
                <button
                  type="button"
                  disabled={savingMetrics}
                  onClick={() => void handleSaveMetrics()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingMetrics ? "Guardando..." : "Guardar Resultados"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
