"use client";

import React, {
  useCallback,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import dynamic from "next/dynamic";
import { CalendarPlus, HelpCircle, Plus } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useEngineStore, type PublishingSubTab } from "@/store/useEngineStore";
import type {
  BestTimeHeatmapResponse,
  PublishingCalendarResponse,
  SocialPost,
} from "@/types/engine";
import type { ComposerPublishMode } from "@/components/publishing/MetricoolPostComposerModal";
import { AstryxButton } from "@/components/ui/AstryxPrimitives";

const KigalChatDMAutomationHub = dynamic(
  () =>
    import("@/components/KigalChatDMAutomationHub").then(
      (m) => m.KigalChatDMAutomationHub
    ),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[360px] rounded-2xl border border-white/10 bg-white/[0.03] animate-pulse" />
    ),
  }
);

const MetricoolCalendarView = dynamic(
  () =>
    import("@/components/publishing/MetricoolCalendarView").then(
      (m) => m.MetricoolCalendarView
    ),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[420px] rounded-2xl border border-white/10 bg-white/[0.03] animate-pulse" />
    ),
  }
);

const MetricoolPostComposerModal = dynamic(
  () =>
    import("@/components/publishing/MetricoolPostComposerModal").then(
      (m) => m.MetricoolPostComposerModal
    ),
  { ssr: false }
);

interface PublishingAndHitlViewProps {
  onRefresh: () => Promise<void>;
}

const SUB_TABS: Array<{
  id: PublishingSubTab;
  label: string;
  shortLabel: string;
}> = [
  {
    id: "planner",
    label: "1. 📅 Planificador Editorial",
    shortLabel: "1. 📅 Planificador",
  },
  {
    id: "hitl-audit",
    label: "2. 🛡️ Historial y Auditoría",
    shortLabel: "2. 🛡️ Historial",
  },
];

export function PublishingAndHitlView({ onRefresh }: PublishingAndHitlViewProps) {
  const {
    selectedDetail,
    selectedProjectId,
    creatorProfile,
    auditLogs,
    publishingSubTab,
    setPublishingSubTab,
  } = useEngineStore(
    useShallow((s) => ({
      selectedDetail: s.selectedDetail,
      selectedProjectId: s.selectedProjectId,
      creatorProfile: s.creatorProfile,
      auditLogs: s.auditLogs,
      publishingSubTab: s.publishingSubTab,
      setPublishingSubTab: s.setPublishingSubTab,
    }))
  );

  const auditCaptionId = useId();
  const tabBaseId = useId();
  const subTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeSubTab = publishingSubTab;
  const setActiveSubTab = setPublishingSubTab;
  const [showTips, setShowTips] = useState(false);

  // Metricool Composer Modal + Calendar Sync State
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerOpts, setComposerOpts] = useState<{
    initialDate?: string;
    initialTime?: string;
    editingPost?: SocialPost | null;
    initialPublishMode?: ComposerPublishMode;
  }>({});
  const [calendarRefreshTick, setCalendarRefreshTick] = useState(0);
  const [calendarContext, setCalendarContext] = useState<{
    timezone: string;
    connectedChannels?: PublishingCalendarResponse["connected_channels"];
    heatmap: BestTimeHeatmapResponse | null;
  }>({
    timezone: "Europe/Madrid",
    connectedChannels: undefined,
    heatmap: null,
  });

  const handleCalendarContextSync = useCallback(
    (ctx: {
      timezone: string;
      connectedChannels: PublishingCalendarResponse["connected_channels"];
      heatmap: BestTimeHeatmapResponse | null;
    }) => {
      setCalendarContext(ctx);
    },
    []
  );

  const handleOpenComposer = useCallback(
    (opts: {
      initialDate?: string;
      initialTime?: string;
      editingPost?: SocialPost | null;
      initialPublishMode?: ComposerPublishMode;
    }) => {
      setComposerOpts(opts);
      setComposerOpen(true);
    },
    []
  );

  const handleSubTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex = index;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % SUB_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + SUB_TABS.length) % SUB_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = SUB_TABS.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const nextTab = SUB_TABS[nextIndex];
    setActiveSubTab(nextTab.id);
    subTabRefs.current[nextIndex]?.focus();
    subTabRefs.current[nextIndex]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  };

  const isStandaloneKigalChat = activeSubTab === "kigalchat-dm";

  return (
    <div className="space-y-5">
      {!isStandaloneKigalChat && (
        <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-tight">
                Distribución y Publicación
              </h2>
              {selectedDetail?.project ? (
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-mono text-[11px] font-semibold">
                  {selectedDetail.project.asset_code}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300 font-mono text-[11px] font-medium">
                  Planificador &amp; Historial
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Un único flujo: organiza tu calendario editorial, edita cada publicación en el Compositor y revisa el historial.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTips((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 hover:text-white text-xs font-medium backdrop-blur-md transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
              <span>{showTips ? "Ocultar Reglas" : "Ver Reglas por Red Social"}</span>
            </button>

            <AstryxButton
              variant="primary"
              size="md"
              icon={<Plus className="w-4 h-4" />}
              label="Nueva Publicación"
              onClick={() => handleOpenComposer({})}
            />
          </div>
        </div>
      )}

      {!isStandaloneKigalChat && showTips && (
        <div className="rounded-2xl border border-cyan-400/25 bg-cyan-950/20 backdrop-blur-md p-4 text-xs text-slate-200 space-y-2">
          <div className="font-bold text-cyan-300 text-sm flex items-center gap-2">
            💡 Reglas nativas por red social
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="bg-[var(--kc-panel)] border border-[var(--kc-border)] rounded-lg p-3">
              <strong className="text-white block mb-1">YouTube:</strong>
              Títulos de menos de 60 caracteres para que no se corten en móvil + marcas de tiempo.
            </div>
            <div className="bg-[var(--kc-panel)] border border-[var(--kc-border)] rounded-lg p-3">
              <strong className="text-white block mb-1">Instagram:</strong>
              Gancho en los primeros 120 caracteres antes de &quot;...más&quot; + 3 a 5 hashtags.
            </div>
            <div className="bg-[var(--kc-panel)] border border-[var(--kc-border)] rounded-lg p-3">
              <strong className="text-white block mb-1">TikTok:</strong>
              Palabras clave en los primeros 100 caracteres + pregunta para abrir debate.
            </div>
            <div className="bg-[var(--kc-panel)] border border-[var(--kc-border)] rounded-lg p-3">
              <strong className="text-white block mb-1">LinkedIn:</strong>
              Sin enlaces en el texto principal (reduce alcance ~60%). Enlace en el 1er comentario.
            </div>
          </div>
        </div>
      )}

      {!isStandaloneKigalChat && (
        <div className="nle-panel px-2 sm:px-3 pt-1">
          <div
            role="tablist"
            aria-label="Subsecciones de Planificador e Historial"
            className="flex items-center gap-1 sm:gap-2"
          >
            {SUB_TABS.map((tab, index) => {
              const isSelected = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    subTabRefs.current[index] = el;
                  }}
                  id={`${tabBaseId}-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => {
                    setActiveSubTab(tab.id);
                    subTabRefs.current[index]?.scrollIntoView({
                      block: "nearest",
                      inline: "nearest",
                    });
                  }}
                  onKeyDown={(e) => handleSubTabKeyDown(e, index)}
                  className={`inline-flex items-center gap-2 px-3 py-3 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                    isSelected
                      ? "text-cyan-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span className="hidden xl:inline">{tab.label}</span>
                  <span className="xl:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Planificador Editorial (fuente única de edición, programación y publicación) */}
      {activeSubTab === "planner" && (
        <div
          role="tabpanel"
          id={`${tabBaseId}-panel-planner`}
          aria-labelledby={`${tabBaseId}-tab-planner`}
        >
          <MetricoolCalendarView
            creatorProfile={creatorProfile}
            activeProject={selectedDetail}
            onOpenComposer={handleOpenComposer}
            refreshTrigger={calendarRefreshTick}
            onContextSync={handleCalendarContextSync}
          />
        </div>
      )}

      {/* KigalChat Auto-DM (acceso directo desde menú lateral) */}
      {activeSubTab === "kigalchat-dm" && (
        <div
          role="tabpanel"
          id={`${tabBaseId}-panel-kigalchat-dm`}
          aria-labelledby={`${tabBaseId}-tab-kigalchat-dm`}
        >
          <div className="space-y-4">
            <KigalChatDMAutomationHub />
          </div>
        </div>
      )}

      {/* Historial y Auditoría */}
      {activeSubTab === "hitl-audit" && (
        <div
          role="tabpanel"
          id={`${tabBaseId}-panel-hitl-audit`}
          aria-labelledby={`${tabBaseId}-tab-hitl-audit`}
        >
          <div className="space-y-6">
            <div className="nle-panel p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <strong className="text-white block text-sm mb-0.5">
                  Publicación unificada en el Planificador Editorial
                </strong>
                Para editar textos, subir imágenes o publicar ahora / programar, abre el Compositor desde el Planificador.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AstryxButton
                  variant="secondary"
                  size="sm"
                  label="Ir al Planificador"
                  onClick={() => setActiveSubTab("planner")}
                />
                <AstryxButton
                  variant="primary"
                  size="sm"
                  icon={<CalendarPlus className="w-3.5 h-3.5" />}
                  label="Abrir Compositor"
                  onClick={() => handleOpenComposer({})}
                />
              </div>
            </div>

            <div className="nle-panel p-5 space-y-3">
              <h3 id={auditCaptionId} className="text-sm font-semibold text-slate-200">
                Historial de Publicaciones y Acciones Registradas
              </h3>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={auditCaptionId}
                className="table-wrapper bg-[var(--kc-canvas)]/70"
              >
                <table>
                  <caption className="sr-only">
                    Historial de publicaciones y acciones registradas
                  </caption>
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-400">
                      <th className="p-3 border-b border-[var(--kc-border)]">
                        Acción realizada
                      </th>
                      <th className="p-3 border-b border-[var(--kc-border)]">
                        Usuario / Sistema
                      </th>
                      <th className="p-3 border-b border-[var(--kc-border)]">
                        Estado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--kc-border)] text-xs">
                    {auditLogs.slice(0, 15).map((log) => (
                      <tr key={log.id}>
                        <th className="p-3 text-slate-200 font-semibold text-left">
                          {log.action_type}
                        </th>
                        <td data-label="Usuario" className="p-3 text-slate-300">
                          {log.agent_or_user_id}
                        </td>
                        <td data-label="Estado" className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                              log.operation_status === "FAILED"
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {log.operation_status === "FAILED"
                              ? "Error"
                              : "Completado"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {composerOpen && (
        <MetricoolPostComposerModal
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          onSaved={async () => {
            setCalendarRefreshTick((t) => t + 1);
            await onRefresh();
          }}
          initialDate={composerOpts.initialDate}
          initialTime={composerOpts.initialTime}
          editingPost={composerOpts.editingPost}
          initialPublishMode={composerOpts.initialPublishMode}
          timezone={calendarContext.timezone}
          connectedChannels={calendarContext.connectedChannels}
          creatorProfile={creatorProfile}
          activeProjectId={selectedProjectId}
          heatmap={calendarContext.heatmap}
        />
      )}
    </div>
  );
}
