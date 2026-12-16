"use client";

import React, { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MousePointerClick,
  PenLine,
  Plug,
  RefreshCw,
  Rocket,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { toSafeHttpUrl } from "@/lib/urlSafety";
import { useEngineStore } from "@/store/useEngineStore";

interface ClosedLoopAnalyticsViewProps {
  onRefresh: () => Promise<void>;
}

const STEP_BADGE_LABELS: Record<string, string> = {
  article: "Web",
  linkedin: "LinkedIn",
  reels: "Reels",
  carousel: "Carrusel",
  email: "Email",
  stories: "Stories",
  gmb: "Google Maps",
  twitter: "X",
};

export function ClosedLoopAnalyticsView({
  onRefresh,
}: ClosedLoopAnalyticsViewProps) {
  const {
    analytics,
    backendOnline,
    setActiveTab,
    setConnectionsSubTab,
    setSelectedProjectId,
    showToast,
  } = useEngineStore(
    useShallow((s) => ({
      analytics: s.analytics,
      backendOnline: s.backendOnline,
      setActiveTab: s.setActiveTab,
      setConnectionsSubTab: s.setConnectionsSubTab,
      setSelectedProjectId: s.setSelectedProjectId,
      showToast: s.showToast,
    }))
  );

  const [windowType, setWindowType] = useState<"24h" | "7d" | "30d">("7d");
  const [syncing, setSyncing] = useState(false);
  const [syncWarnings, setSyncWarnings] = useState<string[]>([]);
  const [postFilter, setPostFilter] = useState<"all" | "with_metrics" | "needs_action">("all");
  const [editingPostKey, setEditingPostKey] = useState<string | null>(null);
  const [editingLinkKey, setEditingLinkKey] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState("");
  const [savingLink, setSavingLink] = useState(false);
  const [manualViews, setManualViews] = useState(0);
  const [manualClicks, setManualClicks] = useState(0);
  const [manualLikes, setManualLikes] = useState(0);
  const [manualComments, setManualComments] = useState(0);
  const [manualShares, setManualShares] = useState(0);
  const [manualLeads, setManualLeads] = useState(0);
  const [savingManual, setSavingManual] = useState(false);
  const [cloningTitle, setCloningTitle] = useState<string | null>(null);

  const publishedPosts = useMemo(() => analytics?.published_posts ?? [], [analytics?.published_posts]);
  const filteredPublishedPosts = useMemo(() => {
    if (postFilter === "with_metrics") {
      return publishedPosts.filter((p) => p.has_metrics);
    }
    if (postFilter === "needs_action") {
      return publishedPosts.filter(
        (p) => p.missing_url || !p.canonical_url || !p.can_auto_fetch_metrics
      );
    }
    return publishedPosts;
  }, [publishedPosts, postFilter]);
  const withMetricsCount = useMemo(
    () => publishedPosts.filter((p) => p.has_metrics).length,
    [publishedPosts]
  );
  const needsActionCount = useMemo(
    () =>
      publishedPosts.filter(
        (p) => p.missing_url || !p.canonical_url || !p.can_auto_fetch_metrics
      ).length,
    [publishedPosts]
  );
  const campaignSummaries = useMemo(
    () => analytics?.campaign_summaries ?? [],
    [analytics?.campaign_summaries]
  );
  const channelConnections = useMemo(
    () => analytics?.channel_connections ?? [],
    [analytics?.channel_connections]
  );
  const learnedRules = useMemo(() => analytics?.learned_rules ?? [], [analytics?.learned_rules]);

  const totals = useMemo(() => {
    const totalViews = publishedPosts.reduce((acc, p) => acc + (p.view_count || 0), 0);
    const totalClicks = publishedPosts.reduce((acc, p) => acc + (p.web_clicks || 0), 0);
    const totalInteractions = publishedPosts.reduce(
      (acc, p) => acc + (p.likes || 0) + (p.comments || 0) + (p.shares || 0),
      0
    );
    const totalLeads = publishedPosts.reduce((acc, p) => acc + (p.leads || 0), 0);
    return { totalViews, totalClicks, totalInteractions, totalLeads };
  }, [publishedPosts]);

  const channelBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { channel: string; count: number; views: number; clicks: number; interactions: number; leads: number }
    >();
    for (const item of publishedPosts) {
      const prev = map.get(item.channel) ?? {
        channel: item.channel,
        count: 0,
        views: 0,
        clicks: 0,
        interactions: 0,
        leads: 0,
      };
      prev.count += 1;
      prev.views += item.view_count || 0;
      prev.clicks += item.web_clicks || 0;
      prev.interactions += (item.likes || 0) + (item.comments || 0) + (item.shares || 0);
      prev.leads += item.leads || 0;
      map.set(item.channel, prev);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.leads * 100 + b.clicks * 10 + b.views - (a.leads * 100 + a.clicks * 10 + a.views)
    );
  }, [publishedPosts]);

  const handleSyncNetworks = async () => {
    if (!backendOnline) {
      showToast("info", "Conecta el backend para sincronizar métricas.");
      return;
    }
    setSyncing(true);
    setSyncWarnings([]);
    try {
      const res = await apiClient.syncAnalytics();
      setSyncWarnings(res.warnings ?? []);
      await onRefresh();
      if (res.synced_count > 0) {
        showToast("success", `Sincronizadas métricas reales de ${res.synced_count} publicación(es).`);
      } else {
        showToast("info", "Sin métricas nuevas automáticas; puedes anotar los datos reales en 1 clic.");
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error sincronizando métricas");
    } finally {
      setSyncing(false);
    }
  };

  type PublishedPostItem = NonNullable<typeof analytics>["published_posts"] extends Array<infer T> | undefined
    ? T
    : never;

  const openManualEditor = (item: PublishedPostItem, key: string) => {
    setEditingPostKey(key);
    setManualViews(item.view_count || 0);
    setManualClicks(item.web_clicks || 0);
    setManualLikes(item.likes || 0);
    setManualComments(item.comments || 0);
    setManualShares(item.shares || 0);
    setManualLeads(item.leads || 0);
  };

  const handleSaveManualMetrics = async (item: PublishedPostItem) => {
    setSavingManual(true);
    try {
      await apiClient.recordManualAnalyticsSnapshot({
        project_id: item.project_id,
        social_post_id: item.post_id,
        channel: item.channel,
        canonical_url: item.canonical_url,
        window_type: windowType,
        view_count: manualViews,
        web_clicks: manualClicks,
        likes: manualLikes,
        comments: manualComments,
        shares: manualShares,
        leads: manualLeads,
      });
      setEditingPostKey(null);
      await onRefresh();
      showToast("success", `Métricas guardadas para ${item.channel} (${item.asset_code || item.title}).`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error guardando métricas");
    } finally {
      setSavingManual(false);
    }
  };

  const handleSavePublishedLink = async (item: PublishedPostItem) => {
    setSavingLink(true);
    try {
      await apiClient.updatePublishedLink({
        project_id: item.project_id,
        channel: item.channel,
        post_id: item.post_id,
        canonical_url: linkDraft.trim(),
      });
      setEditingLinkKey(null);
      setLinkDraft("");
      await onRefresh();
      showToast("success", `Enlace guardado para ${item.channel}.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "No se pudo guardar el enlace");
    } finally {
      setSavingLink(false);
    }
  };

  const handleRepeatWinningTopic = async (title: string, targetSite: string) => {
    setCloningTitle(title);
    try {
      const created = await apiClient.createProject({
        working_title: `${title} (Parte 2 / Enfoque ampliado)`,
        context_notes: `Basado en campaña con buenos resultados previos (${targetSite}).`,
        target_duration: "STANDARD_SHORT",
        conversion_goal: "EMAIL_LEAD_CAPTURE",
        tam_classification: "CORE_80",
        impact: 9.0,
        confidence: 8.5,
        ease: 8.5,
        target_platforms: ["LinkedIn", "Instagram", "X"],
      });
      await onRefresh();
      setSelectedProjectId(created.id);
      setActiveTab("campaign-wizard");
      showToast("success", `Nueva campaña «${created.asset_code}» lista en la Fábrica de 8 Pasos.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "No se pudo crear la nueva campaña");
    } finally {
      setCloningTitle(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            Resultados Reales de tus Campañas (Post-Publicación)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Revisa qué artículos, vídeos y publicaciones te traen impresiones, clics a tu web y leads reales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs font-semibold">
            {(["24h", "7d", "30d"] as const).map((win) => (
              <button
                key={win}
                type="button"
                onClick={() => setWindowType(win)}
                className={`px-3 py-1 rounded-md transition ${
                  windowType === win
                    ? "bg-cyan-500 text-slate-950 font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {win === "24h" ? "24h" : win === "7d" ? "7 días" : "30 días"}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={syncing || !backendOnline}
            onClick={() => void handleSyncNetworks()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition"
          >
            {syncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{syncing ? "Sincronizando..." : "Sincronizar Redes"}</span>
          </button>
        </div>
      </div>

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-400">Campañas y Canales Publicados</span>
          <div className="text-2xl font-bold text-white mt-1">
            {campaignSummaries.length} <span className="text-sm font-normal text-slate-400">camp.</span> · {publishedPosts.length} <span className="text-sm font-normal text-slate-400">canales</span>
          </div>
          <span className="text-[11px] text-emerald-300 font-semibold mt-1 inline-block">
            Marcados desde los 8 Pasos o API
          </span>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-400">Impresiones / Visitas</span>
          <div className="text-2xl font-bold text-cyan-300 mt-1">
            {totals.totalViews.toLocaleString()}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">
            Suma total registrada
          </span>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-400 flex items-center gap-1">
            <MousePointerClick className="w-3.5 h-3.5 text-amber-300" />
            Clics a la Web y Leads
          </span>
          <div className="text-2xl font-bold text-amber-300 mt-1">
            {totals.totalClicks.toLocaleString()} <span className="text-sm font-normal text-slate-400">clics</span> · {totals.totalLeads.toLocaleString()} <span className="text-sm font-normal text-emerald-300">leads</span>
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">
            Tráfico e interés directo
          </span>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <span className="text-xs text-slate-400">Interacciones Totales</span>
          <div className="text-2xl font-bold text-emerald-300 mt-1">
            {totals.totalInteractions.toLocaleString()}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 inline-block">
            Likes + comentarios + guardados
          </span>
        </div>
      </div>

      {/* Sync warnings if any */}
      {syncWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-3.5 space-y-1.5">
          <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Aviso de APIs al sincronizar
          </div>
          {syncWarnings.map((w, idx) => (
            <p key={idx} className="text-xs text-amber-100/90 leading-relaxed">
              {w}
            </p>
          ))}
        </div>
      )}

      {/* Section 1: Campaign-Level Summaries */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" />
              Rendimiento por Campaña (8 Pasos)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Campañas que ya tienen al menos un canal marcado como publicado.
            </p>
          </div>
        </div>

        {campaignSummaries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-300">
              Aún no has marcado ninguna campaña como publicada.
            </p>
            <p className="text-[11px] text-slate-500">
              Cuando publiques un artículo o post, marca &ldquo;Marcar como publicado&rdquo; al pie de cada paso en la Fábrica de 8 Pasos.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("campaign-wizard")}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition"
            >
              Ir a la Fábrica de 8 Pasos
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {campaignSummaries.map((camp) => {
              const safeArticleUrl = toSafeHttpUrl(camp.article_url);
              return (
                <div
                  key={camp.project_id}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[11px] font-bold">
                        {camp.asset_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          camp.target_site === "kikegallego"
                            ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                            : camp.target_site === "both"
                              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                              : "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
                        }`}
                      >
                        {camp.target_site === "kikegallego"
                          ? "kikegallego.com"
                          : camp.target_site === "both"
                            ? "Ambas webs"
                            : "kigaldev.com"}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-300">
                        {camp.published_steps_count}/8 canales publicados
                      </span>
                      {safeArticleUrl && (
                        <a
                          href={safeArticleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                        >
                          Ver artículo <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <p className="text-sm font-bold text-white truncate">{camp.title}</p>

                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(STEP_BADGE_LABELS).map(([stepId, label]) => {
                        const isPub = Boolean(
                          camp.published_channels?.[stepId as keyof typeof camp.published_channels]?.published
                        );
                        return (
                          <span
                            key={stepId}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              isPub
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                                : "border-slate-800 bg-slate-900 text-slate-500"
                            }`}
                          >
                            {isPub ? "✓ " : ""}{label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="flex items-center gap-4 text-xs">
                      <div className="text-center">
                        <div className="font-bold text-white">{camp.total_views.toLocaleString()}</div>
                        <div className="text-[10px] text-slate-500">Visitas</div>
                      </div>
                      <div className="text-center">
                        <div className="font-bold text-amber-300">{camp.total_clicks.toLocaleString()}</div>
                        <div className="text-[10px] text-slate-500">Clics Web</div>
                      </div>
                      <div className="text-center">
                        <div className="font-bold text-cyan-300">{camp.total_interactions.toLocaleString()}</div>
                        <div className="text-[10px] text-slate-500">Interacc.</div>
                      </div>
                      <div className="text-center">
                        <div className="font-bold text-emerald-300">{camp.total_leads.toLocaleString()}</div>
                        <div className="text-[10px] text-slate-500">Leads</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProjectId(camp.project_id);
                          setActiveTab("campaign-wizard");
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400 text-[11px] font-bold text-slate-200"
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        disabled={cloningTitle === camp.title}
                        onClick={() => void handleRepeatWinningTopic(camp.title, camp.target_site)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold transition disabled:opacity-50"
                      >
                        <Rocket className="w-3 h-3" />
                        {cloningTitle === camp.title ? "Creando..." : "Repetir enfoque"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Channel Breakdown + Published Posts Detail */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Publicaciones Confirmadas y Registro de Métricas ({publishedPosts.length})
            </h3>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                { id: "all" as const, label: `Todas (${publishedPosts.length})` },
                { id: "with_metrics" as const, label: `Con datos (${withMetricsCount})` },
                { id: "needs_action" as const, label: `Sin enlace o API (${needsActionCount})` },
              ].map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setPostFilter(flt.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    postFilter === flt.id
                      ? "bg-cyan-500 text-slate-950"
                      : "bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>
          </div>

          {filteredPublishedPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-xs text-slate-500 text-center">
              {publishedPosts.length === 0
                ? "Sin publicaciones registradas todavía. Marca canales como publicados en la Fábrica de 8 Pasos para empezar a medirlos aquí."
                : "No hay publicaciones en este filtro."}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPublishedPosts.map((item, idx) => {
                const key = item.post_id ?? `${item.project_id}-${item.channel}-${idx}`;
                const isEditing = editingPostKey === key;
                const isEditingLink = editingLinkKey === key;
                const safeItemUrl = toSafeHttpUrl(item.canonical_url);
                const safeToolUrl = toSafeHttpUrl(item.results_tool_url);
                const missingUrl = Boolean(item.missing_url ?? !item.canonical_url);
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-400/30">
                            {item.channel}
                          </span>
                          {item.asset_code && (
                            <span className="text-[11px] font-mono text-cyan-300 font-semibold">
                              {item.asset_code}
                            </span>
                          )}
                          {item.can_auto_fetch_metrics ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              ✓ API conectada
                            </span>
                          ) : (
                            <span
                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-200 border border-amber-500/30"
                              title="Este canal no extrae métricas automáticamente; puedes abrir su herramienta o anotarlas aquí"
                            >
                              ⚠ Sin extracción auto
                            </span>
                          )}
                          {missingUrl && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-500/15 text-orange-200 border border-orange-500/30">
                              ⚠ Falta enlace
                            </span>
                          )}
                          {item.published_at && (
                            <span className="text-[11px] text-slate-500">
                              {new Date(item.published_at).toLocaleDateString("es-ES", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          {item.title}
                        </div>

                        {/* Link & Tool Action Strip */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                          {safeItemUrl && (
                            <a
                              href={safeItemUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 underline"
                            >
                              Ver publicación <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingLink) {
                                setEditingLinkKey(null);
                              } else {
                                setEditingLinkKey(key);
                                setLinkDraft(item.canonical_url || "");
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold transition ${
                              missingUrl
                                ? "border-orange-400/50 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25"
                                : "border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400"
                            }`}
                          >
                            <Link2 className="w-3 h-3" />
                            <span>{missingUrl ? "Añadir enlace" : "Editar enlace"}</span>
                          </button>
                          {safeToolUrl && (
                            <a
                              href={safeToolUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-700 bg-slate-900 hover:border-cyan-400 text-cyan-200 font-semibold transition"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{item.results_tool_label || "Abrir estadísticas"}</span>
                            </a>
                          )}
                          {!item.platform_connected && item.connect_supported && (
                            <button
                              type="button"
                              onClick={() => {
                                setConnectionsSubTab("social-apis");
                                setActiveTab("connections-apis");
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 font-semibold transition"
                            >
                              <Plug className="w-3 h-3" />
                              <span>Conectar herramienta</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <div className="text-center">
                          <div className="font-bold text-white">{item.view_count.toLocaleString()}</div>
                          <div className="text-[10px] text-slate-500">Vistas</div>
                        </div>
                        <div className="text-center">
                          <div className="font-bold text-amber-300">{(item.web_clicks || 0).toLocaleString()}</div>
                          <div className="text-[10px] text-slate-500">Clics Web</div>
                        </div>
                        <div className="text-center">
                          <div className="font-bold text-cyan-300">
                            {((item.likes || 0) + (item.comments || 0) + (item.shares || 0)).toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-500">Interacc.</div>
                        </div>
                        <div className="text-center">
                          <div className="font-bold text-emerald-300">{(item.leads || 0).toLocaleString()}</div>
                          <div className="text-[10px] text-slate-500">Leads</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingPostKey(null) : openManualEditor(item, key)
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/50 text-slate-200 text-[11px] font-semibold transition"
                        >
                          <PenLine className="w-3 h-3 text-cyan-400" />
                          <span>{isEditing ? "Cerrar" : item.has_metrics ? "Editar" : "Anotar Datos"}</span>
                        </button>
                      </div>
                    </div>

                    {isEditingLink && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2.5 border-t border-slate-800 items-stretch sm:items-center">
                        <input
                          type="url"
                          value={linkDraft}
                          onChange={(e) => setLinkDraft(e.target.value)}
                          placeholder="https://... pega el enlace exacto donde se publicó"
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingLink}
                            onClick={() => void handleSavePublishedLink(item)}
                            className="px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold text-xs transition"
                          >
                            {savingLink ? "Guardando..." : "Guardar enlace"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLinkKey(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-300"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    {isEditing && (
                      <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-2.5 border-t border-slate-800 items-end">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Impresiones</label>
                          <input
                            type="number"
                            min={0}
                            value={manualViews}
                            onChange={(e) => setManualViews(Number(e.target.value))}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Clics Web</label>
                          <input
                            type="number"
                            min={0}
                            value={manualClicks}
                            onChange={(e) => setManualClicks(Number(e.target.value))}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-amber-200"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Likes</label>
                          <input
                            type="number"
                            min={0}
                            value={manualLikes}
                            onChange={(e) => setManualLikes(Number(e.target.value))}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Comentarios</label>
                          <input
                            type="number"
                            min={0}
                            value={manualComments}
                            onChange={(e) => setManualComments(Number(e.target.value))}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Guard./Comp.</label>
                          <input
                            type="number"
                            min={0}
                            value={manualShares}
                            onChange={(e) => setManualShares(Number(e.target.value))}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">Leads</label>
                          <input
                            type="number"
                            min={0}
                            value={manualLeads}
                            onChange={(e) => setManualLeads(Number(e.target.value))}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-emerald-200"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={savingManual}
                          onClick={() => void handleSaveManualMetrics(item)}
                          className="w-full py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition"
                        >
                          {savingManual ? "..." : "Guardar"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Top Channels + API Measurement Status + Learnings */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              Canales que Más Aportan
            </h3>
            {channelBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aquí verás la comparativa entre Web, LinkedIn, Reels, Email, GMB y X cuando anotes los primeros resultados.
              </p>
            ) : (
              <div className="space-y-2">
                {channelBreakdown.map((ch) => (
                  <div
                    key={ch.channel}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">{ch.channel}</p>
                      <p className="text-[11px] text-slate-400">{ch.count} publicación(es)</p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="text-cyan-300 font-bold">{ch.views.toLocaleString()} v.</p>
                      <p className="text-[11px] text-amber-300">
                        {ch.clicks} clics · {ch.leads} leads
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {channelConnections.length > 0 && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Estado de Conexiones para Resultados
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setConnectionsSubTab("social-apis");
                    setActiveTab("connections-apis");
                  }}
                  className="text-[11px] font-bold text-cyan-300 hover:underline"
                >
                  Configurar
                </button>
              </div>
              {channelConnections.map((conn) => (
                <div
                  key={conn.channel}
                  className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
                  title={conn.note}
                >
                  <span className="font-semibold text-white">{conn.channel}</span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                      conn.connected ? "text-emerald-300" : "text-amber-300/80"
                    }`}
                  >
                    {conn.connected ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Conectado
                      </>
                    ) : (
                      "Manual / Configurar"
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}

          {learnedRules.length > 0 && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Brain className="w-4 h-4 text-indigo-400" />
                Aprendizajes Guardados
              </h3>
              {learnedRules.slice(0, 5).map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200 flex items-start gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                  <span>{rule.rule_statement}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
