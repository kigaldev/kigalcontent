"use client";

import { create } from "zustand";
import type {
  AnalyticsOverview,
  AuditLogEntry,
  ContentProject,
  CreatorProfile,
  ProjectDetail,
} from "@/types/engine";

export type ActiveStudioTab =
  | "campaign-wizard"
  | "inspiration-bank"
  | "analytics-rmta"
  | "connections-apis";

export type ConnectionsSubTab = "llm-minipc" | "visual-ai" | "social-apis";

interface EngineState {
  activeTab: ActiveStudioTab;
  connectionsSubTab: ConnectionsSubTab;
  isNavDrawerOpen: boolean;
  backendOnline: boolean;
  projects: ContentProject[];
  selectedProjectId: string | null;
  selectedDetail: ProjectDetail | null;
  creatorProfile: CreatorProfile | null;
  auditLogs: AuditLogEntry[];
  analytics: AnalyticsOverview | null;
  liveEvents: Array<{ event: string; timestamp: string; summary: string }>;
  toastMessage: { type: "success" | "error" | "info"; text: string } | null;

  setActiveTab: (tab: ActiveStudioTab) => void;
  setConnectionsSubTab: (tab: ConnectionsSubTab) => void;
  setNavDrawerOpen: (open: boolean) => void;
  navigateToTool: (
    tab: ActiveStudioTab,
    options?: {
      connectionsSubTab?: ConnectionsSubTab;
    }
  ) => void;
  setBackendOnline: (online: boolean) => void;
  setProjects: (projects: ContentProject[]) => void;
  setSelectedProjectId: (id: string | null) => void;
  setSelectedDetail: (detail: ProjectDetail | null) => void;
  setCreatorProfile: (profile: CreatorProfile) => void;
  setAuditLogs: (logs: AuditLogEntry[]) => void;
  setAnalytics: (analytics: AnalyticsOverview) => void;
  pushLiveEvent: (ev: { event: string; timestamp: string; summary: string }) => void;
  showToast: (type: "success" | "error" | "info", text: string) => void;
  clearToast: () => void;
}

export const useEngineStore = create<EngineState>((set) => ({
  activeTab: "campaign-wizard",
  connectionsSubTab: "llm-minipc",
  isNavDrawerOpen: false,
  backendOnline: false,
  projects: [],
  selectedProjectId: null,
  selectedDetail: null,
  creatorProfile: null,
  auditLogs: [],
  analytics: null,
  liveEvents: [],
  toastMessage: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setConnectionsSubTab: (connectionsSubTab) => set({ connectionsSubTab }),
  setNavDrawerOpen: (isNavDrawerOpen) => set({ isNavDrawerOpen }),
  navigateToTool: (tab, options) =>
    set((state) => ({
      activeTab: tab,
      connectionsSubTab: options?.connectionsSubTab ?? state.connectionsSubTab,
      isNavDrawerOpen: false,
    })),
  setBackendOnline: (backendOnline) => set({ backendOnline }),
  setProjects: (projects) =>
    set((state) => ({
      projects,
      selectedProjectId:
        state.selectedProjectId && projects.some((p) => p.id === state.selectedProjectId)
          ? state.selectedProjectId
          : projects[0]?.id ?? null,
    })),
  setSelectedProjectId: (selectedProjectId) => {
    if (typeof window !== "undefined") {
      try {
        if (selectedProjectId) {
          window.localStorage.setItem("kigalcontent_selected_project_id", selectedProjectId);
        } else {
          window.localStorage.removeItem("kigalcontent_selected_project_id");
        }
      } catch {
        // ignore storage quota / privacy mode errors
      }
    }
    set({ selectedProjectId });
  },
  setSelectedDetail: (selectedDetail) => set({ selectedDetail }),
  setCreatorProfile: (creatorProfile) => set({ creatorProfile }),
  setAuditLogs: (auditLogs) => set({ auditLogs }),
  setAnalytics: (analytics) => set({ analytics }),
  pushLiveEvent: (ev) =>
    set((state) => ({
      liveEvents: [ev, ...state.liveEvents].slice(0, 15),
    })),
  showToast: (type, text) => set({ toastMessage: { type, text } }),
  clearToast: () => set({ toastMessage: null }),
}));
