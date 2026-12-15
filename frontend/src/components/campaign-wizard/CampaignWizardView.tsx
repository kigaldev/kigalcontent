"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardPaste,
  Copy,
  FileDown,
  RefreshCw,
  Save,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { apiClient, type InspirationReferenceItem } from "@/lib/api";
import {
  buildExternalStepPrompt,
  buildFullCampaignBriefMarkdown,
} from "@/lib/externalAiPrompts";
import { useEngineStore } from "@/store/useEngineStore";
import type { CreatorModalTab } from "@/components/ProfileBubbleMenu";
import { TeleprompterModal } from "@/components/TeleprompterModal";
import type {
  BlogArticlePayload,
  BlogTargetSite,
  CampaignKit,
  CampaignStepId,
  ContentProject,
  PublishedChannelStatus,
  ReelItemPayload,
  TwoColumnScriptBlock,
} from "@/types/engine";
import { ImportImprovedResultModal } from "./ImportImprovedResultModal";
import { StepPublishTracker } from "./StepPublishTracker";
import { Step1BlogArticle } from "./Step1BlogArticle";
import { Step2LinkedInAdapt } from "./Step2LinkedInAdapt";
import { Step3ReelsProduction } from "./Step3ReelsProduction";
import { Step4InstagramCarousel } from "./Step4InstagramCarousel";
import { Step5EmailNewsletter } from "./Step5EmailNewsletter";
import { Step6InstagramStories } from "./Step6InstagramStories";
import { Step7GoogleBusiness } from "./Step7GoogleBusiness";
import { Step8TwitterX } from "./Step8TwitterX";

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
    setSelectedProjectId,
    navigateToTool,
    showToast,
  } = useEngineStore(
    useShallow((s) => ({
      projects: s.projects,
      selectedDetail: s.selectedDetail,
      selectedProjectId: s.selectedProjectId,
      creatorProfile: s.creatorProfile,
      setSelectedProjectId: s.setSelectedProjectId,
      navigateToTool: s.navigateToTool,
      showToast: s.showToast,
    }))
  );

  const projectId = selectedProjectId || selectedDetail?.project?.id;
  const activeProject =
    projects.find((p) => p.id === projectId) ?? selectedDetail?.project ?? null;
  const creatorName = creatorProfile?.name || "Kike Gallego";
  const creatorNiche = creatorProfile?.niche || "Digitalización, automatización e IA aplicada a pymes";
  const creatorIcp = creatorProfile?.ideal_customer_profile || "Dueños y gerentes de pymes";

  const [kit, setKit] = useState<CampaignKit | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creatingManualIdea, setCreatingManualIdea] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [generatingStep, setGeneratingStep] = useState<CampaignStepId | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generatingCover, setGeneratingCover] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [twitterMode, setTwitterMode] = useState<"single" | "thread">("thread");
  const [twitterThreadCount, setTwitterThreadCount] = useState<2 | 3>(3);
  const [inspirations, setInspirations] = useState<InspirationReferenceItem[]>([]);
  const [selectedInspirationIds, setSelectedInspirationIds] = useState<string[]>([]);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [instructionsMap, setInstructionsMap] = useState<Record<CampaignStepId, string>>({
    article: "",
    linkedin: "",
    reels: "",
    carousel: "",
    email: "",
    stories: "",
    gmb: "",
    twitter: "",
  });
  const [teleprompterReel, setTeleprompterReel] = useState<ReelItemPayload | null>(null);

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
        err instanceof Error ? err.message : "No se pudo cargar la fábrica de contenido";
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
    return () => {
      active = false;
    };
  }, []);

  const handleToggleInspiration = (id: string) => {
    setSelectedInspirationIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedInspirations = inspirations.filter((item) =>
    selectedInspirationIds.includes(item.id)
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

  const handleSaveKit = async (overrideKit?: CampaignKit) => {
    const target = overrideKit || kit;
    if (!projectId || !target) return;
    setSaving(true);
    try {
      const saved = await apiClient.updateCampaignKit(projectId, {
        article_slug: target.article_slug,
        article_url: target.article_url,
        article_status: target.article_status,
        article_payload: target.article_payload,
        linkedin_payload: target.linkedin_payload,
        reels_payload: target.reels_payload,
        carousel_payload: target.carousel_payload,
        email_payload: target.email_payload,
        stories_payload: target.stories_payload,
        gmb_payload: target.gmb_payload,
        twitter_payload: target.twitter_payload,
        published_channels: target.published_channels,
      });
      setKit(saved);
      showToast("success", "Cambios guardados.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateStep = async (
    step: CampaignStepId,
    overrideProjectId?: string,
    overrideTwitter?: { mode: "single" | "thread"; count: 2 | 3 }
  ) => {
    const targetId = overrideProjectId || projectId;
    if (!targetId) return;
    setGeneratingStep(step);
    try {
      if (kit && !overrideProjectId) {
        await apiClient.updateCampaignKit(targetId, {
          article_url: kit.article_url,
          article_payload: kit.article_payload,
        });
      }
      const res = await apiClient.generateCampaignStep(targetId, {
        step,
        instructions: instructionsMap[step] || "",
        reel_count: 3,
        story_count: 4,
        slide_count: 7,
        twitter_mode: overrideTwitter?.mode ?? twitterMode,
        thread_count: overrideTwitter?.count ?? twitterThreadCount,
        target_site: step === "article" ? kit?.article_payload?.target_site : undefined,
      });
      setKit(res.kit);
      showToast(
        "success",
        res.used_ai_llm
          ? `Paso generado con ${res.engine}.`
          : "Borrador generado en modo instantáneo (revisa tu Motor IA si prefieres IA en la nube)."
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error al generar paso con IA");
    } finally {
      setGeneratingStep(null);
    }
  };

  const handleSelectProject = (proj: ContentProject, autoGenerate = false) => {
    setSelectedProjectId(proj.id);
    setActiveStepIdx(0);
    showToast(
      "info",
      autoGenerate
        ? `Idea seleccionada (${proj.asset_code}). Redactando artículo con IA...`
        : `Idea cargada: ${proj.working_title}`
    );
    if (autoGenerate) {
      void handleGenerateStep("article", proj.id);
    }
  };

  const handleCreateManualIdea = async (
    title: string,
    notes: string,
    autoGenerate = false
  ): Promise<boolean> => {
    setCreatingManualIdea(true);
    try {
      const created = await apiClient.createProject({
        working_title: title,
        target_duration: "STANDARD_SHORT",
        conversion_goal: "EMAIL_LEAD_CAPTURE",
        tam_classification: "CORE_80",
        impact: 8.5,
        confidence: 8.5,
        ease: 8.5,
        context_notes: notes,
        source_origin: "manual",
        target_platforms: ["LinkedIn", "Instagram", "YouTube", "TikTok"],
        content_format: "TEXT_AND_VIDEO",
      });
      setSelectedProjectId(created.id);
      await onRefresh();
      setActiveStepIdx(0);
      showToast(
        "success",
        autoGenerate
          ? `Idea manual creada (${created.asset_code}). Redactando artículo con IA...`
          : `Idea manual creada (${created.asset_code}).`
      );
      if (autoGenerate) {
        void handleGenerateStep("article", created.id);
      }
      return true;
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "No se pudo crear la idea manual"
      );
      return false;
    } finally {
      setCreatingManualIdea(false);
    }
  };

  const handleGenerateAllSteps = async () => {
    if (!projectId) return;
    setRunningAll(true);
    try {
      for (const s of WIZARD_STEPS) {
        setActiveStepIdx(s.num - 1);
        setGeneratingStep(s.id);
        const res = await apiClient.generateCampaignStep(projectId, {
          step: s.id,
          instructions: instructionsMap[s.id] || "",
          reel_count: 3,
          story_count: 4,
          slide_count: 7,
          twitter_mode: twitterMode,
          thread_count: twitterThreadCount,
        });
        setKit(res.kit);
      }
      setActiveStepIdx(0);
      showToast("success", "🎉 Los 8 pasos de la campaña han sido generados desde la idea.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error durante la generación automática");
    } finally {
      setGeneratingStep(null);
      setRunningAll(false);
    }
  };

  const handleGenerateCover = async () => {
    if (!kit || !projectId) return;
    setGeneratingCover(true);
    try {
      const res = await apiClient.generateSocialVisual({
        title: kit.article_payload.title || selectedDetail?.project?.working_title || "Kigaldev",
        body: kit.article_payload.answer_first || kit.article_payload.description || "",
        channel: "LinkedIn",
        visual_type: "INFOGRAPHIC",
        provider: "z_image",
        prompt: kit.article_payload.cover_image_prompt,
        auto_enhance_prompt: false,
      });
      const nextKit: CampaignKit = {
        ...kit,
        article_payload: { ...kit.article_payload, cover_image_url: res.image_url },
      };
      setKit(nextKit);
      await apiClient.updateCampaignKit(projectId, { article_payload: nextKit.article_payload });
      showToast("success", `Imagen generada (${res.provider}).`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "No se pudo generar la portada");
    } finally {
      setGeneratingCover(false);
    }
  };

  if (!projectId) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-cyan-500/35 bg-slate-900/90 p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Paso 0 · Voz de Marca
            </span>
            <p className="text-sm font-bold text-white mt-0.5">
              {creatorProfile?.niche?.trim()
                ? `${creatorName} · ${creatorProfile.niche}`
                : "Configura tu marca, tono y casos reales antes de empezar"}
            </p>
          </div>
          {onOpenProfile && (
            <button
              type="button"
              onClick={() => onOpenProfile("general")}
              className="px-4 py-2 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-bold text-cyan-200 transition"
            >
              Editar Voz de Marca
            </button>
          )}
        </div>

        <Step1BlogArticle
          projects={projects}
          activeProject={null}
          creatingManualIdea={creatingManualIdea}
          openManualIdeaSignal={openManualIdeaSignal}
          onSelectProject={handleSelectProject}
          onCreateManualIdea={handleCreateManualIdea}
          article={{}}
          articleSlug=""
          articleUrl=""
          articleStatus="DRAFT"
          generating={generatingStep === "article"}
          generatingImage={generatingCover}
          copiedKey={copiedKey}
          instructions={instructionsMap.article}
          onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, article: v }))}
          onChangeArticle={() => {}}
          onSelectTargetSite={() => {}}
          onChangeSlug={() => {}}
          onChangeUrl={() => {}}
          onGenerate={() => {}}
          onGenerateCover={() => {}}
          onDownloadMarkdown={() => {}}
          onCopy={(k, t, l) => void handleCopy(k, t, l)}
        />
      </div>
    );
  }

  const isStepDone = (id: CampaignStepId): boolean => {
    if (!kit) return false;
    switch (id) {
      case "article":
        return Boolean(kit.article_payload?.body_markdown);
      case "linkedin":
        return Boolean(kit.linkedin_payload?.post_body);
      case "reels":
        return Boolean(kit.reels_payload?.length);
      case "carousel":
        return Boolean(kit.carousel_payload?.slides?.length);
      case "email":
        return Boolean(kit.email_payload?.body_markdown);
      case "stories":
        return Boolean(kit.stories_payload?.length);
      case "gmb":
        return Boolean(kit.gmb_payload?.summary_text);
      case "twitter":
        return Boolean(kit.twitter_payload?.tweets?.some((t) => t.trim()));
    }
  };

  const buildCurrentArticleMarkdown = (): string => {
    if (!kit) return "";
    const art = kit.article_payload;
    const esc = (v: string) => (v || "").replace(/\r?\n/g, " ").replace(/"/g, '\\"');
    return [
      "---",
      `title: "${esc(art.title || "")}"`,
      `seoTitle: "${esc(art.seo_title || "")}"`,
      `description: "${esc(art.description || "")}"`,
      `answerFirst: "${esc(art.answer_first || "")}"`,
      `date: "${esc(art.date || new Date().toISOString().slice(0, 10))}"`,
      `keyword: "${esc(art.keyword || "")}"`,
      `servicioRelacionado: "${esc(art.servicio_relacionado || "/servicios/automatizacion-operaciones")}"`,
      `casoRelacionado: "${esc(art.caso_relacionado || "/casos")}"`,
      "---",
      "",
      art.body_markdown || "",
    ].join("\n");
  };

  const handleDownloadFullBrief = () => {
    if (!kit) return;
    const md = buildFullCampaignBriefMarkdown({
      kit,
      projectTitle: activeProject?.working_title || "Campaña KigalContent",
      assetCode: activeProject?.asset_code || "KC",
      creatorName,
      niche: creatorNiche,
      icp: creatorIcp,
      inspirations: selectedInspirations,
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kit.article_slug || "campana"}-brief-8-pasos.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("success", "Brief completo de los 8 pasos descargado (.md).");
  };

  const handleApplyImportedResult = (patch: Partial<CampaignKit>, summary: string) => {
    if (!kit) return;
    const nextKit: CampaignKit = { ...kit, ...patch };
    setKit(nextKit);
    void handleSaveKit(nextKit);
    showToast("success", summary);
  };

  const handleUpdatePublishStatus = async (
    stepId: CampaignStepId,
    nextStatus: PublishedChannelStatus
  ) => {
    if (!kit || !projectId) return;
    const nextChannels = {
      ...(kit.published_channels || {}),
      [stepId]: nextStatus,
    };
    const nextKit: CampaignKit = {
      ...kit,
      published_channels: nextChannels,
      article_status:
        stepId === "article"
          ? nextStatus.published
            ? "PUBLISHED"
            : "DRAFT"
          : kit.article_status,
    };
    setKit(nextKit);
    try {
      const saved = await apiClient.updateCampaignKit(projectId, {
        published_channels: nextChannels,
      });
      setKit(saved);
      await onRefresh();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "No se pudo guardar el estado de publicación"
      );
    }
  };

  const handleDownloadMarkdown = () => {
    if (!kit) return;
    const md = buildCurrentArticleMarkdown();
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kit.article_slug || "articulo"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeStep = WIZARD_STEPS[activeStepIdx];
  const completedStepsCount = WIZARD_STEPS.filter((st) => isStepDone(st.id)).length;
  const publishedStepsCount = WIZARD_STEPS.filter((st) =>
    Boolean(kit?.published_channels?.[st.id]?.published || (st.id === "article" && kit?.article_status === "PUBLISHED"))
  ).length;
  const nextPendingStepIdx = WIZARD_STEPS.findIndex((st) => !isStepDone(st.id));
  const hasBrandVoice = Boolean(creatorProfile?.niche?.trim());

  return (
    <div className="space-y-5">
      {/* Guided Top Bar & 8-Step Stepper */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 sm:p-5 space-y-4 shadow-xl">
        {/* Rescued from Guide: Smart Progress + Brand Voice (Paso 0) Quick Access */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/90">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1 font-bold text-cyan-200">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              Progreso: {completedStepsCount}/8 listos · {publishedStepsCount}/8 publicados
            </span>
            {nextPendingStepIdx >= 0 && (
              <button
                type="button"
                onClick={() => setActiveStepIdx(nextPendingStepIdx)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-[#050811] hover:border-cyan-400/50 px-3 py-1 text-[11px] font-semibold text-slate-300 hover:text-white transition"
              >
                <span>Siguiente pendiente: Paso {WIZARD_STEPS[nextPendingStepIdx].num} ({WIZARD_STEPS[nextPendingStepIdx].shortTitle})</span>
                <ArrowRight className="w-3 h-3 text-cyan-300" />
              </button>
            )}
          </div>

          {onOpenProfile && (
            <button
              type="button"
              onClick={() => onOpenProfile("general")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                hasBrandVoice
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-amber-500/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
              }`}
              title="Editar voz de marca, tono, cliente ideal y casos reales (Paso 0)"
            >
              <span>{hasBrandVoice ? "✓ Voz de Marca:" : "⚠ Configura tu Marca:"}</span>
              <span className="text-white">{creatorName}</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-xs font-bold">
                {activeProject?.asset_code || "CAMPAÑA"}
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {activeProject?.working_title || "Fábrica de Contenido en 8 Pasos"}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Sigue los 8 pasos en orden o pulsa &ldquo;Generar los 8 Pasos Automáticamente&rdquo; para crear el pack completo en minutos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!kit}
              onClick={() => {
                if (!kit) return;
                const promptText = buildExternalStepPrompt({
                  step: activeStep.id,
                  kit,
                  projectTitle: activeProject?.working_title || "Campaña KigalContent",
                  assetCode: activeProject?.asset_code || "KC",
                  creatorName,
                  niche: creatorNiche,
                  icp: creatorIcp,
                  twitterMode,
                  threadCount: twitterThreadCount,
                  intent: "improve",
                  inspirations: selectedInspirations,
                });
                void handleCopy(
                  `ext-improve-${activeStep.id}`,
                  promptText,
                  `Prompt para mejorar borrador en Claude / ChatGPT (Paso ${activeStep.num})`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-bold text-xs transition disabled:opacity-50"
              title="Copia el borrador actual con reglas Anti-Slop para pulirlo en tu chat de Claude, ChatGPT o Gemini y pegarlo de vuelta"
            >
              {copiedKey === `ext-improve-${activeStep.id}` ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Mejorar en Claude / ChatGPT
            </button>

            <button
              type="button"
              disabled={!kit}
              onClick={() => {
                if (!kit) return;
                const promptText = buildExternalStepPrompt({
                  step: activeStep.id,
                  kit,
                  projectTitle: activeProject?.working_title || "Campaña KigalContent",
                  assetCode: activeProject?.asset_code || "KC",
                  creatorName,
                  niche: creatorNiche,
                  icp: creatorIcp,
                  twitterMode,
                  threadCount: twitterThreadCount,
                  intent: "execute",
                  inspirations: selectedInspirations,
                });
                void handleCopy(
                  `ext-exec-${activeStep.id}`,
                  promptText,
                  `Prompt multiagente de ejecución para Claude Code / Codex (Paso ${activeStep.num})`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-400/50 bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 font-bold text-xs transition disabled:opacity-50"
              title="Copia instrucciones completas con agentes, skills, repositorio local y referencias de inspiración"
            >
              {copiedKey === `ext-exec-${activeStep.id}` ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Terminal className="w-3.5 h-3.5" />
              )}
              Ejecutar en Claude Code / Codex
            </button>

            <button
              type="button"
              disabled={!kit}
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:border-cyan-400 text-slate-100 font-bold text-xs transition disabled:opacity-50"
              title="Pega lo que te devolvió Claude, ChatGPT, Gemini o Codex para actualizar este paso"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-cyan-300" />
              Pegar Mejorado
            </button>

            <button
              type="button"
              disabled={!kit}
              onClick={handleDownloadFullBrief}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:border-amber-400 text-slate-200 font-bold text-xs transition disabled:opacity-50"
              title="Descarga toda la campaña (Pasos 1 al 8 + Inspiración) en un único archivo .md"
            >
              <FileDown className="w-3.5 h-3.5 text-amber-300" />
              Brief (.md)
            </button>

            <button
              type="button"
              disabled={runningAll || loading}
              onClick={() => void handleGenerateAllSteps()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-bold text-xs transition shadow disabled:opacity-60"
            >
              <Zap className="w-3.5 h-3.5" />
              {runningAll ? "Generando los 8 pasos..." : "Generar los 8 Pasos"}
            </button>

            <button
              type="button"
              disabled={saving || !kit}
              onClick={() => void handleSaveKit()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </div>

        {/* 8 Step Pill Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {WIZARD_STEPS.map((st, idx) => {
            const selected = idx === activeStepIdx;
            const done = isStepDone(st.id);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStepIdx(idx)}
                className={`rounded-xl border px-3 py-2.5 text-left transition flex items-center gap-2 ${
                  selected
                    ? "border-cyan-400 bg-cyan-500/20 text-white shadow-md"
                    : done
                      ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200 hover:border-emerald-400"
                      : "border-slate-700 bg-[#050811] text-slate-400 hover:border-slate-500 hover:text-white"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    selected
                      ? "bg-cyan-400 text-slate-950"
                      : done
                        ? "bg-emerald-500 text-slate-950"
                        : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {done && !selected ? <Check className="w-3.5 h-3.5" /> : st.num}
                </span>
                <span className="text-xs font-bold truncate">{st.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Step Content */}
      {loading ? (
        <div className="rounded-2xl border border-slate-700/80 bg-slate-900/70 p-12 text-center text-sm text-slate-300">
          Cargando campaña omnicanal...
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
            <p className="text-xs text-slate-300">
              Si acabas de actualizar KigalContent, espera 1–2 minutos a que termine el despliegue del backend en Railway y pulsa Reintentar.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void loadKit()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => navigateToTool("connections-apis")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-600 bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition"
            >
              Revisar Ajustes / Motor IA
            </button>
          </div>
        </div>
      ) : (
        <>
          {activeStep.id === "article" && (
            <Step1BlogArticle
              projects={projects}
              activeProject={activeProject}
              creatingManualIdea={creatingManualIdea}
              openManualIdeaSignal={openManualIdeaSignal}
              onSelectProject={handleSelectProject}
              onCreateManualIdea={handleCreateManualIdea}
              article={kit.article_payload}
              articleSlug={kit.article_slug}
              articleUrl={kit.article_url}
              articleStatus={kit.article_status}
              generating={generatingStep === "article"}
              generatingImage={generatingCover}
              copiedKey={copiedKey}
              instructions={instructionsMap.article}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, article: v }))}
              onChangeArticle={(next) => setKit({ ...kit, article_payload: next })}
              onSelectTargetSite={(_site: BlogTargetSite, nextArticle: BlogArticlePayload, nextUrl: string) =>
                setKit({
                  ...kit,
                  article_url: nextUrl,
                  article_payload: nextArticle,
                })
              }
              onChangeSlug={(slug) => setKit({ ...kit, article_slug: slug })}
              onChangeUrl={(url) => setKit({ ...kit, article_url: url })}
              onGenerate={() => void handleGenerateStep("article")}
              onGenerateCover={() => void handleGenerateCover()}
              onDownloadMarkdown={handleDownloadMarkdown}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
            />
          )}

          {activeStep.id === "linkedin" && (
            <Step2LinkedInAdapt
              linkedin={kit.linkedin_payload}
              articleUrl={kit.article_url}
              generating={generatingStep === "linkedin"}
              copiedKey={copiedKey}
              instructions={instructionsMap.linkedin}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, linkedin: v }))}
              onChangeLinkedin={(next) => setKit({ ...kit, linkedin_payload: next })}
              onGenerate={() => void handleGenerateStep("linkedin")}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
            />
          )}

          {activeStep.id === "reels" && (
            <Step3ReelsProduction
              projectId={projectId}
              projectTitle={activeProject?.working_title || "Campaña KigalContent"}
              assetCode={activeProject?.asset_code || "REEL"}
              creatorName={creatorName}
              niche={creatorNiche}
              articleUrl={kit.article_url}
              reels={kit.reels_payload}
              inspirations={inspirations}
              selectedInspirationIds={selectedInspirationIds}
              onToggleInspiration={handleToggleInspiration}
              generating={generatingStep === "reels"}
              copiedKey={copiedKey}
              instructions={instructionsMap.reels}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, reels: v }))}
              onChangeReels={(next) => setKit({ ...kit, reels_payload: next })}
              onGenerate={() => void handleGenerateStep("reels")}
              onOpenTeleprompter={(reel) => setTeleprompterReel(reel)}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
              onToast={showToast}
            />
          )}

          {activeStep.id === "carousel" && (
            <Step4InstagramCarousel
              carousel={kit.carousel_payload}
              articleUrl={kit.article_url}
              inspirations={inspirations}
              selectedInspirationIds={selectedInspirationIds}
              onToggleInspiration={handleToggleInspiration}
              generating={generatingStep === "carousel"}
              copiedKey={copiedKey}
              instructions={instructionsMap.carousel}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, carousel: v }))}
              onChangeCarousel={(next) => setKit({ ...kit, carousel_payload: next })}
              onGenerate={() => void handleGenerateStep("carousel")}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
              onCopyDesignPrompt={() => {
                const promptText = buildExternalStepPrompt({
                  step: "carousel",
                  kit,
                  projectTitle: activeProject?.working_title || "Campaña KigalContent",
                  assetCode: activeProject?.asset_code || "KC",
                  creatorName,
                  niche: creatorNiche,
                  icp: creatorIcp,
                  intent: "execute",
                  inspirations: selectedInspirations,
                });
                void handleCopy(
                  "step4-design-prompt",
                  promptText,
                  "Prompt de Diseño 1080×1350 para Claude Code / Codex"
                );
              }}
            />
          )}

          {activeStep.id === "email" && (
            <Step5EmailNewsletter
              email={kit.email_payload}
              articleUrl={kit.article_url}
              generating={generatingStep === "email"}
              copiedKey={copiedKey}
              instructions={instructionsMap.email}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, email: v }))}
              onChangeEmail={(next) => setKit({ ...kit, email_payload: next })}
              onGenerate={() => void handleGenerateStep("email")}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
            />
          )}

          {activeStep.id === "stories" && (
            <Step6InstagramStories
              stories={kit.stories_payload}
              articleUrl={kit.article_url}
              generating={generatingStep === "stories"}
              copiedKey={copiedKey}
              instructions={instructionsMap.stories}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, stories: v }))}
              onChangeStories={(next) => setKit({ ...kit, stories_payload: next })}
              onGenerate={() => void handleGenerateStep("stories")}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
            />
          )}

          {activeStep.id === "gmb" && (
            <Step7GoogleBusiness
              gmb={kit.gmb_payload}
              articleUrl={kit.article_url}
              generating={generatingStep === "gmb"}
              copiedKey={copiedKey}
              instructions={instructionsMap.gmb}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, gmb: v }))}
              onChangeGmb={(next) => setKit({ ...kit, gmb_payload: next })}
              onGenerate={() => void handleGenerateStep("gmb")}
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
            />
          )}

          {activeStep.id === "twitter" && (
            <Step8TwitterX
              twitter={kit.twitter_payload ?? {}}
              articleUrl={kit.article_url}
              twitterMode={twitterMode}
              threadCount={twitterThreadCount}
              generating={generatingStep === "twitter"}
              copiedKey={copiedKey}
              instructions={instructionsMap.twitter}
              onChangeMode={(m, c) => {
                setTwitterMode(m);
                setTwitterThreadCount(c);
              }}
              onChangeInstructions={(v) => setInstructionsMap((p) => ({ ...p, twitter: v }))}
              onChangeTwitter={(next) => setKit({ ...kit, twitter_payload: next })}
              onGenerate={(m, c) =>
                void handleGenerateStep(
                  "twitter",
                  undefined,
                  m && c ? { mode: m, count: c } : undefined
                )
              }
              onCopy={(k, t, l) => void handleCopy(k, t, l)}
            />
          )}

          {/* Per-Step Publish & URL Tracking Strip */}
          <StepPublishTracker
            stepId={activeStep.id}
            stepNum={activeStep.num}
            stepTitle={activeStep.shortTitle}
            status={
              kit.published_channels?.[activeStep.id] ??
              (activeStep.id === "article" && kit.article_status === "PUBLISHED"
                ? { published: true, published_url: kit.article_url }
                : undefined)
            }
            suggestedUrl={activeStep.id === "article" ? kit.article_url : ""}
            saving={saving}
            onUpdate={(nextStatus) => void handleUpdatePublishStatus(activeStep.id, nextStatus)}
          />

          {/* Bottom Stepper Navigation */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-700/80 bg-slate-900/85 px-4 py-3">
            <button
              type="button"
              disabled={activeStepIdx === 0}
              onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 bg-[#050811] text-xs font-bold text-slate-200 hover:border-cyan-400 disabled:opacity-40 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Paso Anterior
            </button>

            <span className="text-xs font-semibold text-slate-400">
              Paso {activeStep.num} de 8 · {activeStep.shortTitle}
            </span>

            {activeStepIdx < WIZARD_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setActiveStepIdx((i) => Math.min(WIZARD_STEPS.length - 1, i + 1))}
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

      {kit && (
        <ImportImprovedResultModal
          isOpen={isImportModalOpen}
          stepId={activeStep.id}
          stepNum={activeStep.num}
          stepTitle={activeStep.shortTitle}
          kit={kit}
          onClose={() => setIsImportModalOpen(false)}
          onApply={handleApplyImportedResult}
        />
      )}

      {teleprompterReel && (
        <TeleprompterModal
          isOpen={Boolean(teleprompterReel)}
          onClose={() => setTeleprompterReel(null)}
          title={teleprompterReel.angle_title || "Reel"}
          assetCode={selectedDetail?.project?.asset_code || "REEL"}
          initialWpm={140}
          selectedHookText={teleprompterReel.hook_0_3s}
          blocks={(teleprompterReel.blocks || []).map(
            (b): TwoColumnScriptBlock => ({
              block_id: b.block_id,
              section_label: b.section_label,
              timecode: b.timecode,
              visual_direction: b.visual_direction,
              b_roll_cue: "",
              on_screen_text: b.on_screen_text,
              audio_voiceover: b.audio_voiceover,
              sfx_cue: "",
              music_cue: "",
              pattern_interrupt_sec: 3,
              word_count: (b.audio_voiceover || "").split(/\s+/).filter(Boolean).length,
              estimated_seconds: 8,
              pacing_warning: false,
            })
          )}
        />
      )}
    </div>
  );
}
