"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  ArrowRight,
  Bot,
  Briefcase,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Film,
  Instagram,
  Layers,
  Loader2,
  MessageSquare,
  Pencil,
  PlaySquare,
  PlusCircle,
  Radio,
  Send,
  Sparkles,
  Target,
  Trash2,
  Twitter,
  User,
  Video,
  X as CloseIcon,
  Zap,
} from "lucide-react";
import { useEngineStore } from "@/store/useEngineStore";
import { apiClient } from "@/lib/api";
import {
  CONVERSION_GOAL_META,
  DURATION_PRESET_META,
  FSM_COLUMNS,
  HUMAN_STATE_LABELS,
} from "@/lib/utils";
import type {
  ContentFormat,
  ContentProject,
  ConversionGoal,
  DurationPreset,
  FSMState,
  IdeaAIEvaluationResponse,
  IdeaChatMessage,
  IdeaChatRefineResponse,
  ScriptTargetPlatform,
} from "@/types/engine";

interface KanbanPipelineBoardProps {
  onRefresh: () => Promise<void>;
  openCreateFormSignal?: number;
}

const NEXT_STATE_MAP: Partial<Record<FSMState, FSMState>> = {
  CAPTURED: "RESEARCHED_TRIAGED",
  RESEARCHED_TRIAGED: "SCRIPTED_PACKAGED",
  SCRIPTED_PACKAGED: "HITL_PENDING_PRODUCTION",
  HITL_PENDING_PRODUCTION: "PRODUCED_VALIDATED",
  PRODUCED_VALIDATED: "HITL_PENDING_PUBLISH",
  HITL_PENDING_PUBLISH: "PUBLISHED_LIVE",
  PUBLISHED_LIVE: "AUDITED_CLOSED_LOOP",
};

const COLUMN_ACCENT_STYLES: Partial<Record<FSMState, string>> = {
  CAPTURED: "border-slate-500/25",
  RESEARCHED_TRIAGED: "border-sky-400/25",
  SCRIPTED_PACKAGED: "border-cyan-400/30",
  HITL_PENDING_PRODUCTION: "border-amber-400/30",
  PRODUCED_VALIDATED: "border-teal-400/25",
  HITL_PENDING_PUBLISH: "border-rose-400/25",
  PUBLISHED_LIVE: "border-emerald-400/30",
  AUDITED_CLOSED_LOOP: "border-violet-400/25",
};

const COLUMN_DOT_STYLES: Partial<Record<FSMState, string>> = {
  CAPTURED: "bg-slate-400",
  RESEARCHED_TRIAGED: "bg-sky-400",
  SCRIPTED_PACKAGED: "bg-cyan-400",
  HITL_PENDING_PRODUCTION: "bg-amber-400",
  PRODUCED_VALIDATED: "bg-teal-400",
  HITL_PENDING_PUBLISH: "bg-rose-400",
  PUBLISHED_LIVE: "bg-emerald-400",
  AUDITED_CLOSED_LOOP: "bg-violet-400",
};

function getCardStageAction(
  state: FSMState,
  format: ContentFormat
): {
  label: string;
  tab: "script-studio" | "mobile-simulator" | "publishing-hitl" | "analytics-rmta";
  publishingSubTab?: "planner";
} {
  switch (state) {
    case "HITL_PENDING_PRODUCTION":
      return {
        label: format === "TEXT_ONLY" ? "Revisar Borrador" : "Estudio 9:16",
        tab: format === "TEXT_ONLY" ? "script-studio" : "mobile-simulator",
      };
    case "PRODUCED_VALIDATED":
    case "HITL_PENDING_PUBLISH":
      return {
        label: "Programar / Publicar",
        tab: "publishing-hitl",
        publishingSubTab: "planner",
      };
    case "PUBLISHED_LIVE":
    case "AUDITED_CLOSED_LOOP":
      return {
        label: "Ver Resultados",
        tab: "analytics-rmta",
      };
    case "CAPTURED":
    case "RESEARCHED_TRIAGED":
    case "SCRIPTED_PACKAGED":
    default:
      return {
        label: format === "TEXT_ONLY" ? "Ver Borrador" : "Editar Guión",
        tab: "script-studio",
      };
  }
}

const AVAILABLE_PLATFORMS: Array<{
  id: ScriptTargetPlatform;
  label: string;
  shortLabel: string;
  badge: string;
  activeColor: string;
  borderColor: string;
}> = [
  {
    id: "YouTube",
    label: "YouTube",
    shortLabel: "YT",
    badge: "Shorts & 16:9",
    activeColor: "bg-red-600/20 text-red-300 border-red-500/40",
    borderColor: "hover:border-red-500/40",
  },
  {
    id: "Instagram",
    label: "Instagram",
    shortLabel: "IG",
    badge: "Reels & Grid",
    activeColor: "bg-pink-600/20 text-pink-300 border-pink-500/40",
    borderColor: "hover:border-pink-500/40",
  },
  {
    id: "TikTok",
    label: "TikTok",
    shortLabel: "TT",
    badge: "SEO & Loops",
    activeColor: "bg-cyan-600/20 text-cyan-300 border-cyan-500/40",
    borderColor: "hover:border-cyan-500/40",
  },
  {
    id: "LinkedIn",
    label: "LinkedIn",
    shortLabel: "LI",
    badge: "Zero-Link",
    activeColor: "bg-blue-600/20 text-blue-300 border-blue-500/40",
    borderColor: "hover:border-blue-500/40",
  },
  {
    id: "X",
    label: "X (Twitter)",
    shortLabel: "X",
    badge: "Hilos Virales",
    activeColor: "bg-slate-700/40 text-slate-200 border-slate-500/50",
    borderColor: "hover:border-slate-500/40",
  },
];

export function KanbanPipelineBoard({
  onRefresh,
  openCreateFormSignal,
}: KanbanPipelineBoardProps) {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    setCreationGuideOpen,
    navigateToTool,
    showToast,
    backendOnline,
    setProjects,
  } = useEngineStore(
    useShallow((s) => ({
      projects: s.projects,
      selectedProjectId: s.selectedProjectId,
      setSelectedProjectId: s.setSelectedProjectId,
      setCreationGuideOpen: s.setCreationGuideOpen,
      navigateToTool: s.navigateToTool,
      showToast: s.showToast,
      backendOnline: s.backendOnline,
      setProjects: s.setProjects,
    }))
  );

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [radarFilter, setRadarFilter] = useState<"all" | "radar" | "manual">("all");

  useEffect(() => {
    if (openCreateFormSignal && openCreateFormSignal > 0) {
      setShowCreateForm(true);
    }
  }, [openCreateFormSignal]);

  // Idea Form State
  const [title, setTitle] = useState("");
  const [contextNotes, setContextNotes] = useState("");
  const [contentFormat, setContentFormat] = useState<ContentFormat>("TEXT_AND_VIDEO");
  const [selectedPlatforms, setSelectedPlatforms] = useState<ScriptTargetPlatform[]>([
    "YouTube",
    "Instagram",
    "TikTok",
    "LinkedIn",
    "X",
  ]);

  // Copiloto Estratega IA State
  const [showChatCopilot, setShowChatCopilot] = useState(false);
  const [chatMessages, setChatMessages] = useState<IdeaChatMessage[]>([
    {
      role: "assistant",
      content: "¡Hola! Soy tu Copiloto Estratega de Contenido (cargado con Anti-slop, HookLab, Storytelling y psicología de audiencias). Cuéntame qué idea tienes en mente, qué cambio o experiencia quieres compartir, o qué objetivo buscas, y te ayudaré a estructurarla sin frases robóticas ni fórmulas artificiales.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [latestRefinedIdea, setLatestRefinedIdea] = useState<IdeaChatRefineResponse | null>(null);
  const [duration, setDuration] = useState<DurationPreset>("STANDARD_SHORT");
  const [goal, setGoal] = useState<ConversionGoal>("EMAIL_LEAD_CAPTURE");
  const [tam, setTam] = useState<"CORE_80" | "EXPANSION_20">("CORE_80");
  const [impact, setImpact] = useState(8.5);
  const [confidence, setConfidence] = useState(8.0);
  const [ease, setEase] = useState(7.8);
  const [creating, setCreating] = useState(false);

  // AI Evaluation State
  const [evaluatingAI, setEvaluatingAI] = useState(false);
  const [aiEvaluation, setAiEvaluation] = useState<IdeaAIEvaluationResponse | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteProject = async (proj: ContentProject) => {
    setDeletingId(proj.id);
    try {
      if (selectedProjectId === proj.id) {
        setSelectedProjectId(null);
      }
      if (backendOnline) {
        try {
          await apiClient.deleteProject(proj.id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          // If already absent on server (404), still remove from local list cleanly
          if (!msg.toLowerCase().includes("not found") && !msg.includes("404")) {
            throw err;
          }
        }
        setProjects(projects.filter((p) => p.id !== proj.id));
        await onRefresh();
      } else {
        setProjects(projects.filter((p) => p.id !== proj.id));
      }
      setConfirmDeleteId(null);
      showToast("info", `Idea "${proj.asset_code}" eliminada.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error al eliminar la idea");
    } finally {
      setDeletingId(null);
    }
  };

  const MAX_COMPACT_COLUMN_ITEMS = 2;
  const [expandedColumns, setExpandedColumns] = useState<Record<string, boolean>>({});
  const toggleColumnExpanded = (state: string) => {
    setExpandedColumns((prev) => ({ ...prev, [state]: !prev[state] }));
  };

  const liveIce = useMemo(
    () => Math.round(((impact + confidence + ease) / 3) * 10) / 10,
    [impact, confidence, ease]
  );

  const radarCount = useMemo(
    () =>
      projects.filter(
        (p) => p.source_origin === "radar_matutino" || p.source_origin === "n8n_cron"
      ).length,
    [projects]
  );

  const manualCount = useMemo(
    () =>
      projects.filter(
        (p) => p.source_origin !== "radar_matutino" && p.source_origin !== "n8n_cron"
      ).length,
    [projects]
  );

  const kpis = useMemo(() => {
    const inProduction = projects.filter(
      (p) =>
        p.current_state === "SCRIPTED_PACKAGED" ||
        p.current_state === "HITL_PENDING_PRODUCTION"
    ).length;
    const readyToPublish = projects.filter(
      (p) =>
        p.current_state === "PRODUCED_VALIDATED" ||
        p.current_state === "HITL_PENDING_PUBLISH"
    ).length;
    const published = projects.filter(
      (p) =>
        p.current_state === "PUBLISHED_LIVE" ||
        p.current_state === "AUDITED_CLOSED_LOOP"
    ).length;
    return {
      total: projects.length,
      inProduction,
      readyToPublish,
      published,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    if (radarFilter === "radar") {
      return projects.filter(
        (p) => p.source_origin === "radar_matutino" || p.source_origin === "n8n_cron"
      );
    }
    if (radarFilter === "manual") {
      return projects.filter(
        (p) => p.source_origin !== "radar_matutino" && p.source_origin !== "n8n_cron"
      );
    }
    return projects;
  }, [projects, radarFilter]);

  const togglePlatform = (pId: ScriptTargetPlatform) => {
    setSelectedPlatforms((prev) => {
      if (prev.includes(pId)) {
        if (prev.length <= 1) {
          showToast("info", "Debes mantener al menos una plataforma seleccionada.");
          return prev;
        }
        return prev.filter((p) => p !== pId);
      }
      return [...prev, pId];
    });
  };

  const handleSendChatMessage = async (overrideText?: string) => {
    const textToSend = (overrideText ?? chatInput).trim();
    if (!textToSend || chatLoading) return;

    const userMsg: IdeaChatMessage = { role: "user", content: textToSend };
    const updatedMessages = [...chatMessages, userMsg];
    setChatMessages(updatedMessages);
    setChatInput("");
    setChatLoading(true);

    try {
      if (backendOnline) {
        const res = await apiClient.chatRefineIdea({
          messages: updatedMessages,
          current_title: title.trim() || undefined,
          current_context: contextNotes.trim() || undefined,
          target_platforms: selectedPlatforms,
          preferred_format: contentFormat,
        });
        setChatMessages((prev) => [
          ...prev,
          { role: "assistant", content: res.reply },
        ]);
        setLatestRefinedIdea(res);
      } else {
        throw new Error("Backend sin conexión: conecta el backend para usar el Copiloto.");
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Error comunicando con el Copiloto Estratega"
      );
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Ha ocurrido un error al conectar con el motor de IA. Puedes intentar de nuevo o redactar directamente tu idea en el formulario.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleApplyStrategyToForm = (strat: IdeaChatRefineResponse, autoCreate = false) => {
    const sTitle = strat.suggested_title || title || "Nueva Idea Estratégica";
    const sNotes = strat.suggested_context_notes || contextNotes || "";
    const sIce = strat.calculated_ice ?? 8.5;

    setTitle(sTitle);
    setContextNotes(sNotes);
    setContentFormat(strat.suggested_format);
    if (strat.suggested_platforms && strat.suggested_platforms.length > 0) {
      setSelectedPlatforms(strat.suggested_platforms);
    }
    setImpact(sIce);
    setConfidence(Math.min(10, Math.max(1, sIce - 0.3)));
    setEase(Math.min(10, Math.max(1, sIce - 0.5)));
    setTam(strat.tam_recommendation);

    if (autoCreate) {
      void (async () => {
        setCreating(true);
        try {
          if (backendOnline) {
            const created = await apiClient.createProject({
              working_title: sTitle,
              target_duration: duration,
              conversion_goal: goal,
              tam_classification: strat.tam_recommendation,
              impact: sIce,
              confidence: Math.min(10, Math.max(1, sIce - 0.3)),
              ease: Math.min(10, Math.max(1, sIce - 0.5)),
              context_notes: sNotes,
              source_origin: "copiloto_chat",
              target_platforms: strat.suggested_platforms,
              content_format: strat.suggested_format,
            });
            await onRefresh();
            setSelectedProjectId(created.id);
            setShowChatCopilot(false);
            showToast("success", `🚀 Proyecto "${created.working_title}" creado con éxito desde el Copiloto.`);
          } else {
            throw new Error("Backend sin conexión: conecta el backend para crear el proyecto.");
          }
        } catch (e) {
          showToast("error", e instanceof Error ? e.message : "Error creando proyecto");
        } finally {
          setCreating(false);
        }
      })();
    } else {
      setShowChatCopilot(false);
      setShowCreateForm(true);
      showToast(
        "success",
        "✨ Estrategia volcada al formulario. Revisa los datos y haz clic en 'Guardar Idea'."
      );
    }
  };

  const handleAIEvaluate = async () => {
    if (!title.trim()) {
      showToast("info", "Escribe primero un título o concepto de la idea para valorarla.");
      return;
    }
    setEvaluatingAI(true);
    try {
      if (backendOnline) {
        const res = await apiClient.evaluateIdeaWithAI({
          concept_title: title.trim(),
          context_notes: contextNotes.trim() || undefined,
          target_platforms: selectedPlatforms,
        });
        setAiEvaluation(res);
        setImpact(res.impact);
        setConfidence(res.confidence);
        setEase(res.ease);
        setTam(res.tam_classification);
        if (res.suggested_platforms && res.suggested_platforms.length > 0) {
          setSelectedPlatforms(res.suggested_platforms);
        }
        showToast(
          "success",
          `✨ Idea valorada con IA: Prioridad ${res.ice_score}/10 (${res.tam_classification === "CORE_80" ? "Comunidad 80%" : "Expansión 20%"}).`
        );
      } else {
        throw new Error("Backend sin conexión: conecta el backend para valorar la idea con IA.");
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Error al evaluar idea con IA"
      );
    } finally {
      setEvaluatingAI(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      if (backendOnline) {
        const created = await apiClient.createProject({
          working_title: title.trim(),
          target_duration: duration,
          conversion_goal: goal,
          tam_classification: tam,
          impact,
          confidence,
          ease,
          context_notes: contextNotes.trim() || undefined,
          source_origin: "manual",
          target_platforms: selectedPlatforms,
          content_format: contentFormat,
        });
        await onRefresh();
        setSelectedProjectId(created.id);
        showToast(
          "success",
          `Idea "${created.working_title}" guardada con prioridad ${created.ice_score}/10.`
        );
      } else {
        throw new Error("Backend sin conexión: conecta el backend para guardar la idea (no se ha guardado).");
      }
      setTitle("");
      setContextNotes("");
      setAiEvaluation(null);
      setShowCreateForm(false);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error creando idea");
    } finally {
      setCreating(false);
    }
  };

  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const handleAdvanceState = async (proj: ContentProject) => {
    const nextState = NEXT_STATE_MAP[proj.current_state];
    if (!nextState || advancingId === proj.id) return;
    setAdvancingId(proj.id);

    try {
      if (backendOnline) {
        await apiClient.transitionProject(proj.id, {
          target_state: nextState,
          agent_or_user: "Creador",
        });
        await onRefresh();
        showToast("success", `Avanzado a: ${HUMAN_STATE_LABELS[nextState] ?? nextState}`);
      } else {
        setProjects(
          projects.map((p) =>
            p.id === proj.id ? { ...p, current_state: nextState } : p
          )
        );
      }
    } catch (err) {
      await onRefresh();
      showToast("error", err instanceof Error ? err.message : "Error al cambiar de fase");
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Glassy Home Command Strip */}
      <div className="glass-panel p-4 sm:p-5 space-y-4">
        {/* Top Row: Title + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Tablero de Contenido
            </h2>
            <p className="text-xs text-slate-400">
              Gestiona tus ideas de extremo a extremo o sigue la guía paso a paso.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prominent Frosted Sky/Cyan Step-by-Step Guide Trigger */}
            <button
              type="button"
              onClick={() => setCreationGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-400/40 bg-sky-500/15 hover:bg-sky-400/25 text-sky-200 hover:text-white text-xs font-semibold backdrop-blur-md shadow-[0_0_20px_rgba(56,189,248,0.18)] transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-300" />
              <span>Guía Paso a Paso</span>
            </button>

            {/* Primary CTA: + Nueva Idea */}
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition shadow-[0_0_18px_rgba(34,211,238,0.22)]"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{showCreateForm ? "Cerrar Formulario" : "+ Nueva Idea"}</span>
            </button>

            {/* Secondary Glassy Button: Copiloto IA */}
            <button
              type="button"
              onClick={() => setShowChatCopilot((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold backdrop-blur-md transition ${
                showChatCopilot
                  ? "bg-violet-500/25 text-white border-violet-400/60 ring-1 ring-violet-400/40"
                  : "bg-white/5 hover:bg-white/10 border-white/15 text-violet-200 hover:text-white"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-violet-300" />
              <span>{showChatCopilot ? "Cerrar Copiloto" : "Copiloto IA"}</span>
            </button>

            {/* Compact Glassy Segmented Filter */}
            <div className="flex items-center bg-white/[0.04] border border-white/10 rounded-xl p-0.5 text-xs font-medium backdrop-blur-md">
              <button
                type="button"
                onClick={() => setRadarFilter("all")}
                className={`px-2.5 py-1.5 rounded-lg transition ${
                  radarFilter === "all"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Todos ({projects.length})
              </button>
              <button
                type="button"
                onClick={() => setRadarFilter("radar")}
                className={`px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 ${
                  radarFilter === "radar"
                    ? "bg-amber-500/20 text-amber-200 font-semibold"
                    : "text-slate-400 hover:text-amber-200"
                }`}
              >
                <Radio className="w-3 h-3 text-amber-400" />
                <span>Radar ({radarCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setRadarFilter("manual")}
                className={`px-2.5 py-1.5 rounded-lg transition ${
                  radarFilter === "manual"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Manuales ({manualCount})
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Row: 4 Compact Glassy KPI Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-white/10">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-center justify-between backdrop-blur-sm">
            <span className="text-[11px] font-medium text-slate-400">Total</span>
            <span className="text-sm font-mono font-bold text-white">{kpis.total}</span>
          </div>
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] px-3 py-2 flex items-center justify-between backdrop-blur-sm">
            <span className="text-[11px] font-medium text-cyan-200/80">En Guión / Grabación</span>
            <span className="text-sm font-mono font-bold text-cyan-300">{kpis.inProduction}</span>
          </div>
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3 py-2 flex items-center justify-between backdrop-blur-sm">
            <span className="text-[11px] font-medium text-amber-200/80">Listas para Publicar</span>
            <span className="text-sm font-mono font-bold text-amber-300">{kpis.readyToPublish}</span>
          </div>
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] px-3 py-2 flex items-center justify-between backdrop-blur-sm">
            <span className="text-[11px] font-medium text-emerald-200/80">Publicadas</span>
            <span className="text-sm font-mono font-bold text-emerald-300">{kpis.published}</span>
          </div>
        </div>
      </div>

      {/* Copiloto Estratega IA Panel (Conversational Ideation) */}
      {showChatCopilot && (
        <div className="rounded-2xl border-2 border-violet-500/60 bg-[#080d1c] shadow-2xl p-4 sm:p-5 space-y-4 animate-fadeIn">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-700/80">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-violet-600 to-cyan-500 flex items-center justify-center text-white shadow-md">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Copiloto Estratega de Contenido</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/40 uppercase font-mono">
                    Anti-slop & Conversión
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Intercambia ideas, define tu enfoque y recibe una estructura narrativa honesta antes de crear el proyecto.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowChatCopilot(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Cerrar Copiloto"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Prompt Suggestions */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
              Sugerencias rápidas para comenzar:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                "He comenzado como Growth Lead en HERO24 y quiero un post honesto en LinkedIn sobre mi autocrítica con la IA",
                "Quiero captar empresas de servicios en España con un Lead Magnet gratuito y abrir nuevo canal",
                "Post de solo texto para LinkedIn y X: 3 errores que destruyen el alcance orgánico",
                "Quiero una idea sobre automatización con Manychat sin sonar a bot ni a plantilla de IA",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void handleSendChatMessage(suggestion)}
                  disabled={chatLoading}
                  className="px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-violet-500/60 text-slate-300 hover:text-violet-200 text-[11px] text-left transition disabled:opacity-50"
                >
                  💡 &quot;{suggestion}&quot;
                </button>
              ))}
            </div>
          </div>

          {/* Messages Stream */}
          <div className="max-h-[340px] overflow-y-auto space-y-3 pr-1 py-1">
            {chatMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div className="h-6 w-6 rounded-full bg-violet-600/30 border border-violet-500/40 flex-shrink-0 flex items-center justify-center text-violet-300 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "bg-cyan-600 text-slate-950 font-medium rounded-tr-none shadow-md"
                      : "bg-[#050811] border border-slate-700/80 text-slate-200 rounded-tl-none space-y-1"
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.content}</p>
                </div>
                {msg.role === "user" && (
                  <div className="h-6 w-6 rounded-full bg-cyan-600/30 border border-cyan-500/40 flex-shrink-0 flex items-center justify-center text-cyan-300 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            ))}

            {chatLoading && (
              <div className="flex gap-2.5 items-center text-xs text-violet-300 bg-[#050811] border border-slate-700/80 rounded-xl px-3.5 py-2.5 w-fit">
                <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                <span>Estructurando estrategia sin clichés con HookLab y perfil de creador...</span>
              </div>
            )}
          </div>

          {/* Refined Strategy Proposal Card (if generated) */}
          {latestRefinedIdea && (
            <div className="rounded-xl border border-emerald-500/50 bg-[#051119] p-3.5 space-y-3 animate-fadeIn">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-2">
                <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-xs">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>Estrategia Lista: &quot;{latestRefinedIdea.suggested_title}&quot;</span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-500/40 font-bold">
                    {latestRefinedIdea.suggested_format === "TEXT_ONLY"
                      ? "📝 Solo Texto (LinkedIn/X)"
                      : latestRefinedIdea.suggested_format === "VIDEO_ONLY"
                      ? "🎥 Solo Video Corto"
                      : "🎬 Video + Post Escrito"}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 font-mono">
                    Prioridad ~{(latestRefinedIdea.calculated_ice ?? 8.5).toFixed(1)}/10
                  </span>
                </div>
              </div>

              {/* Story beats / Hooks */}
              {latestRefinedIdea.suggested_hooks && latestRefinedIdea.suggested_hooks.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Ganchos de Apertura Sugeridos:
                  </span>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {latestRefinedIdea.suggested_hooks.slice(0, 2).map((h, i) => (
                      <div
                        key={i}
                        className="p-2 rounded bg-[#02060c] border border-slate-800 text-[11px] text-slate-300 italic"
                      >
                        &quot;{h.hook_text}&quot;
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleApplyStrategyToForm(latestRefinedIdea, false)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition shadow"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>✨ Aplicar al Formulario de Idea</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyStrategyToForm(latestRefinedIdea, true)}
                  disabled={creating}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition shadow disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" />
                  )}
                  <span>🚀 Crear Proyecto Inmediatamente</span>
                </button>
              </div>
            </div>
          )}

          {/* Chat Input Box */}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendChatMessage();
                }
              }}
              placeholder="Explica qué quieres comunicar o qué dudas tienes (Ej. 'Quiero un post para empresas de servicios explicando mi nuevo rol')..."
              className="flex-1 rounded-xl bg-[#04060d] border border-slate-700/90 px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-400 placeholder:text-slate-500"
              disabled={chatLoading}
            />
            <button
              type="button"
              onClick={() => void handleSendChatMessage()}
              disabled={chatLoading || !chatInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </div>
        </div>
      )}

      {/* Create New Video Idea Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateProject}
          className="bg-[#07090e] border border-cyan-500/40 rounded-xl p-5 grid gap-5 lg:grid-cols-3 shadow-2xl"
        >
          <div className="lg:col-span-2 space-y-4">
            {/* Content Format Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-2 flex items-center justify-between">
                <span>Formato de Contenido</span>
                <span className="text-[10px] text-cyan-400 font-normal">
                  {contentFormat === "TEXT_ONLY" && "📝 Solo Post Escrito / Carrusel (LinkedIn, X)"}
                  {contentFormat === "TEXT_AND_VIDEO" && "🎬 Video Corto 9:16 + Post Escrito"}
                  {contentFormat === "VIDEO_ONLY" && "🎥 Solo Video Corto 9:16 (TikTok, Reels, Shorts)"}
                </span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setContentFormat("TEXT_AND_VIDEO")}
                  className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    contentFormat === "TEXT_AND_VIDEO"
                      ? "bg-cyan-950/50 border-cyan-400 text-white shadow-md ring-1 ring-cyan-400/40"
                      : "bg-[#020306] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${contentFormat === "TEXT_AND_VIDEO" ? "bg-cyan-500/20 text-cyan-300" : "bg-slate-800 text-slate-400"}`}>
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">Video + Post Escrito</div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      Short 9:16 + Copy multicanal
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setContentFormat("TEXT_ONLY");
                    if (!selectedPlatforms.includes("LinkedIn")) setSelectedPlatforms((prev) => [...prev, "LinkedIn"]);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    contentFormat === "TEXT_ONLY"
                      ? "bg-violet-950/50 border-violet-400 text-white shadow-md ring-1 ring-violet-400/40"
                      : "bg-[#020306] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${contentFormat === "TEXT_ONLY" ? "bg-violet-500/20 text-violet-300" : "bg-slate-800 text-slate-400"}`}>
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">Solo Post Escrito</div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      LinkedIn & X (Sin grabar video)
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setContentFormat("VIDEO_ONLY")}
                  className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    contentFormat === "VIDEO_ONLY"
                      ? "bg-amber-950/50 border-amber-400 text-white shadow-md ring-1 ring-amber-400/40"
                      : "bg-[#020306] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${contentFormat === "VIDEO_ONLY" ? "bg-amber-500/20 text-amber-300" : "bg-slate-800 text-slate-400"}`}>
                    <Film className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">Solo Video Corto</div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      TikTok, Reels y Shorts 9:16
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Título o Tema Principal del Video
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Cómo automatizar la captación de leads en redes con IA y Manychat"
                className="w-full rounded-lg bg-[#020306] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400 placeholder:text-slate-500"
                required
              />
            </div>

            {/* Rich Context Text Area */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  Notas, Contexto o Material Bruto de la Idea (Radar Matutino / Enlaces / Resumen)
                </label>
                <span className="text-[10px] text-slate-500">
                  {contextNotes.split(/\s+/).filter(Boolean).length} palabras
                </span>
              </div>
              <textarea
                rows={4}
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                placeholder="Explica aquí tu idea, puntos clave, guión preliminar o pega el texto/artículo extraído del Radar Matutino. La IA utilizará este contexto para calcular la prioridad objetiva y generar los mejores ganchos..."
                className="w-full rounded-lg bg-[#020306] border border-slate-700 p-3 text-xs text-white focus:outline-none focus:border-cyan-400 placeholder:text-slate-500 leading-relaxed font-sans"
              />
              <p className="text-[11px] text-slate-400 mt-1 italic">
                Cuanto más contexto proporciones, mayor precisión tendrá la valoración del impacto y facilidad por parte de la IA.
              </p>
            </div>

            {/* Target Platforms Multi-Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-2">
                Plataformas Objetivo Elegidas (Activan/Desactivan los siguientes pasos)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {AVAILABLE_PLATFORMS.map((plat) => {
                  const active = selectedPlatforms.includes(plat.id);
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => togglePlatform(plat.id)}
                      className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-center transition ${
                        active
                          ? `${plat.activeColor} border-opacity-100 shadow-sm font-semibold`
                          : "bg-[#020306] border-slate-800 text-slate-400 hover:text-slate-200 opacity-60"
                      }`}
                    >
                      <div className="flex items-center gap-1 mb-1">
                        {active && <Check className="w-3 h-3 text-emerald-400" />}
                        <span className="text-xs">{plat.label}</span>
                      </div>
                      <span className="text-[9px] opacity-75">{plat.badge}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5">
                Al seleccionar las plataformas, se habilitarán sus visores dedicados en el <strong>Paso 2 (Taller de Guiones)</strong> y sus comprobaciones de publicación en el <strong>Paso 4</strong>.
              </p>
            </div>

            {/* Video Specs Selectors */}
            <div className="grid sm:grid-cols-3 gap-3 pt-2">
              <label className="block text-xs font-medium text-slate-300">
                Duración del Video
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value as DurationPreset)}
                  className="mt-1 w-full rounded-lg bg-[#020306] border border-slate-700 px-2.5 py-2 text-xs text-white"
                >
                  {Object.entries(DURATION_PRESET_META).map(([k, meta]) => (
                    <option key={k} value={k}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-300">
                Objetivo del Video
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as ConversionGoal)}
                  className="mt-1 w-full rounded-lg bg-[#020306] border border-slate-700 px-2.5 py-2 text-xs text-white"
                >
                  {Object.entries(CONVERSION_GOAL_META).map(([k, meta]) => (
                    <option key={k} value={k}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-300">
                Tipo de Audiencia
                <select
                  value={tam}
                  onChange={(e) =>
                    setTam(e.target.value as "CORE_80" | "EXPANSION_20")
                  }
                  className="mt-1 w-full rounded-lg bg-[#020306] border border-slate-700 px-2.5 py-2 text-xs text-white"
                >
                  <option value="CORE_80">Comunidad Actual (80% del canal)</option>
                  <option value="EXPANSION_20">Nuevos Públicos (20% para crecer)</option>
                </select>
              </label>
            </div>
          </div>

          {/* Right Column: AI Valuation Engine & Sliders */}
          <div className="bg-[#020306] border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-4">
            <div>
              {/* Header with Calculated Score */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-cyan-400" />
                  Prioridad Calculada
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                    liveIce >= 7.0
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  }`}
                >
                  {liveIce.toFixed(1)} / 10 {liveIce >= 7.0 ? "(Aprobada)" : "(Baja)"}
                </span>
              </div>

              {/* AI Valuation Trigger Button */}
              <div className="pt-3">
                <button
                  type="button"
                  onClick={handleAIEvaluate}
                  disabled={evaluatingAI || !title.trim()}
                  className="w-full py-2.5 rounded-lg bg-gradient-to-r from-violet-600 via-cyan-600 to-emerald-600 hover:from-violet-500 hover:to-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-md disabled:opacity-50"
                >
                  {evaluatingAI ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Valorando con IA y Perfil Paso 0...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-cyan-300" />
                      <span>✨ Valorar Prioridad con IA</span>
                    </>
                  )}
                </button>
                <p className="text-[10px] text-slate-500 mt-1 text-center">
                  La IA analiza el título, notas y tu nicho del Paso 0 para calcular Impacto, Confianza y Facilidad.
                </p>
              </div>

              {/* AI Diagnosis Callout (if evaluated) */}
              {aiEvaluation && (
                <div className="mt-3 p-3 rounded-lg border border-cyan-500/30 bg-cyan-950/20 text-xs space-y-1.5 animate-fadeIn">
                  <div className="flex items-center justify-between text-cyan-300 font-bold text-[11px]">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Diagnóstico IA
                    </span>
                    <span className="text-emerald-400">
                      ⚡ Retención: ~{aiEvaluation.estimated_hold_rate}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {aiEvaluation.rationale}
                  </p>
                  {aiEvaluation.hook_candidates[0] && (
                    <div className="pt-1 text-[10px] text-slate-400 border-t border-cyan-500/20">
                      <span className="font-semibold text-cyan-200">Gancho sugerido:</span> &quot;
                      {aiEvaluation.hook_candidates[0].hook_text}&quot;
                    </div>
                  )}
                </div>
              )}

              {/* Fine-Tuning Sliders */}
              <div className="space-y-3 pt-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Ajuste de Variables ICE (1 - 10)
                </span>
                {[
                  { label: "1. Impacto esperado", val: impact, set: setImpact },
                  { label: "2. Confianza / Seguridad", val: confidence, set: setConfidence },
                  { label: "3. Facilidad de producción", val: ease, set: setEase },
                ].map((item) => (
                  <label key={item.label} className="block text-xs text-slate-400">
                    <div className="flex justify-between mb-1">
                      <span>{item.label}</span>
                      <span className="font-mono text-white font-bold">{item.val.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.1}
                      value={item.val}
                      onChange={(e) => item.set(parseFloat(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition shadow-md"
            >
              {creating ? "Guardando idea..." : "Guardar Idea y Continuar"}
            </button>
          </div>
        </form>
      )}

      {/* Kanban Board Columns (8 Progressive Phases) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {FSM_COLUMNS.map((col) => {
          const items = filteredProjects.filter((p) => p.current_state === col.state);
          const hasOverflow = items.length > MAX_COMPACT_COLUMN_ITEMS;
          const isExpanded = Boolean(expandedColumns[col.state]);
          const visibleItems =
            !hasOverflow || isExpanded
              ? items
              : items.slice(0, MAX_COMPACT_COLUMN_ITEMS);
          const hiddenCount = items.length - visibleItems.length;
          return (
            <section
              key={col.state}
              className={`glass-column rounded-2xl p-3.5 flex flex-col min-h-[220px] transition-colors ${COLUMN_ACCENT_STYLES[col.state] ?? ""}`}
            >
              <header className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${COLUMN_DOT_STYLES[col.state] ?? "bg-slate-400"}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{col.title}</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-medium pl-4 block">
                    {HUMAN_STATE_LABELS[col.state] ?? col.state}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hasOverflow ? (
                    <button
                      type="button"
                      onClick={() => toggleColumnExpanded(col.state)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/35 transition"
                      title={
                        isExpanded
                          ? "Compactar columna (mostrar solo 2)"
                          : `Desplegar los ${items.length} elementos`
                      }
                    >
                      <span>{items.length}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-white/[0.06] text-slate-200 border border-white/10">
                      {items.length}
                    </span>
                  )}
                </div>
              </header>

              <div className="space-y-3 flex-1">
                {items.length === 0 && (
                  <div className="h-28 rounded-xl border border-dashed border-white/10 bg-white/[0.02] flex flex-col items-center justify-center text-xs text-slate-500 text-center px-3">
                    <p>No hay proyectos en esta fase</p>
                  </div>
                )}

                {visibleItems.map((proj) => {
                  const isSelected = proj.id === selectedProjectId;
                  const next = NEXT_STATE_MAP[proj.current_state];
                  const isRadar =
                    proj.source_origin === "radar_matutino" ||
                    proj.source_origin === "n8n_cron";
                  const platforms =
                    proj.target_platforms && proj.target_platforms.length > 0
                      ? proj.target_platforms
                      : (["YouTube", "Instagram", "TikTok", "LinkedIn", "X"] as ScriptTargetPlatform[]);
                  const format = proj.content_format || "TEXT_AND_VIDEO";
                  const stageAction = getCardStageAction(proj.current_state, format);

                  return (
                    <article
                      key={proj.id}
                      className={`glass-card rounded-xl p-3.5 cursor-pointer ${
                        isSelected
                          ? "!bg-cyan-500/10 !border-cyan-400/60 shadow-lg shadow-cyan-500/15 ring-1 ring-cyan-400/40"
                          : ""
                      }`}
                      onClick={() => setSelectedProjectId(proj.id)}
                    >
                      {/* Top Badges: Asset Code, Format Pill, Radar Pill & ICE Score */}
                      <div className="flex items-center justify-between gap-1.5 mb-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono font-semibold text-cyan-300">
                            {proj.asset_code}
                          </span>
                          {/* Format badge */}
                          {format === "TEXT_ONLY" ? (
                            <span
                              className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-violet-500/10 text-violet-200 border border-violet-400/25 flex items-center gap-1"
                              title="Publicación solo escrita / carrusel (sin video)"
                            >
                              <FileText className="w-2.5 h-2.5 text-violet-300" />
                              Solo Texto
                            </span>
                          ) : format === "VIDEO_ONLY" ? (
                            <span
                              className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-200 border border-amber-400/25 flex items-center gap-1"
                              title="Solo video corto 9:16"
                            >
                              <Film className="w-2.5 h-2.5 text-amber-300" />
                              Solo Video
                            </span>
                          ) : (
                            <span
                              className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-cyan-500/10 text-cyan-200 border border-cyan-400/25 flex items-center gap-1"
                              title="Video 9:16 + Publicación escrita"
                            >
                              <Layers className="w-2.5 h-2.5 text-cyan-300" />
                              Video + Post
                            </span>
                          )}
                          {isRadar && (
                            <span
                              className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-200 border border-amber-400/25 flex items-center gap-1"
                              title="Capturado automáticamente por el Radar Matutino n8n"
                            >
                              <Radio className="w-2.5 h-2.5 text-amber-300" />
                              Radar
                            </span>
                          )}
                          {(proj.current_state === "PUBLISHED_LIVE" ||
                            proj.current_state === "AUDITED_CLOSED_LOOP") && (
                            <span
                              className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 flex items-center gap-1"
                              title="Publicado oficialmente en redes"
                            >
                              <Check className="w-2.5 h-2.5 text-emerald-300" />
                              Publicado
                            </span>
                          )}
                        </div>
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-200 border border-emerald-400/25"
                          title="Prioridad de 1 a 10"
                        >
                          {proj.ice_score.toFixed(1)}/10
                        </span>
                      </div>

                      <h4 className="text-xs font-semibold text-white leading-snug mb-2 line-clamp-2">
                        {proj.working_title}
                      </h4>

                      {/* Context Notes Excerpt if present */}
                      {proj.context_notes && (
                        <p className="text-[10px] text-slate-300 line-clamp-2 italic mb-2.5 bg-white/[0.03] px-2.5 py-1.5 rounded-lg border border-white/10">
                          {proj.context_notes}
                        </p>
                      )}

                      {/* Platforms Pills */}
                      <div className="flex flex-wrap items-center gap-1 mb-2.5">
                        {platforms.map((plat) => {
                          const platMeta = AVAILABLE_PLATFORMS.find((p) => p.id === plat);
                          return (
                            <span
                              key={plat}
                              className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold border ${
                                plat === "LinkedIn"
                                  ? "bg-blue-500/10 text-blue-200 border-blue-400/25"
                                  : plat === "YouTube"
                                  ? "bg-red-500/10 text-red-200 border-red-400/25"
                                  : plat === "Instagram"
                                  ? "bg-pink-500/10 text-pink-200 border-pink-400/25"
                                  : plat === "TikTok"
                                  ? "bg-cyan-500/10 text-cyan-200 border-cyan-400/25"
                                  : "bg-white/5 text-slate-200 border-white/15"
                              }`}
                            >
                              {platMeta?.shortLabel ?? plat}
                            </span>
                          );
                        })}
                      </div>

                      {/* Specs Tags */}
                      <div className="flex flex-wrap gap-1.5 text-[10px] mb-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.04] text-slate-300 border border-white/10">
                          <Clock className="w-3 h-3 text-cyan-300" />
                          {DURATION_PRESET_META[proj.target_duration].shortLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.04] text-slate-300 border border-white/10">
                          <Target className="w-3 h-3 text-violet-300" />
                          {CONVERSION_GOAL_META[proj.conversion_goal].badge}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/10">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedProjectId(proj.id);
                              navigateToTool(
                                stageAction.tab,
                                stageAction.publishingSubTab
                                  ? { publishingSubTab: stageAction.publishingSubTab }
                                  : undefined
                              );
                            }}
                            className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 transition"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{stageAction.label}</span>
                          </button>

                          {proj.current_state !== "AUDITED_CLOSED_LOOP" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedProjectId(proj.id);
                                navigateToTool("publishing-hitl", {
                                  publishingSubTab: "planner",
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-[10px] font-semibold text-emerald-200 border border-emerald-400/30 transition"
                              title="Editar textos, imágenes y programación de esta publicación"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Editar</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {confirmDeleteId === proj.id ? (
                            <div
                              className="inline-flex items-center gap-1 bg-rose-950/80 border border-rose-500/60 rounded-md px-1.5 py-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={deletingId === proj.id}
                                onClick={() => void handleDeleteProject(proj)}
                                className="text-[10px] font-bold text-rose-300 hover:text-white px-1"
                                title="Confirmar eliminación"
                              >
                                {deletingId === proj.id ? "..." : "Borrar"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[10px] text-slate-400 hover:text-white px-1"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(proj.id);
                              }}
                              className="p-1 rounded-md text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 transition"
                              title="Desechar / eliminar esta idea"
                              aria-label={`Eliminar idea ${proj.asset_code}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {next && (
                            <button
                              type="button"
                              disabled={advancingId === proj.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleAdvanceState(proj);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-cyan-400 hover:text-slate-950 disabled:opacity-40 text-[11px] font-medium text-slate-200 border border-white/10 transition"
                            >
                              <ArrowRight className="w-3 h-3" />
                              {advancingId === proj.id ? "..." : "Avanzar"}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}

                {hasOverflow && (
                  <button
                    type="button"
                    onClick={() => toggleColumnExpanded(col.state)}
                    className="w-full py-2 px-3 rounded-xl border border-cyan-400/25 bg-cyan-500/[0.08] hover:bg-cyan-500/15 text-cyan-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>Compactar (mostrar solo {MAX_COMPACT_COLUMN_ITEMS})</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>
                          Ver {hiddenCount} {hiddenCount === 1 ? "más" : "más"} ({items.length} en total)
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
