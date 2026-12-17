"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  FileDown,
  RefreshCw,
  Save,
} from "lucide-react";
import { apiClient, type InspirationReferenceItem } from "@/lib/api";
import {
  getStepPlatformConnection,
  type SocialCredsMap,
} from "@/lib/platformConnectionStatus";
import {
  buildFullCampaignMasterBrief,
  buildMasterChannelPrompt,
  CHANNEL_PROMPT_SPECS,
  recommendTargetSiteClient,
  resolveSiteMeta,
  SITE_SERVICES_CATALOG,
  slugifyBlogClient,
  type ChannelPromptOptions,
  type TargetAiTool,
} from "@/lib/externalAiPrompts";
import { useEngineStore } from "@/store/useEngineStore";
import type { CreatorModalTab } from "@/components/ProfileBubbleMenu";
import type {
  BlogTargetSite,
  CampaignKit,
  CampaignStepId,
  ContentProject,
  PublishedChannelStatus,
} from "@/types/engine";
import { IdeaStudyPanel, type ManualIdeaCreateInput } from "./IdeaStudyPanel";
import { ChannelPromptArchitect } from "./ChannelPromptArchitect";
import { StepPublishTracker } from "./StepPublishTracker";

interface CampaignWizardViewProps {
  onRefresh: () => Promise<void>;
  onOpenProfile?: (tab?: CreatorModalTab) => void;
  openManualIdeaSignal?: number;
}

const WIZARD_STEPS: Array<{ id: CampaignStepId; num: number; shortTitle: string }> = [
  { id: "article", num: 1, shortTitle: "Blog Web" },
  { id: "linkedin", num: 2, shortTitle: "LinkedIn" },
  { id: "reels", num: 3, shortTitle: "Reels (x3)" },
  { id: "carousel", num: 4, shortTitle: "Carrusel IG" },
  { id: "email", num: 5, shortTitle: "Email" },
  { id: "stories", num: 6, shortTitle: "Stories IG" },
  { id: "gmb", num: 7, shortTitle: "Google Maps" },
  { id: "twitter", num: 8, shortTitle: "X / Twitter" },
];

export function CampaignWizardView({
  onRefresh,
  onOpenProfile,
  openManualIdeaSignal = 0,
}: CampaignWizardViewProps) {
  const {
    projects,
    selectedDetail,
    selectedProjectId,
    creatorProfile,
    analytics,
    setSelectedProjectId,
    navigateToTool,
    setConnectionsSubTab,
    showToast,
  } = useEngineStore(
    useShallow((s) => ({
      projects: s.projects,
      selectedDetail: s.selectedDetail,
      selectedProjectId: s.selectedProjectId,
      creatorProfile: s.creatorProfile,
      analytics: s.analytics,
      setSelectedProjectId: s.setSelectedProjectId,
      navigateToTool: s.navigateToTool,
      setConnectionsSubTab: s.setConnectionsSubTab,
      showToast: s.showToast,
    }))
  );

  const projectId = selectedProjectId || selectedDetail?.project?.id;
  const activeProject =
    projects.find((p) => p.id === projectId) ?? selectedDetail?.project ?? null;
  const creatorName = creatorProfile?.name || "Kike Gallego";

  const [kit, setKit] = useState<CampaignKit | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creatingManualIdea, setCreatingManualIdea] = useState(false);
  const [studyingIdea, setStudyingIdea] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeStepNum, setActiveStepNum] = useState<number>(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [titleDraft, setTitleDraft] = useState("");
  const [contextNotesDraft, setContextNotesDraft] = useState("");
  const [targetTool, setTargetTool] = useState<TargetAiTool>("claude_code");
  const [stepOptionsMap, setStepOptionsMap] = useState<
    Partial<Record<CampaignStepId, Partial<ChannelPromptOptions>>>
  >({});

  const [inspirations, setInspirations] = useState<InspirationReferenceItem[]>([]);
  const [selectedInspirationIds, setSelectedInspirationIds] = useState<string[]>([]);
  const [socialCreds, setSocialCreds] = useState<SocialCredsMap>({});

  useEffect(() => {
    setTitleDraft(activeProject?.working_title || "");
    setContextNotesDraft(activeProject?.context_notes || "");
  }, [activeProject?.id, activeProject?.working_title, activeProject?.context_notes]);

  useEffect(() => {
    if (openManualIdeaSignal > 0) {
      setActiveStepNum(0);
    }
  }, [openManualIdeaSignal]);

  const loadKit = useCallback(async () => {
    if (!projectId) {
      setKit(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiClient.getCampaignKit(projectId);
      setKit(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "No se pudo cargar la campaña";
      setLoadError(message);
      setKit(null);
      showToast("error", message);
    } finally {
      setLoading(false);
    }
  }, [projectId, showToast]);

  useEffect(() => {
    void loadKit();
  }, [loadKit]);

  useEffect(() => {
    let active = true;
    apiClient
      .listInspiration()
      .then((res) => {
        if (!active) return;
        const list = res.items || [];
        setInspirations(list);
        setSelectedInspirationIds(
          list.filter((item) => item.apply_to_future).map((item) => item.id)
        );
      })
      .catch(() => {
        // optional inspiration bank
      });
    apiClient
      .getSocialCredentials()
      .then((res) => {
        if (!active) return;
        setSocialCreds(res.channels || {});
      })
      .catch(() => {
        // optional credentials status
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleInspiration = (id: string) => {
    setSelectedInspirationIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedInspirations = useMemo(
    () => inspirations.filter((item) => selectedInspirationIds.includes(item.id)),
    [inspirations, selectedInspirationIds]
  );

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast("success", `${label} copiado.`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      showToast("error", "No se pudo copiar al portapapeles.");
    }
  };

  const handleSelectProject = (project: ContentProject) => {
    setSelectedProjectId(project.id);
    showToast("info", `Idea cargada: ${project.asset_code}. Ya puedes ir a los Pasos 1–8.`);
  };

  const handleStudyIdea = async (
    opts?: { runWebResearch?: boolean; researchUrl?: string; targetSite?: BlogTargetSite },
    overrideProjectId?: string
  ) => {
    const pid = overrideProjectId || projectId;
    if (!pid) return;
    setStudyingIdea(true);
    try {
      const siteToSend =
        opts?.targetSite ??
        kit?.article_payload?.target_site ??
        recommendTargetSiteClient(activeProject?.working_title || "", contextNotesDraft);
      const res = await apiClient.studyCampaignIdea(pid, {
        working_title: overrideProjectId ? undefined : titleDraft.trim() || undefined,
        context_notes: overrideProjectId ? undefined : contextNotesDraft,
        target_site: overrideProjectId ? undefined : siteToSend,
        run_web_research: Boolean(opts?.runWebResearch),
        research_url: opts?.researchUrl,
      });
      setKit(res.kit);
      setContextNotesDraft(res.context_notes);
      await onRefresh();
      showToast(
        "success",
        res.used_ai_llm
          ? `Idea estudiada con ${res.engine}. Los 8 prompts ya incluyen el dossier estratégico.`
          : "Dossier estratégico actualizado y listo para los 8 prompts."
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "No se pudo estudiar la idea");
    } finally {
      setStudyingIdea(false);
    }
  };

  const handleCreateManualIdea = async (
    input: ManualIdeaCreateInput
  ): Promise<boolean> => {
    setCreatingManualIdea(true);
    try {
      const created = await apiClient.createProject({
        working_title: input.title,
        context_notes: input.notes,
        source_origin: "manual",
        target_duration: "STANDARD_SHORT",
        conversion_goal: "EMAIL_LEAD_CAPTURE",
        tam_classification: "CORE_80",
        impact: 8.5,
        confidence: 8.0,
        ease: 8.0,
        target_platforms: ["LinkedIn", "Instagram", "YouTube", "TikTok", "X"],
      });

      const slug = slugifyBlogClient(input.title);
      const primaryMeta =
        input.targetSite === "kikegallego"
          ? SITE_SERVICES_CATALOG.kikegallego
          : SITE_SERVICES_CATALOG.kigaldev;
      const defaultPrimaryUrl = `${primaryMeta.publicBase}/${slug}`;
      const chosenPrimaryUrl = input.articleUrl || defaultPrimaryUrl;
      const chosenSecondaryUrl =
        input.targetSite === "both"
          ? input.secondaryArticleUrl || `${SITE_SERVICES_CATALOG.kikegallego.publicBase}/${slug}`
          : undefined;
      const hasRealPublishedUrl = Boolean(input.articleUrl || input.secondaryArticleUrl);

      await apiClient.updateCampaignKit(created.id, {
        article_slug: slug,
        article_url: chosenPrimaryUrl,
        article_status: hasRealPublishedUrl ? "PUBLISHED" : "DRAFT",
        article_payload: {
          target_site: input.targetSite,
          servicio_relacionado: primaryMeta.services[0].path,
          cta_label: primaryMeta.services[0].ctaLabel,
          cta_url: `https://${primaryMeta.domain}${primaryMeta.services[0].path}`,
          secondary_article_url: chosenSecondaryUrl,
        },
        ...(hasRealPublishedUrl
          ? {
              published_channels: {
                article: {
                  published: true,
                  skipped: false,
                  published_url: chosenPrimaryUrl,
                },
              },
            }
          : {}),
      });

      await onRefresh();
      setSelectedProjectId(created.id);
      setTitleDraft(input.title);
      setContextNotesDraft(input.notes);
      setActiveStepNum(0);
      showToast(
        "success",
        `Idea manual «${created.asset_code}» guardada. Puedes rescatarla cuando quieras desde «Mis Ideas Manuales».`
      );
      if (input.autoStudy) {
        await handleStudyIdea(
          { runWebResearch: false, targetSite: input.targetSite },
          created.id
        );
      }
      return true;
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "No se pudo guardar la idea");
      return false;
    } finally {
      setCreatingManualIdea(false);
    }
  };

  const selectedSite: BlogTargetSite = useMemo(() => {
    const explicit = kit?.article_payload?.target_site;
    if (explicit === "kikegallego" || explicit === "kigaldev" || explicit === "both") {
      return explicit;
    }
    return recommendTargetSiteClient(
      activeProject?.working_title || "",
      contextNotesDraft || activeProject?.context_notes || ""
    );
  }, [
    kit?.article_payload?.target_site,
    activeProject?.working_title,
    activeProject?.context_notes,
    contextNotesDraft,
  ]);

  const handleSelectTargetSite = (site: BlogTargetSite) => {
    if (!kit) return;
    const slug =
      kit.article_slug || slugifyBlogClient(activeProject?.working_title || "articulo");
    const primaryMeta =
      site === "kikegallego" ? SITE_SERVICES_CATALOG.kikegallego : SITE_SERVICES_CATALOG.kigaldev;
    const nextUrl = `${primaryMeta.publicBase}/${slug}`;
    const nextService = primaryMeta.services[0];
    const secMeta = site === "both" ? SITE_SERVICES_CATALOG.kikegallego : null;
    const nextSecondaryUrl = secMeta ? `${secMeta.publicBase}/${slug}` : undefined;
    const nextSecondaryService = secMeta ? secMeta.services[0] : undefined;

    setKit({
      ...kit,
      article_url: nextUrl,
      article_payload: {
        ...kit.article_payload,
        target_site: site,
        servicio_relacionado: nextService.path,
        cta_label: nextService.ctaLabel,
        cta_url: `https://${primaryMeta.domain}${nextService.path}`,
        secondary_article_url: nextSecondaryUrl,
      },
    });
    setStepOptionsMap((prev) => ({
      ...prev,
      article: {
        ...prev.article,
        servicePath: nextService.path,
        secondaryServicePath: nextSecondaryService?.path || prev.article?.secondaryServicePath,
      },
    }));
    const label =
      site === "both" ? "Ambas webs (kikegallego.com + kigaldev.com)" : primaryMeta.domain;
    showToast("info", `Destino cambiado a ${label}: prompt y enfoque adaptados.`);
  };

  const handleSaveKit = async (overrideKit?: CampaignKit) => {
    const target = overrideKit || kit;
    if (!projectId || !target) return;
    setSaving(true);
    try {
      if (activeProject) {
        await apiClient.updateProject(projectId, {
          working_title: titleDraft.trim() || activeProject.working_title,
          context_notes: contextNotesDraft,
        });
      }
      const saved = await apiClient.updateCampaignKit(projectId, {
        article_slug: target.article_slug,
        article_url: target.article_url,
        article_status: target.article_status,
        article_payload: target.article_payload,
        published_channels: target.published_channels,
      });
      setKit(saved);
      await onRefresh();
      showToast("success", "Idea y estado de campaña guardados.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePublishStatus = async (
    stepId: CampaignStepId,
    nextStatus: PublishedChannelStatus
  ) => {
    if (!kit || !projectId) return;
    const nextChannels = {
      ...(kit.published_channels ?? {}),
      [stepId]: nextStatus,
    };
    const nextUrl =
      stepId === "article" && nextStatus.published_url
        ? nextStatus.published_url
        : kit.article_url;
    const nextArtStatus =
      stepId === "article"
        ? nextStatus.published
          ? "PUBLISHED"
          : "DRAFT"
        : kit.article_status;
    const nextArticlePayload =
      stepId === "article"
        ? {
            ...kit.article_payload,
            ...(nextStatus.published_both_sites ? { target_site: "both" as BlogTargetSite } : {}),
            ...(nextStatus.secondary_published_url !== undefined
              ? { secondary_article_url: nextStatus.secondary_published_url }
              : {}),
          }
        : kit.article_payload;

    const updatedKit: CampaignKit = {
      ...kit,
      article_url: nextUrl,
      article_status: nextArtStatus,
      article_payload: nextArticlePayload,
      published_channels: nextChannels,
    };
    setKit(updatedKit);

    try {
      const saved = await apiClient.updateCampaignKit(projectId, {
        article_url: nextUrl,
        article_status: nextArtStatus,
        article_payload: nextArticlePayload,
        published_channels: nextChannels,
      });
      setKit(saved);
      await onRefresh();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "No se pudo guardar el estado del canal"
      );
    }
  };

  const activeStepIdx = Math.max(0, Math.min(WIZARD_STEPS.length - 1, activeStepNum - 1));
  const activeStep = WIZARD_STEPS[activeStepIdx] ?? WIZARD_STEPS[0];
  const activeSpec = CHANNEL_PROMPT_SPECS[activeStep.id];

  const activeOptions: ChannelPromptOptions = useMemo(
    () => ({
      servicePath:
        stepOptionsMap.article?.servicePath ||
        kit?.article_payload?.servicio_relacionado ||
        resolveSiteMeta(kit, selectedSite).services[0].path,
      secondaryServicePath:
        stepOptionsMap.article?.secondaryServicePath ||
        kit?.article_payload?.idea_study?.secondary_service ||
        SITE_SERVICES_CATALOG.kikegallego.services[0].path,
      ...stepOptionsMap[activeStep.id],
      targetTool,
      targetSite: selectedSite,
    }),
    [targetTool, selectedSite, stepOptionsMap, activeStep.id, kit]
  );

  const generatedPrompt = useMemo(() => {
    if (!activeProject) return "";
    return buildMasterChannelPrompt({
      step: activeStep.id,
      projectTitle: titleDraft || activeProject.working_title,
      assetCode: activeProject.asset_code,
      contextNotes: contextNotesDraft,
      kit,
      creatorProfile,
      inspirations: selectedInspirations,
      options: activeOptions,
    });
  }, [
    activeProject,
    titleDraft,
    activeStep.id,
    contextNotesDraft,
    kit,
    creatorProfile,
    selectedInspirations,
    activeOptions,
  ]);

  const handleChangeOptions = (patch: Partial<ChannelPromptOptions>) => {
    if (patch.targetTool && patch.targetTool !== targetTool) {
      setTargetTool(patch.targetTool);
    }
    setStepOptionsMap((prev) => ({
      ...prev,
      [activeStep.id]: {
        ...prev[activeStep.id],
        ...patch,
      },
    }));
  };

  const handleDownloadFullBrief = () => {
    if (!activeProject) return;
    const md = buildFullCampaignMasterBrief({
      kit,
      projectTitle: activeProject.working_title,
      assetCode: activeProject.asset_code,
      contextNotes: contextNotesDraft,
      creatorProfile,
      inspirations: selectedInspirations,
      targetTool,
      targetSite: selectedSite,
      stepOptionsMap,
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProject.asset_code || "kigalcontent"}-prompts-8-pasos.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("success", "Brief completo + 8 Prompts Maestros descargado (.md).");
  };

  const getStepTrackingState = (stepId: CampaignStepId): "published" | "skipped" | "pending" => {
    const entry = kit?.published_channels?.[stepId];
    if (entry?.published) return "published";
    if (stepId === "article" && kit?.article_status === "PUBLISHED") return "published";
    if (entry?.skipped) return "skipped";
    return "pending";
  };

  const trackingCounts = useMemo(() => {
    let published = 0;
    let skipped = 0;
    for (const st of WIZARD_STEPS) {
      const s = getStepTrackingState(st.id);
      if (s === "published") published += 1;
      else if (s === "skipped") skipped += 1;
    }
    return { published, skipped, pending: WIZARD_STEPS.length - published - skipped };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kit?.published_channels, kit?.article_status]);

  const existingMetricsForActiveStep = useMemo(() => {
    if (!projectId || !analytics?.published_posts) return undefined;
    const found = analytics.published_posts.find(
      (p) => p.project_id === projectId && p.channel === activeSpec.analyticsChannelLabel
    );
    if (!found) return undefined;
    return {
      view_count: found.view_count || 0,
      web_clicks: found.web_clicks || 0,
      likes: found.likes || 0,
      comments: found.comments || 0,
      shares: found.shares || 0,
      leads: found.leads || 0,
    };
  }, [projectId, analytics?.published_posts, activeSpec.analyticsChannelLabel]);

  const hasBrandVoice = Boolean(creatorProfile?.name && creatorProfile?.ideal_customer_profile);

  return (
    <div className="space-y-5">
      {/* Top Bar: Brand Voice, Brief Download, Save */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {onOpenProfile && (
              <button
                type="button"
                onClick={() => onOpenProfile("estilo")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                  hasBrandVoice
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                    : "border-amber-500/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                }`}
                title="Editar voz de marca, tono y cliente ideal inyectados en todos los prompts"
              >
                <span>{hasBrandVoice ? "✓ Voz de Marca:" : "⚠ Configura tu Marca:"}</span>
                <span className="text-white">{creatorName}</span>
              </button>
            )}
            {activeProject && (
              <>
                <span className="px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-xs font-bold">
                  {activeProject.asset_code}
                </span>
                <span className="text-xs font-bold text-white truncate max-w-md">
                  {titleDraft || activeProject.working_title}
                </span>
                {activeStepNum > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveStepNum(0)}
                    className="px-2.5 py-1 rounded-lg border border-slate-700 bg-[#050811] hover:border-amber-400 text-[11px] font-bold text-amber-200 transition"
                  >
                    Cambiar idea (Paso 0)
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400 mr-1">
              <span className="text-emerald-300 font-bold">{trackingCounts.published}</span> publicados ·{" "}
              <span className="text-amber-300">{trackingCounts.skipped}</span> omitidos ·{" "}
              {trackingCounts.pending} pendientes
            </span>

            <button
              type="button"
              disabled={!activeProject}
              onClick={handleDownloadFullBrief}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:border-amber-400 text-slate-200 font-bold text-xs transition disabled:opacity-50"
              title="Descarga el Dossier Estratégico + los 8 Prompts Maestros en un único archivo .md"
            >
              <FileDown className="w-3.5 h-3.5 text-amber-300" />
              Brief + 8 Prompts (.md)
            </button>

            <button
              type="button"
              disabled={saving || !kit}
              onClick={() => void handleSaveKit()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </div>

        {/* Step 0 (Ideas) + 8 Step Pill Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
          <button
            type="button"
            onClick={() => setActiveStepNum(0)}
            title="Paso 0: elegir idea manual/n8n, investigar y estudiar"
            className={`rounded-xl border px-3 py-2.5 text-left transition flex items-center gap-2 ${
              activeStepNum === 0
                ? "border-amber-400 bg-amber-500/20 text-white shadow-md"
                : activeProject
                  ? "border-emerald-500/35 bg-emerald-950/20 text-emerald-200 hover:border-amber-400"
                  : "border-slate-700 bg-[#050811] text-slate-300 hover:border-amber-400"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                activeStepNum === 0
                  ? "bg-amber-400 text-slate-950"
                  : activeProject
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-slate-800 text-slate-300"
              }`}
            >
              {activeProject && activeStepNum !== 0 ? <Check className="w-3.5 h-3.5" /> : "0"}
            </span>
            <span className="text-xs font-bold truncate flex-1">Ideas</span>
          </button>

          {WIZARD_STEPS.map((st) => {
            const selected = activeStepNum === st.num;
            const status = getStepTrackingState(st.id);
            const connInfo = getStepPlatformConnection(st.id, socialCreds);
            return (
              <button
                key={st.id}
                type="button"
                title={connInfo.statusLabel}
                onClick={() => setActiveStepNum(st.num)}
                className={`rounded-xl border px-3 py-2.5 text-left transition flex items-center gap-2 ${
                  selected
                    ? "border-cyan-400 bg-cyan-500/20 text-white shadow-md"
                    : status === "published"
                      ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200 hover:border-emerald-400"
                      : status === "skipped"
                        ? "border-slate-800 bg-[#050811] text-slate-500 hover:border-slate-700"
                        : "border-slate-700 bg-[#050811] text-slate-300 hover:border-slate-500 hover:text-white"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    selected
                      ? "bg-cyan-400 text-slate-950"
                      : status === "published"
                        ? "bg-emerald-500 text-slate-950"
                        : status === "skipped"
                          ? "bg-slate-800 text-slate-500"
                          : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {status === "published" && !selected ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : status === "skipped" && !selected ? (
                    <Ban className="w-3 h-3" />
                  ) : (
                    st.num
                  )}
                </span>
                <span className="text-xs font-bold truncate flex-1">{st.shortTitle}</span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    connInfo.connected ? "bg-emerald-400" : "bg-amber-400/70"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Paso 0 (Ideas & Study) OR Active Step 1-8 Workspace */}
      {activeStepNum === 0 || !activeProject ? (
        <div className="space-y-4">
          <IdeaStudyPanel
            projects={projects}
            activeProject={activeProject}
            kit={kit}
            creatingManualIdea={creatingManualIdea}
            studyingIdea={studyingIdea}
            savingIdea={saving}
            openManualIdeaSignal={openManualIdeaSignal}
            selectedSite={selectedSite}
            titleDraft={titleDraft}
            contextNotesDraft={contextNotesDraft}
            firecrawlConnected={Boolean(socialCreds.firecrawl?.configured)}
            onChangeTitleDraft={setTitleDraft}
            onChangeContextNotesDraft={setContextNotesDraft}
            onSaveActiveIdea={() => handleSaveKit()}
            onSelectProject={handleSelectProject}
            onCreateManualIdea={handleCreateManualIdea}
            onSelectTargetSite={handleSelectTargetSite}
            onChangeArticleUrl={(url) => kit && setKit({ ...kit, article_url: url })}
            onChangeSecondaryArticleUrl={(url) =>
              kit &&
              setKit({
                ...kit,
                article_payload: { ...kit.article_payload, secondary_article_url: url },
              })
            }
            onStudyIdea={(opts) => handleStudyIdea(opts)}
          />

          {activeProject && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-700/80 bg-slate-900/85 px-4 py-3">
              <span className="text-xs text-slate-300">
                Paso 0 · Idea activa: <strong className="text-white">{activeProject.asset_code}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveStepNum(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition"
              >
                Ir al Paso 1 (Blog Web)
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-slate-700/80 bg-slate-900/70 p-10 text-center text-sm text-slate-300">
          Cargando campaña de 8 pasos...
        </div>
      ) : loadError || !kit ? (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-300">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h3 className="text-base font-bold text-white">
              No se pudo cargar la campaña de 8 pasos
            </h3>
            <p className="text-xs text-rose-200/90 font-mono bg-slate-950/70 border border-rose-500/30 rounded-lg px-3 py-2 break-words">
              {loadError || "El servidor backend no devolvió datos para esta campaña."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadKit()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <ChannelPromptArchitect
            stepId={activeStep.id}
            kit={kit}
            options={activeOptions}
            generatedPrompt={generatedPrompt}
            inspirations={inspirations}
            selectedInspirationIds={selectedInspirationIds}
            copiedKey={copiedKey}
            onChangeOptions={handleChangeOptions}
            onSelectSite={handleSelectTargetSite}
            onToggleInspiration={handleToggleInspiration}
            onCopyPrompt={(text) =>
              void handleCopy(
                `master-prompt-${activeStep.id}`,
                text,
                `Prompt Maestro Paso ${activeStep.num} (${activeStep.shortTitle})`
              )
            }
          />

          <StepPublishTracker
            projectId={activeProject.id}
            stepId={activeStep.id}
            stepNum={activeStep.num}
            stepTitle={activeStep.shortTitle}
            analyticsChannelLabel={activeSpec.analyticsChannelLabel}
            status={
              kit.published_channels?.[activeStep.id] ??
              (activeStep.id === "article" && kit.article_status === "PUBLISHED"
                ? { published: true, published_url: kit.article_url }
                : undefined)
            }
            suggestedUrl={activeStep.id === "article" ? kit.article_url : ""}
            suggestedSecondaryUrl={
              activeStep.id === "article"
                ? kit.article_payload?.secondary_article_url || ""
                : ""
            }
            isDualWebSelected={activeStep.id === "article" && selectedSite === "both"}
            saving={saving}
            existingMetrics={existingMetricsForActiveStep}
            connectionInfo={getStepPlatformConnection(activeStep.id, socialCreds)}
            onOpenConnections={(subTab) => {
              if (subTab) setConnectionsSubTab(subTab);
              navigateToTool("connections-apis");
            }}
            onUpdate={(nextStatus) => void handleUpdatePublishStatus(activeStep.id, nextStatus)}
            onMetricsSaved={onRefresh}
          />

          {/* Bottom Stepper Navigation */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-700/80 bg-slate-900/85 px-4 py-3">
            <button
              type="button"
              onClick={() => setActiveStepNum((n) => Math.max(0, n - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 bg-[#050811] text-xs font-bold text-slate-200 hover:border-cyan-400 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              {activeStepNum === 1 ? "Paso 0 (Ideas)" : "Paso Anterior"}
            </button>

            <span className="text-xs font-semibold text-slate-400">
              Paso {activeStep.num} de 8 · {activeStep.shortTitle}
            </span>

            {activeStepNum < WIZARD_STEPS.length ? (
              <button
                type="button"
                onClick={() => setActiveStepNum((n) => Math.min(WIZARD_STEPS.length, n + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition"
              >
                Siguiente Paso
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateToTool("analytics-rmta")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
              >
                Ver Resultados y Métricas
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
