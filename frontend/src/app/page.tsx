"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Cpu,
  KeyRound,
  Plug,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import {
  FALLBACK_ANALYTICS,
  FALLBACK_AUDIT_LOGS,
  FALLBACK_CREATOR_PROFILE,
  FALLBACK_PROJECTS,
  buildEmptyProjectDetail,
} from "@/lib/fallbackSeed";
import { HUMAN_STATE_LABELS } from "@/lib/utils";
import {
  useEngineStore,
  type ActiveStudioTab,
  type ConnectionsSubTab,
} from "@/store/useEngineStore";
import { StudioTopBar } from "@/components/navigation/StudioTopBar";
import { StudioNavigationDrawer } from "@/components/navigation/StudioNavigationDrawer";
import type { CreatorModalTab } from "@/components/ProfileBubbleMenu";

function TabGlassSkeleton() {
  return (
    <div
      aria-busy="true"
      className="min-h-[420px] rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md animate-pulse"
    />
  );
}

const CampaignWizardView = dynamic(
  () =>
    import("@/components/campaign-wizard/CampaignWizardView").then(
      (m) => m.CampaignWizardView
    ),
  { ssr: false, loading: () => <TabGlassSkeleton /> }
);
const ClosedLoopAnalyticsView = dynamic(
  () => import("@/components/ClosedLoopAnalyticsView").then((m) => m.ClosedLoopAnalyticsView),
  { ssr: false, loading: () => <TabGlassSkeleton /> }
);
const InspirationBankView = dynamic(
  () => import("@/components/InspirationBankView").then((m) => m.InspirationBankView),
  { ssr: false, loading: () => <TabGlassSkeleton /> }
);
const SocialCredentialsSettings = dynamic(
  () =>
    import("@/components/SocialCredentialsSettings").then(
      (m) => m.SocialCredentialsSettings
    ),
  { ssr: false, loading: () => <TabGlassSkeleton /> }
);
const CreatorProfileModal = dynamic(
  () => import("@/components/CreatorProfileModal").then((m) => m.CreatorProfileModal),
  { ssr: false }
);
const BackendStatusModal = dynamic(
  () => import("@/components/BackendStatusModal").then((m) => m.BackendStatusModal),
  { ssr: false }
);

interface ToolMeta {
  title: string;
  description: string;
  icon: LucideIcon;
}

const TOOL_META: Record<ActiveStudioTab, ToolMeta> = {
  "campaign-wizard": {
    title: "Prompt Engineer Maestro (8 Pasos)",
    description:
      "Estudia tu idea, inyecta contexto y Banco de Inspiración, copia el prompt exacto para Claude Code / Codex en cada canal y mide resultados.",
    icon: Sparkles,
  },
  "inspiration-bank": {
    title: "Banco de Inspiración",
    description: "Guarda Reels, capturas o enlaces de referencia para inyectar su estilo en tus prompts.",
    icon: Sparkles,
  },
  "analytics-rmta": {
    title: "Resultados y Métricas",
    description: "Seguimiento de publicaciones, clics, retención y temas ganadores.",
    icon: BarChart3,
  },
  "connections-apis": {
    title: "Ajustes y Motor IA",
    description: "Modelos IA (Gemini + MiniPC Qwen4/Qwen3), motores visuales y lectura de métricas.",
    icon: Plug,
  },
};

const CONNECTIONS_SECTIONS: Array<{
  id: ConnectionsSubTab;
  label: string;
  icon: LucideIcon;
  activeClass: string;
  idleClass: string;
}> = [
  {
    id: "llm-minipc",
    label: "Motor IA y MiniPC",
    icon: Cpu,
    activeClass:
      "border-2 border-emerald-400 bg-emerald-500/20 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.28)]",
    idleClass:
      "border border-emerald-500/25 bg-emerald-950/25 text-emerald-300/80 hover:border-emerald-400/50 hover:text-white",
  },
  {
    id: "visual-ai",
    label: "Motores Visuales",
    icon: Sparkles,
    activeClass:
      "border-2 border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-100 shadow-[0_0_20px_rgba(217,70,239,0.28)]",
    idleClass:
      "border border-fuchsia-500/25 bg-fuchsia-950/25 text-fuchsia-300/80 hover:border-fuchsia-400/50 hover:text-white",
  },
  {
    id: "social-apis",
    label: "Lectura de Métricas (Opcional)",
    icon: KeyRound,
    activeClass:
      "border-2 border-sky-400 bg-sky-500/20 text-sky-100 shadow-[0_0_20px_rgba(56,189,248,0.28)]",
    idleClass:
      "border border-sky-500/25 bg-sky-950/25 text-sky-300/80 hover:border-sky-400/50 hover:text-white",
  },
];

export default function KigalContentStudioPage() {
  const {
    activeTab,
    connectionsSubTab,
    setActiveTab,
    setConnectionsSubTab,
    setNavDrawerOpen,
    backendOnline,
    setBackendOnline,
    projects,
    setProjects,
    selectedProjectId,
    setSelectedProjectId,
    selectedDetail,
    setSelectedDetail,
    setCreatorProfile,
    setAuditLogs,
    setAnalytics,
    liveEvents,
    pushLiveEvent,
    toastMessage,
    clearToast,
  } = useEngineStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      connectionsSubTab: s.connectionsSubTab,
      setActiveTab: s.setActiveTab,
      setConnectionsSubTab: s.setConnectionsSubTab,
      setNavDrawerOpen: s.setNavDrawerOpen,
      backendOnline: s.backendOnline,
      setBackendOnline: s.setBackendOnline,
      projects: s.projects,
      setProjects: s.setProjects,
      selectedProjectId: s.selectedProjectId,
      setSelectedProjectId: s.setSelectedProjectId,
      selectedDetail: s.selectedDetail,
      setSelectedDetail: s.setSelectedDetail,
      setCreatorProfile: s.setCreatorProfile,
      setAuditLogs: s.setAuditLogs,
      setAnalytics: s.setAnalytics,
      liveEvents: s.liveEvents,
      pushLiveEvent: s.pushLiveEvent,
      toastMessage: s.toastMessage,
      clearToast: s.clearToast,
    }))
  );

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<CreatorModalTab>("general");
  const [isBackendModalOpen, setIsBackendModalOpen] = useState(false);
  const [openManualIdeaSignal, setOpenManualIdeaSignal] = useState(0);

  const isBootstrappingRef = useRef(false);
  const lastFetchedProjectIdRef = useRef<string | null>(null);
  const loadedAnalyticsRef = useRef(false);

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) ?? selectedDetail?.project ?? null;
  const currentToolMeta = TOOL_META[activeTab] ?? TOOL_META["campaign-wizard"];
  const CurrentToolIcon = currentToolMeta.icon;

  const handleOpenProfile = useCallback((tab: CreatorModalTab = "general") => {
    setProfileModalTab(tab);
    setIsProfileModalOpen(true);
  }, []);

  const handleCreateNewIdea = useCallback(() => {
    setNavDrawerOpen(false);
    setActiveTab("campaign-wizard");
    setOpenManualIdeaSignal((n) => n + 1);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [setActiveTab, setNavDrawerOpen]);

  const loadWorkspaceData = useCallback(
    async (explicitProjectId?: string) => {
      if (isBootstrappingRef.current) return;
      isBootstrappingRef.current = true;

      try {
        await apiClient.health();
        setBackendOnline(true);

        const [fetchedProjects, fetchedProfile] = await Promise.all([
          apiClient.listProjects(),
          apiClient.getCreatorProfile(),
        ]);

        setProjects(fetchedProjects);
        setCreatorProfile(fetchedProfile);

        const currentTab = useEngineStore.getState().activeTab;
        if (currentTab === "analytics-rmta" || loadedAnalyticsRef.current) {
          loadedAnalyticsRef.current = true;
          apiClient.getAnalyticsOverview().then(setAnalytics).catch(() => {});
        }

        const storedProjectId =
          typeof window !== "undefined"
            ? window.localStorage.getItem("kigalcontent_selected_project_id")
            : null;
        const candidateId =
          explicitProjectId ??
          useEngineStore.getState().selectedProjectId ??
          storedProjectId;
        const targetId = fetchedProjects.some((p) => p.id === candidateId)
          ? candidateId
          : fetchedProjects[0]?.id;

        if (targetId) {
          const detail = await apiClient.getProjectDetail(targetId);
          lastFetchedProjectIdRef.current = targetId;
          if (targetId !== useEngineStore.getState().selectedProjectId) {
            setSelectedProjectId(targetId);
          }
          setSelectedDetail(detail);
        } else {
          lastFetchedProjectIdRef.current = null;
          setSelectedProjectId(null);
          setSelectedDetail(null);
        }
      } catch {
        setBackendOnline(false);
        const currentProjects = useEngineStore.getState().projects;
        if (currentProjects.length === 0) {
          setProjects(FALLBACK_PROJECTS);
        }
        if (!useEngineStore.getState().creatorProfile) {
          setCreatorProfile(FALLBACK_CREATOR_PROFILE);
        }
        if (useEngineStore.getState().auditLogs.length === 0) {
          setAuditLogs(FALLBACK_AUDIT_LOGS);
        }
        if (!useEngineStore.getState().analytics) {
          setAnalytics(FALLBACK_ANALYTICS);
        }
        const activeId =
          explicitProjectId ??
          useEngineStore.getState().selectedProjectId;
        if (activeId && !useEngineStore.getState().selectedDetail) {
          const matched = currentProjects.find((p) => p.id === activeId);
          if (matched) {
            setSelectedDetail(buildEmptyProjectDetail(matched));
          }
        }
      } finally {
        isBootstrappingRef.current = false;
      }
    },
    [
      setAnalytics,
      setAuditLogs,
      setBackendOnline,
      setCreatorProfile,
      setProjects,
      setSelectedDetail,
      setSelectedProjectId,
    ]
  );

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!backendOnline) return;
    if (activeTab === "analytics-rmta" && !loadedAnalyticsRef.current) {
      loadedAnalyticsRef.current = true;
      apiClient.getAnalyticsOverview().then(setAnalytics).catch(() => {});
    }
  }, [activeTab, backendOnline, setAnalytics]);

  useEffect(() => {
    if (!selectedProjectId) return;
    if (lastFetchedProjectIdRef.current === selectedProjectId) return;
    let cancelled = false;

    async function syncDetail() {
      if (!selectedProjectId) return;
      if (backendOnline) {
        try {
          const detail = await apiClient.getProjectDetail(selectedProjectId);
          if (!cancelled) {
            lastFetchedProjectIdRef.current = selectedProjectId;
            setSelectedDetail(detail);
          }
          return;
        } catch {
          // fallback below
        }
      }
      const matched = useEngineStore
        .getState()
        .projects.find((p) => p.id === selectedProjectId);
      if (matched && !cancelled) {
        setSelectedDetail(buildEmptyProjectDetail(matched));
      }
    }

    void syncDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, backendOnline, setSelectedDetail]);

  useEffect(() => {
    if (!backendOnline || typeof window === "undefined") return;
    const base = apiClient.apiBase;
    if (!base || !/^https?:\/\//i.test(base)) return;
    const wsUrl = base.replace(/^http/i, "ws") + "/ws/events";
    let socket: WebSocket | null = null;

    try {
      socket = new WebSocket(wsUrl);
      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as {
            event?: string;
            timestamp?: string;
            payload?: Record<string, unknown>;
          };
          const eventName = parsed.event ?? "actividad";
          const rawMessage = String(parsed.payload?.message ?? "");
          if (
            eventName === "system" ||
            rawMessage.toLowerCase().includes("subscribed to")
          ) {
            return;
          }

          let summary = "";
          if (eventName === "project_created" && parsed.payload?.working_title) {
            summary = `Nueva idea creada: ${String(parsed.payload.working_title)}`;
          } else if (eventName === "project_deleted" && parsed.payload?.asset_code) {
            summary = `Idea ${String(parsed.payload.asset_code)} eliminada`;
          } else if (parsed.payload?.to_state) {
            const dest = String(parsed.payload.to_state);
            summary = `Proyecto actualizado a ${HUMAN_STATE_LABELS[dest as keyof typeof HUMAN_STATE_LABELS] ?? dest}`;
          } else if (parsed.payload?.working_title) {
            summary = `Actualizado: ${String(parsed.payload.working_title)}`;
          } else if (rawMessage) {
            summary = rawMessage;
          }

          if (!summary) return;

          pushLiveEvent({
            event: eventName,
            timestamp: parsed.timestamp ?? new Date().toISOString(),
            summary,
          });
        } catch {
          // ignore non-json frames
        }
      };
    } catch {
      // ignore ws handshake errors
    }

    return () => {
      socket?.close();
    };
  }, [backendOnline, pushLiveEvent]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      clearToast();
    }, 5500);
    return () => clearTimeout(timer);
  }, [toastMessage, clearToast]);

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      <StudioTopBar
        onRefresh={() => loadWorkspaceData(selectedProjectId ?? undefined)}
        onOpenProfile={handleOpenProfile}
        onOpenBackendModal={() => setIsBackendModalOpen(true)}
        onCreateNewIdea={handleCreateNewIdea}
      />

      <StudioNavigationDrawer
        onOpenProfile={handleOpenProfile}
        onCreateNewIdea={handleCreateNewIdea}
      />

      <main className="mx-auto w-full max-w-[1640px] flex-1 px-4 py-5 sm:px-6 space-y-5">
        {liveEvents.length > 0 && (
          <div className="glass-pill flex items-center gap-2.5 overflow-x-auto rounded-xl px-3.5 py-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300 shrink-0">
              <Activity className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
              En vivo:
            </span>
            {liveEvents.slice(0, 3).map((ev, idx) => (
              <span
                key={`${ev.timestamp}-${idx}`}
                className="inline-flex items-center rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-200 truncate max-w-[280px] shrink-0"
              >
                {ev.summary}
              </span>
            ))}
          </div>
        )}

        {/* Slim Contextual Tool Bar inside secondary tools */}
        {activeTab !== "campaign-wizard" && (
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab("campaign-wizard")}
                className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/40 hover:text-white transition"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>Volver a 8 Pasos</span>
              </button>

              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/15 text-sky-300">
                  <CurrentToolIcon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-white truncate">
                      {currentToolMeta.title}
                    </h2>
                    {activeProject && activeTab !== "connections-apis" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] text-slate-200 max-w-[260px] truncate">
                        <span className="font-mono font-bold text-sky-300">
                          {activeProject.asset_code}
                        </span>
                        <span className="truncate">{activeProject.working_title}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {currentToolMeta.description}
                  </p>
                </div>
              </div>
            </div>

            {activeTab === "connections-apis" && (
              <div
                role="group"
                aria-label="Secciones de Ajustes y Motor IA"
                className="flex flex-wrap items-center gap-2"
              >
                {CONNECTIONS_SECTIONS.map((sec) => {
                  const SIcon = sec.icon;
                  const isSelected = connectionsSubTab === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setConnectionsSubTab(sec.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                        isSelected ? sec.activeClass : sec.idleClass
                      }`}
                    >
                      <SIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{sec.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <section aria-label={currentToolMeta.title} className="space-y-6">
          {activeTab === "campaign-wizard" && (
            <CampaignWizardView
              onRefresh={() => loadWorkspaceData(selectedProjectId ?? undefined)}
              onOpenProfile={handleOpenProfile}
              openManualIdeaSignal={openManualIdeaSignal}
            />
          )}
          {activeTab === "inspiration-bank" && (
            <InspirationBankView
              onRefresh={() => loadWorkspaceData(selectedProjectId ?? undefined)}
            />
          )}
          {activeTab === "analytics-rmta" && (
            <ClosedLoopAnalyticsView
              onRefresh={() => loadWorkspaceData(selectedProjectId ?? undefined)}
            />
          )}
          {activeTab === "connections-apis" && <SocialCredentialsSettings />}
        </section>
      </main>

      {isProfileModalOpen && (
        <CreatorProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          initialTab={profileModalTab}
        />
      )}

      {isBackendModalOpen && (
        <BackendStatusModal
          isOpen={isBackendModalOpen}
          onClose={() => setIsBackendModalOpen(false)}
          onReconnected={() => {
            setIsBackendModalOpen(false);
            void loadWorkspaceData(selectedProjectId ?? undefined);
          }}
          backendOnline={backendOnline}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="glass-panel fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-3 p-4 text-sm"
        >
          {toastMessage.type === "error" ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          )}
          <p className="flex-1 text-slate-100 leading-snug">{toastMessage.text}</p>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Cerrar notificación"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
