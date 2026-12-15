"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  Globe,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
  Workflow,
} from "lucide-react";
import type { BlogArticlePayload, BlogTargetSite, ContentProject } from "@/types/engine";
import { apiClient } from "@/lib/api";
import { detectSpanishSlop, hasAbruptCutoff } from "@/lib/copyQuality";
import { BlogArticleReaderPreview } from "./BlogArticleReaderPreview";
import { StepQualityBar } from "./StepQualityBar";

const SITE_SERVICES: Record<
  BlogTargetSite,
  {
    domain: string;
    subtitle: string;
    publicBase: string;
    services: Array<{ path: string; label: string; ctaLabel: string }>;
  }
> = {
  kikegallego: {
    domain: "kikegallego.com",
    subtitle: "Estrategia empresarial, dirección y pymes",
    publicBase: "https://kikegallego.com/guias",
    services: [
      {
        path: "/analisis-ejecutivo",
        label: "Análisis Ejecutivo (Diagnóstico estratégico)",
        ctaLabel: "Solicitar Análisis Ejecutivo en kikegallego.com →",
      },
      {
        path: "/mapa-estrategico",
        label: "Mapa Estratégico Tecnológico",
        ctaLabel: "Ver Mapa Estratégico en kikegallego.com →",
      },
      {
        path: "/direccion-tecnologica",
        label: "Dirección Tecnológica (CTO Part-time)",
        ctaLabel: "Conocer Dirección Tecnológica en kikegallego.com →",
      },
      {
        path: "/consejero-de-cabecera",
        label: "Consejero de Cabecera",
        ctaLabel: "Ver Consejero de Cabecera en kikegallego.com →",
      },
      {
        path: "/formacion",
        label: "Formación para Equipos y Directivos",
        ctaLabel: "Solicitar Formación en kikegallego.com →",
      },
      {
        path: "/contacto",
        label: "Contacto directo",
        ctaLabel: "Hablar con Kike Gallego →",
      },
    ],
  },
  kigaldev: {
    domain: "kigaldev.com",
    subtitle: "Tecnología, IA aplicada, automatización y web",
    publicBase: "https://kigaldev.com/recursos",
    services: [
      {
        path: "/servicios/automatizacion-operaciones",
        label: "Automatización de Operaciones e IA",
        ctaLabel: "Ver Automatización de Operaciones en kigaldev.com →",
      },
      {
        path: "/servicios/conversion-web",
        label: "Web, CRO y Captación B2B",
        ctaLabel: "Ver Conversión Web en kigaldev.com →",
      },
      {
        path: "/recursos/checklist-automatizacion",
        label: "Checklist de Automatización (Recurso)",
        ctaLabel: "Abrir Checklist de Automatización en kigaldev.com →",
      },
      {
        path: "/presupuesto",
        label: "Calculadora / Solicitud de Presupuesto",
        ctaLabel: "Calcular presupuesto en kigaldev.com →",
      },
      {
        path: "/contacto",
        label: "Contacto técnico Kigaldev",
        ctaLabel: "Contactar con Kigaldev →",
      },
    ],
  },
};

function recommendTargetSiteClient(title: string, notes = ""): BlogTargetSite {
  const hay = `${title} ${notes}`.toLowerCase();
  const strat = [
    "empresas españolas",
    "grandes compañías",
    "pyme",
    "pymes",
    "estrateg",
    "dirección",
    "directivo",
    "gerente",
    "ceo",
    "cto",
    "madurez",
    "competitividad",
    "adopción",
    "brecha",
    "consejero",
    "formación",
    "presupuesto",
    "%",
  ].reduce((acc, k) => (hay.includes(k) ? acc + 2 : acc), 0);
  const tech = [
    "automatiz",
    "onboarding",
    "n8n",
    "make.com",
    "webhook",
    "api",
    "código",
    "codigo",
    "software",
    "cro",
    "landing",
    "claude",
    "openai",
    "gemini",
    "ollama",
    "qwen",
    "workflow",
  ].reduce((acc, k) => (hay.includes(k) ? acc + 2 : acc), 0);
  return strat > tech ? "kikegallego" : "kigaldev";
}

function isN8nAutomationIdea(project: ContentProject): boolean {
  const origin = (project.source_origin || "").toLowerCase();
  if (!origin || origin === "manual") return false;
  return (
    origin.includes("radar") ||
    origin.includes("n8n") ||
    origin.includes("auto") ||
    origin.includes("webhook") ||
    origin.includes("rss")
  );
}

interface Step1BlogArticleProps {
  projects: ContentProject[];
  activeProject: ContentProject | null;
  creatingManualIdea: boolean;
  openManualIdeaSignal?: number;
  onSelectProject: (project: ContentProject, autoGenerate?: boolean) => void;
  onCreateManualIdea: (title: string, notes: string, autoGenerate?: boolean) => Promise<boolean>;
  article: BlogArticlePayload;
  articleSlug: string;
  articleUrl: string;
  articleStatus: string;
  generating: boolean;
  generatingImage: boolean;
  copiedKey?: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeArticle: (next: BlogArticlePayload) => void;
  onSelectTargetSite: (site: BlogTargetSite, nextArticle: BlogArticlePayload, nextUrl: string) => void;
  onChangeSlug: (slug: string) => void;
  onChangeUrl: (url: string) => void;
  onGenerate: () => void;
  onGenerateCover: () => void;
  onDownloadMarkdown: () => void;
  onCopy?: (key: string, text: string, label: string) => void;
}

export function Step1BlogArticle({
  projects,
  activeProject,
  creatingManualIdea,
  openManualIdeaSignal = 0,
  onSelectProject,
  onCreateManualIdea,
  article,
  articleSlug,
  articleUrl,
  articleStatus,
  generating,
  generatingImage,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeArticle,
  onSelectTargetSite,
  onChangeSlug,
  onChangeUrl,
  onGenerate,
  onGenerateCover,
  onDownloadMarkdown,
  onCopy,
}: Step1BlogArticleProps) {
  const [previewMode, setPreviewMode] = useState(false);
  const [showN8nIdeas, setShowN8nIdeas] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  useEffect(() => {
    if (openManualIdeaSignal > 0) {
      setShowManualForm(true);
      setShowN8nIdeas(false);
    }
  }, [openManualIdeaSignal]);
  const [ideaFilterMode, setIdeaFilterMode] = useState<"n8n" | "all">("n8n");
  const [ideaSearch, setIdeaSearch] = useState("");
  const [researchInput, setResearchInput] = useState("");
  const [researchingWeb, setResearchingWeb] = useState(false);
  const [researchResult, setResearchResult] = useState<{
    provider: string;
    sources: Array<{ title: string; url: string; snippet: string }>;
    error?: string;
  } | null>(null);

  const handleResearchWeb = async () => {
    if (!activeProject) return;
    const raw = researchInput.trim();
    const isUrl = /^https?:\/\//i.test(raw);
    setResearchingWeb(true);
    setResearchResult(null);
    try {
      const res = await apiClient.researchCampaignTopic(activeProject.id, {
        url: isUrl ? raw : undefined,
        query: isUrl ? undefined : raw || activeProject.working_title,
        append_to_notes: true,
      });
      setResearchResult({
        provider: res.provider,
        sources: res.sources || [],
      });
    } catch (err) {
      setResearchResult({
        provider: "error",
        sources: [],
        error: err instanceof Error ? err.message : "No se pudo investigar la web.",
      });
    } finally {
      setResearchingWeb(false);
    }
  };
  const [manualTitle, setManualTitle] = useState("");
  const [manualNotes, setManualNotes] = useState("");

  const recommendedSite = useMemo(
    () =>
      recommendTargetSiteClient(
        activeProject?.working_title || article.title || "",
        activeProject?.context_notes || ""
      ),
    [activeProject, article.title]
  );
  const activeSite: BlogTargetSite = article.target_site ?? recommendedSite;
  const siteCatalog = SITE_SERVICES[activeSite];
  const faqs = article.faq_items ?? [];

  const bodyText = article.body_markdown ?? "";
  const liveWordCount = bodyText.trim() ? bodyText.trim().split(/\s+/).length : 0;
  const liveAnswerWords = (article.answer_first ?? "").trim()
    ? (article.answer_first ?? "").trim().split(/\s+/).length
    : 0;
  const liveH2Count = (bodyText.match(/^##\s+/gm) || []).length;
  const liveHasCta = /\/servicios|\/contacto|\/analisis-ejecutivo|\/mapa-estrategico|\/direccion-tecnologica|\/consejero-de-cabecera|\/formacion|kikegallego\.com|kigaldev\.com/i.test(
    bodyText
  );
  const liveHasFaqInBody = /preguntas frecuentes|###\s+¿/i.test(bodyText);
  const liveSlopMatches = useMemo(
    () => detectSpanishSlop(`${article.answer_first ?? ""}\n${bodyText}`),
    [article.answer_first, bodyText]
  );
  const liveCutoff = useMemo(() => hasAbruptCutoff(bodyText), [bodyText]);

  const checks = {
    seo_title_ok: (article.seo_title ?? "").trim().length >= 10 && (article.seo_title ?? "").trim().length <= 65,
    answer_first_ok: liveAnswerWords >= 25 && liveAnswerWords <= 75,
    min_words_ok: liveWordCount >= 500,
    structure_ok: liveH2Count >= 3 && liveWordCount >= 500,
    cta_ok: liveHasCta,
    faq_ok: faqs.length >= 2 && liveHasFaqInBody,
    anti_slop_ok: liveSlopMatches.length === 0 && !liveCutoff,
  };

  const n8nIdeas = useMemo(() => projects.filter(isN8nAutomationIdea), [projects]);

  const visibleIdeas = useMemo(() => {
    const base = ideaFilterMode === "n8n" && n8nIdeas.length > 0 ? n8nIdeas : projects;
    const q = ideaSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.working_title.toLowerCase().includes(q) ||
        p.asset_code.toLowerCase().includes(q) ||
        (p.context_notes || "").toLowerCase().includes(q)
    );
  }, [ideaFilterMode, ideaSearch, n8nIdeas, projects]);

  const handleSubmitManual = async (autoGenerate: boolean) => {
    const cleanTitle = manualTitle.trim();
    if (!cleanTitle) return;
    const ok = await onCreateManualIdea(cleanTitle, manualNotes.trim(), autoGenerate);
    if (ok) {
      setManualTitle("");
      setManualNotes("");
      setShowManualForm(false);
    }
  };

  const updateField = <K extends keyof BlogArticlePayload>(key: K, val: BlogArticlePayload[K]) => {
    onChangeArticle({ ...article, [key]: val });
  };

  const handlePickSite = (site: BlogTargetSite) => {
    const cfg = SITE_SERVICES[site];
    const defaultSrv = cfg.services[0];
    const slug = articleSlug || article.slug || "articulo";
    const nextUrl = `${cfg.publicBase}/${slug}`;
    const nextArticle: BlogArticlePayload = {
      ...article,
      target_site: site,
      target_site_reason:
        site === recommendedSite
          ? `Recomendado para esta temática (${cfg.subtitle}).`
          : `Elegido manualmente: ${cfg.domain}.`,
      servicio_relacionado: defaultSrv.path,
      cta_label: defaultSrv.ctaLabel,
      cta_url: `https://${cfg.domain}${defaultSrv.path}`,
    };
    onSelectTargetSite(site, nextArticle, nextUrl);
  };

  const handleSelectServiceCta = (servicePath: string) => {
    const found = siteCatalog.services.find((s) => s.path === servicePath) || siteCatalog.services[0];
    const fullCtaUrl = `https://${siteCatalog.domain}${found.path}`;
    onChangeArticle({
      ...article,
      servicio_relacionado: found.path,
      cta_label: found.ctaLabel,
      cta_url: fullCtaUrl,
    });
  };

  const handleSyncCtaIntoBody = () => {
    const found =
      siteCatalog.services.find((s) => s.path === article.servicio_relacionado) ||
      siteCatalog.services[0];
    const fullCtaUrl = `https://${siteCatalog.domain}${found.path}`;
    const ctaTitle =
      activeSite === "kikegallego"
        ? "Da el siguiente paso con criterio directivo"
        : "¿Quieres implantar esto en tu empresa?";
    const ctaBlock = [
      "---",
      "",
      `## ${ctaTitle}`,
      "",
      `Si quieres aplicar este enfoque en tu empresa con una hoja de ruta clara y medible, puedes revisar nuestro servicio de **${found.label}** o contarnos tu situación actual.`,
      "",
      `**[${found.ctaLabel}](${fullCtaUrl})** · También puedes **[contactar directamente](/contacto)**.`,
    ].join("\n");

    // Strip any previous CTA heading we generated before re-inserting cleanly before FAQ
    let cleaned = bodyText
      .replace(/\n*---\n+##\s+(?:Da el siguiente paso con criterio directivo|¿Quieres implantar esto en tu empresa\?)[\s\S]*?(?=\n+##\s+Preguntas frecuentes|$)/gi, "")
      .trim();

    const faqMatch = cleaned.match(/\n*---\n+##\s+Preguntas frecuentes\b|\n+##\s+Preguntas frecuentes\b/i);
    if (faqMatch && faqMatch.index !== undefined) {
      const idx = faqMatch.index;
      cleaned = `${cleaned.slice(0, idx).trim()}\n\n${ctaBlock}\n\n${cleaned.slice(idx).trim()}`;
    } else {
      cleaned = `${cleaned}\n\n${ctaBlock}`.trim();
    }
    onChangeArticle({
      ...article,
      servicio_relacionado: found.path,
      cta_label: found.ctaLabel,
      cta_url: fullCtaUrl,
      body_markdown: cleaned,
    });
  };

  const handleSyncFaqsIntoBody = (nextFaqs = faqs) => {
    const valid = nextFaqs.filter((f) => f.question.trim() && f.answer.trim());
    if (valid.length === 0) return;
    const faqSection = [
      "---",
      "",
      "## Preguntas frecuentes",
      "",
      ...valid.map((f) => `### ${f.question.trim()}\n\n${f.answer.trim()}\n`),
    ].join("\n");

    const cleaned = bodyText
      .replace(/(?:\n*---\n+)?\n*##\s+Preguntas frecuentes[\s\S]*$/i, "")
      .trim();
    const updatedBody = cleaned ? `${cleaned}\n\n${faqSection}`.trim() : faqSection.trim();
    onChangeArticle({
      ...article,
      faq_items: valid,
      body_markdown: updatedBody,
    });
  };

  return (
    <div className="space-y-5">
      {/* Idea Source Picker: n8n Automation List OR Manual Mode */}
      <div className="rounded-2xl border border-cyan-500/35 bg-slate-900/90 p-4 sm:p-5 space-y-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Origen de la idea
              </span>
              {activeProject && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    isN8nAutomationIdea(activeProject)
                      ? "bg-cyan-500/15 text-cyan-200 border-cyan-400/40"
                      : "bg-slate-800 text-slate-300 border-slate-600"
                  }`}
                >
                  {isN8nAutomationIdea(activeProject) ? "⚡ Idea de n8n" : "✍️ Modo Manual"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Elige una idea recibida automáticamente desde <strong>n8n</strong> o continúa de forma <strong>manual</strong> con esta idea (o crea una nueva).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowN8nIdeas((prev) => !prev);
                setShowManualForm(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                showN8nIdeas
                  ? "bg-cyan-500/20 border-cyan-400 text-white"
                  : "bg-cyan-500/10 hover:bg-cyan-500/20 border-cyan-400/40 text-cyan-200"
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              <span>Ideas de n8n ({n8nIdeas.length})</span>
              {showN8nIdeas ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowManualForm((prev) => !prev);
                setShowN8nIdeas(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                showManualForm
                  ? "bg-amber-500/20 border-amber-400 text-white"
                  : "bg-slate-800/90 hover:bg-slate-800 border-slate-600 text-slate-200"
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
              <span>{showManualForm ? "Cerrar manual" : "+ Nueva idea manual"}</span>
            </button>
          </div>
        </div>

        {/* Collapsible n8n Ideas Dropdown List */}
        {showN8nIdeas && (
          <div className="rounded-xl border border-slate-700/80 bg-[#050811] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ideaSearch}
                  onChange={(e) => setIdeaSearch(e.target.value)}
                  placeholder="Buscar por tema, palabra clave o código..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setIdeaFilterMode("n8n")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    ideaFilterMode === "n8n"
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
                      : "bg-slate-900 text-slate-400 border border-slate-700 hover:text-white"
                  }`}
                >
                  Solo n8n ({n8nIdeas.length})
                </button>
                <button
                  type="button"
                  onClick={() => setIdeaFilterMode("all")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    ideaFilterMode === "all"
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
                      : "bg-slate-900 text-slate-400 border border-slate-700 hover:text-white"
                  }`}
                >
                  Todas ({projects.length})
                </button>
              </div>
            </div>

            {visibleIdeas.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No hay ideas que coincidan con tu búsqueda.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {visibleIdeas.map((proj) => {
                  const isCurrent = activeProject?.id === proj.id;
                  const fromN8n = isN8nAutomationIdea(proj);
                  return (
                    <div
                      key={proj.id}
                      className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
                        isCurrent
                          ? "border-cyan-400 bg-cyan-950/35"
                          : "border-slate-800 bg-slate-900/70 hover:border-slate-600"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[10px] font-bold">
                            {proj.asset_code}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 text-[10px]">
                            {fromN8n ? "⚡ Radar n8n" : proj.source_origin || "Manual"}
                          </span>
                          {typeof proj.ice_score === "number" && proj.ice_score > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                              ICE {proj.ice_score.toFixed(1)}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-bold">
                              Activa ahora
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-white leading-snug">
                          {proj.working_title}
                        </p>
                        {proj.context_notes && (
                          <p className="text-[11px] text-slate-400 line-clamp-1">
                            {proj.context_notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(proj, false);
                            setShowN8nIdeas(false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold transition"
                        >
                          Seleccionar
                        </button>
                        <button
                          type="button"
                          disabled={generating}
                          onClick={() => {
                            onSelectProject(proj, true);
                            setShowN8nIdeas(false);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[11px] font-bold transition disabled:opacity-60"
                        >
                          <Sparkles className="w-3 h-3" />
                          Empezar con IA
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Collapsible New Manual Idea Form */}
        {showManualForm && (
          <div className="rounded-xl border border-amber-500/35 bg-[#050811] p-3.5 space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-300">
                Título o tema de tu nueva idea manual
              </span>
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Ej: Cómo automatizar presupuestos en una pyme en 15 minutos"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-300">
                Notas o enfoque (opcional)
              </span>
              <textarea
                rows={2}
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Ej: Incluye un caso real de ahorro de 4 horas semanales y CTA hacia asesoría."
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={creatingManualIdea || !manualTitle.trim()}
                onClick={() => void handleSubmitManual(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition disabled:opacity-50"
              >
                {creatingManualIdea ? "Creando..." : "Crear y editar a mano"}
              </button>
              <button
                type="button"
                disabled={creatingManualIdea || !manualTitle.trim()}
                onClick={() => void handleSubmitManual(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {creatingManualIdea ? "Creando..." : "Crear y Redactar con IA"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Destination Website Picker (kikegallego.com vs kigaldev.com) */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Web donde se publicará este artículo
            </span>
            <p className="text-xs text-slate-300 mt-0.5">
              Los temas <strong>estratégicos y directivos</strong> van a <code className="text-amber-300">kikegallego.com</code>; los de <strong>tecnología, automatización e IA</strong> van a <code className="text-cyan-300">kigaldev.com</code>.
            </p>
          </div>
          {article.target_site_reason && (
            <span className="text-[11px] text-slate-300 bg-slate-800/80 border border-slate-700 px-2.5 py-1 rounded-full">
              {article.target_site_reason}
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-2.5">
          {(["kikegallego", "kigaldev"] as const).map((siteKey) => {
            const cfg = SITE_SERVICES[siteKey];
            const isSelected = activeSite === siteKey;
            const isRecommended = recommendedSite === siteKey;
            return (
              <button
                key={siteKey}
                type="button"
                onClick={() => handlePickSite(siteKey)}
                className={`rounded-xl border p-3.5 text-left transition flex items-start justify-between gap-3 ${
                  isSelected
                    ? siteKey === "kikegallego"
                      ? "border-amber-400 bg-amber-500/15 text-white shadow"
                      : "border-cyan-400 bg-cyan-500/15 text-white shadow"
                    : "border-slate-700 bg-[#050811] text-slate-300 hover:border-slate-500"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold">{cfg.domain}</span>
                    {isRecommended && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                        ✨ Recomendada
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{cfg.subtitle}</p>
                </div>
                <span
                  className={`mt-0.5 h-4 w-4 rounded-full border-2 shrink-0 ${
                    isSelected
                      ? siteKey === "kikegallego"
                        ? "border-amber-400 bg-amber-400"
                        : "border-cyan-400 bg-cyan-400"
                      : "border-slate-600"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Header + AI Generation Box */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Paso 1 de 8 · Fuente Principal
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5">
              Artículo SEO / GEO / AEO para tu Web
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Primero creamos un artículo completo en tu web (optimizado para Google y respuestas de IA). Todos los demás pasos partirán de aquí.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              articleStatus === "PUBLISHED"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                : "bg-slate-800 text-slate-300 border-slate-600"
            }`}
          >
            {articleStatus === "PUBLISHED" ? "✓ Publicado en Web" : "Borrador"}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="¿Qué quieres destacar o cambiar en el artículo? (opcional, ej: pon un ejemplo de tienda online)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950 font-bold text-sm transition shadow-md disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Redactando..." : article.body_markdown ? "Reescribir con IA" : "Redactar Artículo con IA"}
          </button>
        </div>

        {/* Conector Firecrawl / Web Reader para enriquecer con fuentes reales */}
        {activeProject && (
          <div className="rounded-xl bg-[#050811] border border-slate-800/90 p-3 space-y-2">
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300 shrink-0">
                <Globe className="w-4 h-4" />
                <span>Investigar fuentes reales (Firecrawl)</span>
              </div>
              <input
                type="text"
                value={researchInput}
                onChange={(e) => setResearchInput(e.target.value)}
                placeholder="Pega una URL de referencia o deja vacío para investigar el tema actual..."
                className="flex-1 rounded-lg bg-[#090F1E] border border-slate-700/80 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                disabled={researchingWeb}
                onClick={handleResearchWeb}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/35 text-cyan-200 text-xs font-semibold transition disabled:opacity-60 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                {researchingWeb ? "Buscando..." : "Extraer datos web"}
              </button>
            </div>
            {researchResult && (
              <div className="text-xs pt-1">
                {researchResult.error ? (
                  <p className="text-amber-300">{researchResult.error}</p>
                ) : (
                  <div className="space-y-1 text-emerald-300">
                    <p>
                      ✓ Datos añadidos al contexto del proyecto ({researchResult.provider === "firecrawl" ? "Firecrawl API" : "Web Reader integrado"}). Ya puedes pulsar &quot;Redactar Artículo con IA&quot;.
                    </p>
                    {researchResult.sources.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                        {researchResult.sources.map((s, idx) =>
                          s.url ? (
                            <a
                              key={idx}
                              href={s.url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline decoration-cyan-500/50 hover:text-cyan-200 truncate max-w-[260px]"
                            >
                              {s.title || s.url}
                            </a>
                          ) : (
                            <span key={idx}>{s.title}</span>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Simple Traffic-Light SEO / GEO / AEO + Anti-Slop Strip */}
        <StepQualityBar
          title="Nota SEO/GEO"
          checks={[
            { label: `${liveWordCount}/500+ palabras`, ok: checks.min_words_ok },
            { label: "Título Google", ok: checks.seo_title_ok },
            { label: "Respuesta IA (AEO)", ok: checks.answer_first_ok },
            { label: "Estructura H2", ok: checks.structure_ok },
            { label: "CTA a servicios", ok: checks.cta_ok },
            { label: "FAQs en el artículo", ok: checks.faq_ok },
            { label: "Tono humano", ok: checks.anti_slop_ok },
          ]}
          slopMatches={liveSlopMatches}
          cutoffDetected={liveCutoff}
        />
      </div>

      {/* Main Editor Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Title, AEO Answer, Body (8 cols) */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1.5">
              1. Titular del Artículo (H1)
            </label>
            <input
              type="text"
              value={article.title ?? ""}
              onChange={(e) => updateField("title", e.target.value)}
              placeholder="Ej: Cómo automatizar el alta de clientes sin olvidos"
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-cyan-200">
                2. Respuesta Rápida para Buscadores e IA (GEO / AEO · 40–60 palabras)
              </label>
              <span className="text-[11px] font-mono text-cyan-300">
                {(article.answer_first ?? "").trim() ? (article.answer_first ?? "").trim().split(/\s+/).length : 0} pal
              </span>
            </div>
            <textarea
              rows={3}
              value={article.answer_first ?? ""}
              onChange={(e) => updateField("answer_first", e.target.value)}
              placeholder="Resumen directo que responde la duda principal en 2-3 frases claras (lo que leen Google, ChatGPT y Perplexity)."
              className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-200">
                  3. Contenido del Artículo ({liveWordCount} palabras)
                </label>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    liveWordCount >= 500
                      ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                      : "bg-amber-500/15 border-amber-400/40 text-amber-300"
                  }`}
                >
                  {liveWordCount >= 500 ? "✓ Mín. 500 pal OK" : "Faltan palabras (mín. 500)"}
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-700 bg-[#050811] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md font-semibold transition ${
                    !previewMode ? "bg-cyan-500 text-slate-950" : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Pencil className="w-3 h-3" /> Editar Markdown
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-md font-semibold transition ${
                    previewMode ? "bg-amber-400 text-slate-950" : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Eye className="w-3 h-3" /> Vista lectura (Web)
                </button>
              </div>
            </div>

            {previewMode ? (
              <BlogArticleReaderPreview
                title={article.title ?? activeProject?.working_title ?? ""}
                answerFirst={article.answer_first ?? ""}
                bodyMarkdown={bodyText}
                coverImageUrl={article.cover_image_url}
                targetSite={activeSite}
                wordCount={liveWordCount}
                ctaLabel={article.cta_label}
                ctaUrl={article.cta_url}
                pubDate={article.date}
              />
            ) : (
              <textarea
                rows={16}
                value={bodyText}
                onChange={(e) => updateField("body_markdown", e.target.value)}
                placeholder="Aquí aparecerá tu artículo con títulos ##, listas, CTA a servicios y Preguntas Frecuentes..."
                className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-sm font-mono text-slate-100 leading-relaxed focus:outline-none focus:border-cyan-400"
              />
            )}
          </div>

          {/* Service CTA Builder (embedded directly into article) */}
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                CTA hacia tus Servicios en {siteCatalog.domain}
              </span>
              <span className="text-[11px] text-slate-400">
                {liveHasCta ? "✓ Incluido en el contenido" : "Pulsa Insertar para añadirlo al texto"}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={article.servicio_relacionado || siteCatalog.services[0].path}
                onChange={(e) => handleSelectServiceCta(e.target.value)}
                className="flex-1 rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {siteCatalog.services.map((srv) => (
                  <option key={srv.path} value={srv.path}>
                    {srv.label} ({srv.path})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSyncCtaIntoBody}
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition shrink-0"
              >
                Insertar / Actualizar CTA en el artículo
              </button>
            </div>
          </div>

          {/* Editable FAQs + Sync into article body */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-slate-200">
                  Preguntas Frecuentes incluidas ({faqs.length})
                </span>
                <p className="text-[11px] text-slate-400">
                  {liveHasFaqInBody
                    ? "✓ Ya están incluidas dentro del texto del artículo."
                    : "Pulsa 'Incluir en el artículo' para insertarlas dentro del texto."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateField("faq_items", [
                      ...faqs,
                      { question: "¿Nueva pregunta frecuente?", answer: "Respuesta clara y directa." },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
                >
                  <Plus className="w-3.5 h-3.5" /> Añadir FAQ
                </button>
                <button
                  type="button"
                  disabled={faqs.length === 0}
                  onClick={() => handleSyncFaqsIntoBody()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-bold disabled:opacity-50"
                >
                  Sincronizar FAQs dentro del artículo
                </button>
              </div>
            </div>

            {faqs.length > 0 && (
              <div className="space-y-2">
                {faqs.map((f, i) => (
                  <div key={i} className="rounded-xl bg-[#050811] border border-slate-700/80 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={f.question}
                        onChange={(e) => {
                          const next = faqs.map((item, idx) =>
                            idx === i ? { ...item, question: e.target.value } : item
                          );
                          updateField("faq_items", next);
                        }}
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-bold text-cyan-200"
                      />
                      <button
                        type="button"
                        onClick={() => updateField("faq_items", faqs.filter((_, idx) => idx !== i))}
                        title="Eliminar pregunta"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={f.answer}
                      onChange={(e) => {
                        const next = faqs.map((item, idx) =>
                          idx === i ? { ...item, answer: e.target.value } : item
                        );
                        updateField("faq_items", next);
                      }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: SEO fields, Cover Image, Publish Actions (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-fuchsia-400" />
              Imagen de Portada del Artículo
            </h4>
            {article.cover_image_url ? (
              <img
                src={article.cover_image_url}
                alt="Portada del artículo"
                className="w-full rounded-xl border border-slate-700 object-cover aspect-video"
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-700 bg-[#050811] p-6 text-center text-xs text-slate-400">
                Sin imagen todavía. Genera una portada editorial para tu web.
              </div>
            )}
            <button
              type="button"
              disabled={generatingImage}
              onClick={onGenerateCover}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-slate-950 text-xs font-bold transition disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generatingImage ? "Generando portada..." : "Generar Imagen con IA"}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              Enlace y Publicación en tu Web
            </h4>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Nombre de la URL (slug)
              </label>
              <input
                type="text"
                value={articleSlug}
                onChange={(e) => onChangeSlug(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Enlace final del artículo (se usará en los Pasos 2, 5, 6 y 7)
              </label>
              <input
                type="url"
                value={articleUrl}
                onChange={(e) => onChangeUrl(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Palabra clave SEO
              </label>
              <input
                type="text"
                value={article.keyword ?? ""}
                onChange={(e) => updateField("keyword", e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Meta descripción Google ({(article.description ?? "").length}/155)
              </label>
              <textarea
                rows={2}
                value={article.description ?? ""}
                onChange={(e) => updateField("description", e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="pt-2 space-y-2">
              {onCopy && (
                <button
                  type="button"
                  disabled={!article.body_markdown}
                  onClick={() => {
                    const esc = (v: string) => (v || "").replace(/\r?\n/g, " ").replace(/"/g, '\\"');
                    const mdFull = [
                      "---",
                      `title: "${esc(article.title || "")}"`,
                      `seoTitle: "${esc(article.seo_title || "")}"`,
                      `description: "${esc(article.description || "")}"`,
                      `answerFirst: "${esc(article.answer_first || "")}"`,
                      `date: "${esc(article.date || new Date().toISOString().slice(0, 10))}"`,
                      `keyword: "${esc(article.keyword || "")}"`,
                      `servicioRelacionado: "${esc(article.servicio_relacionado || "/servicios/automatizacion-operaciones")}"`,
                      `casoRelacionado: "${esc(article.caso_relacionado || "/casos")}"`,
                      "---",
                      "",
                      article.body_markdown || "",
                    ].join("\n");
                    onCopy("step1-article-md", mdFull, "Artículo Markdown completo");
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition disabled:opacity-50"
                >
                  {copiedKey === "step1-article-md" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  Copiar Artículo Completo (.md)
                </button>
              )}

              <button
                type="button"
                disabled={!article.body_markdown}
                onClick={onDownloadMarkdown}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-600 bg-slate-800 hover:border-cyan-400 text-slate-200 font-semibold text-xs transition disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar archivo .md
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
