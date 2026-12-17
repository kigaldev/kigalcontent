"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Globe,
  Link2,
  PlusCircle,
  Save,
  Search,
  Sparkles,
  Workflow,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import {
  CHANNEL_PROMPT_SPECS,
  SITE_SERVICES_CATALOG,
  recommendTargetSiteClient,
} from "@/lib/externalAiPrompts";
import type {
  BlogTargetSite,
  CampaignKit,
  ContentProject,
  IdeaStudyPayload,
} from "@/types/engine";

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

export interface ManualIdeaCreateInput {
  title: string;
  notes: string;
  autoStudy: boolean;
  targetSite: BlogTargetSite;
  articleUrl?: string;
  secondaryArticleUrl?: string;
}

interface IdeaStudyPanelProps {
  projects: ContentProject[];
  activeProject: ContentProject | null;
  kit: CampaignKit | null;
  creatingManualIdea: boolean;
  studyingIdea: boolean;
  savingIdea?: boolean;
  openManualIdeaSignal?: number;
  selectedSite: BlogTargetSite;
  titleDraft: string;
  contextNotesDraft: string;
  firecrawlConnected?: boolean;
  onChangeTitleDraft: (title: string) => void;
  onChangeContextNotesDraft: (notes: string) => void;
  onSaveActiveIdea: () => Promise<void>;
  onSelectProject: (project: ContentProject) => void;
  onCreateManualIdea: (input: ManualIdeaCreateInput) => Promise<boolean>;
  onSelectTargetSite: (site: BlogTargetSite) => void;
  onChangeArticleUrl: (url: string) => void;
  onChangeSecondaryArticleUrl?: (url: string) => void;
  onStudyIdea: (opts?: {
    runWebResearch?: boolean;
    researchUrl?: string;
    targetSite?: BlogTargetSite;
  }) => Promise<void>;
}

export function IdeaStudyPanel({
  projects,
  activeProject,
  kit,
  creatingManualIdea,
  studyingIdea,
  savingIdea = false,
  openManualIdeaSignal = 0,
  selectedSite,
  titleDraft,
  contextNotesDraft,
  firecrawlConnected = false,
  onChangeTitleDraft,
  onChangeContextNotesDraft,
  onSaveActiveIdea,
  onSelectProject,
  onCreateManualIdea,
  onSelectTargetSite,
  onChangeArticleUrl,
  onChangeSecondaryArticleUrl,
  onStudyIdea,
}: IdeaStudyPanelProps) {
  const [showIdeaPicker, setShowIdeaPicker] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [showNotesEditor, setShowNotesEditor] = useState(false);
  const [showDossier, setShowDossier] = useState(true);
  const [ideaFilterMode, setIdeaFilterMode] = useState<"manual" | "n8n" | "all">("manual");
  const [ideaSearch, setIdeaSearch] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualSite, setManualSite] = useState<BlogTargetSite>("both");
  const [manualPrimaryUrl, setManualPrimaryUrl] = useState("");
  const [manualSecondaryUrl, setManualSecondaryUrl] = useState("");
  const [researchInput, setResearchInput] = useState("");
  const [researchingWeb, setResearchingWeb] = useState(false);
  const [researchMsg, setResearchMsg] = useState<string | null>(null);
  const [researchError, setResearchError] = useState<string | null>(null);

  useEffect(() => {
    if (openManualIdeaSignal > 0) {
      setShowManualForm(true);
      setShowIdeaPicker(false);
    }
  }, [openManualIdeaSignal]);

  const n8nIdeas = useMemo(() => projects.filter(isN8nAutomationIdea), [projects]);
  const manualIdeas = useMemo(() => projects.filter((p) => !isN8nAutomationIdea(p)), [projects]);

  const visibleIdeas = useMemo(() => {
    const base =
      ideaFilterMode === "manual"
        ? manualIdeas
        : ideaFilterMode === "n8n"
          ? n8nIdeas
          : projects;
    const q = ideaSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.working_title.toLowerCase().includes(q) ||
        p.asset_code.toLowerCase().includes(q) ||
        (p.context_notes || "").toLowerCase().includes(q)
    );
  }, [ideaFilterMode, ideaSearch, manualIdeas, n8nIdeas, projects]);

  const recommendedSite = useMemo(
    () =>
      recommendTargetSiteClient(
        titleDraft || activeProject?.working_title || "",
        contextNotesDraft || activeProject?.context_notes || ""
      ),
    [titleDraft, activeProject?.working_title, activeProject?.context_notes, contextNotesDraft]
  );

  const study: IdeaStudyPayload | undefined = kit?.article_payload?.idea_study;

  const handleSubmitManual = async (autoStudy: boolean) => {
    const cleanTitle = manualTitle.trim();
    if (!cleanTitle) return;
    const ok = await onCreateManualIdea({
      title: cleanTitle,
      notes: manualNotes.trim(),
      autoStudy,
      targetSite: manualSite,
      articleUrl: manualPrimaryUrl.trim() || undefined,
      secondaryArticleUrl:
        manualSite === "both" ? manualSecondaryUrl.trim() || undefined : undefined,
    });
    if (ok) {
      setManualTitle("");
      setManualNotes("");
      setManualPrimaryUrl("");
      setManualSecondaryUrl("");
      setShowManualForm(false);
    }
  };

  const handleResearchWeb = async () => {
    if (!activeProject) return;
    const raw = researchInput.trim();
    const isUrl = /^https?:\/\//i.test(raw);
    setResearchingWeb(true);
    setResearchMsg(null);
    setResearchError(null);
    try {
      const res = await apiClient.researchCampaignTopic(activeProject.id, {
        url: isUrl ? raw : undefined,
        query: isUrl ? undefined : raw || activeProject.working_title,
        append_to_notes: true,
      });
      if (res.context_notes) {
        onChangeContextNotesDraft(res.context_notes);
      }
      setResearchMsg(
        `Fuentes añadidas al contexto (${res.provider === "firecrawl" ? "Firecrawl API" : "Web Reader"}). Ahora puedes estudiar la idea o copiar tu prompt.`
      );
      setShowNotesEditor(true);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : "No se pudo investigar en la web.");
    } finally {
      setResearchingWeb(false);
    }
  };

  return (
    <div className="rounded-2xl border border-cyan-500/35 bg-slate-900/90 p-4 sm:p-5 space-y-4 shadow-lg">
      {/* Top Row: Idea Source Switcher (n8n vs Manual) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              1 · Idea de partida & Estudio estratégico
            </span>
            {activeProject && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isN8nAutomationIdea(activeProject)
                    ? "bg-cyan-500/15 text-cyan-200 border-cyan-400/40"
                    : "bg-slate-800 text-slate-300 border-slate-600"
                }`}
              >
                {isN8nAutomationIdea(activeProject) ? "⚡ Idea de n8n" : "✍️ Idea Manual"}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Elige una idea de <strong>n8n</strong> o introduce una nueva <strong>manual</strong>; KigalContent la estudia y construye prompts exactos para <strong>Claude Code / Codex</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (showIdeaPicker && ideaFilterMode === "manual") {
                setShowIdeaPicker(false);
              } else {
                setIdeaFilterMode("manual");
                setShowIdeaPicker(true);
                setShowManualForm(false);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              showIdeaPicker && ideaFilterMode === "manual"
                ? "bg-emerald-500/20 border-emerald-400 text-white"
                : "bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>Mis Ideas Manuales ({manualIdeas.length})</span>
            {showIdeaPicker && ideaFilterMode === "manual" ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (showIdeaPicker && ideaFilterMode === "n8n") {
                setShowIdeaPicker(false);
              } else {
                setIdeaFilterMode("n8n");
                setShowIdeaPicker(true);
                setShowManualForm(false);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              showIdeaPicker && ideaFilterMode === "n8n"
                ? "bg-cyan-500/20 border-cyan-400 text-white"
                : "bg-cyan-500/10 hover:bg-cyan-500/20 border-cyan-400/40 text-cyan-200"
            }`}
          >
            <Workflow className="w-3.5 h-3.5" />
            <span>Ideas de n8n ({n8nIdeas.length})</span>
            {showIdeaPicker && ideaFilterMode === "n8n" ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowManualForm((prev) => !prev);
              setShowIdeaPicker(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              showManualForm
                ? "bg-amber-500/20 border-amber-400 text-white"
                : "bg-slate-800/90 hover:bg-slate-800 border-slate-600 text-slate-200"
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
            <span>Nueva Idea Manual</span>
          </button>
        </div>
      </div>

      {/* Collapsible Saved Ideas Picker (Manual + n8n + All) */}
      {showIdeaPicker && (
        <div className="rounded-xl border border-slate-700 bg-[#050811] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIdeaFilterMode("manual")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  ideaFilterMode === "manual"
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                Guardadas Manuales ({manualIdeas.length})
              </button>
              <button
                type="button"
                onClick={() => setIdeaFilterMode("n8n")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  ideaFilterMode === "n8n"
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                Recibidas de n8n ({n8nIdeas.length})
              </button>
              <button
                type="button"
                onClick={() => setIdeaFilterMode("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  ideaFilterMode === "all"
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                Todas ({projects.length})
              </button>
            </div>

            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ideaSearch}
                onChange={(e) => setIdeaSearch(e.target.value)}
                placeholder="Buscar idea guardada o código..."
                className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {visibleIdeas.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              {ideaFilterMode === "manual"
                ? "Aún no tienes ideas manuales guardadas. Pulsa «Nueva Idea Manual» y haz clic en «Guardar Idea»."
                : ideaFilterMode === "n8n"
                  ? "Todavía no hay ideas recibidas desde el webhook de n8n. Usa «Manuales» o «Nueva Idea Manual»."
                  : "No hay ideas que coincidan con tu búsqueda."}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {visibleIdeas.map((p) => {
                const isSelected = activeProject?.id === p.id;
                const isN8n = isN8nAutomationIdea(p);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProject(p);
                      setShowIdeaPicker(false);
                    }}
                    className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                      isSelected
                        ? "border-cyan-400 bg-cyan-500/15"
                        : "border-slate-700/80 bg-slate-900/70 hover:border-cyan-400/60"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-amber-300">
                          {p.asset_code} · {isN8n ? "⚡ n8n" : "✍️ Manual"}
                          {isSelected ? " · ✓ Activa" : ""}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {p.updated_at
                            ? new Date(p.updated_at).toLocaleDateString("es-ES", {
                                day: "2-digit",
                                month: "short",
                              })
                            : `ICE ${(p.ice_score ?? 0).toFixed(1)}`}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-white line-clamp-2">{p.working_title}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Manual Idea Creation & Save Form */}
      {showManualForm && (
        <div className="rounded-xl border border-amber-400/40 bg-[#050811] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider">
              Guardar nueva idea manual
            </h4>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cerrar
            </button>
          </div>
          <input
            type="text"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Título o idea principal (ej: Lo que le vale a tu vecino puede que no te valga a ti)"
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <textarea
            rows={2}
            value={manualNotes}
            onChange={(e) => setManualNotes(e.target.value)}
            placeholder="Notas, resumen de los artículos ya publicados o enfoque para las demás redes (opcional)..."
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase block">
              ¿En qué web se publica o ya está publicada?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "kikegallego" as BlogTargetSite, label: "kikegallego.com" },
                  { key: "kigaldev" as BlogTargetSite, label: "kigaldev.com" },
                  { key: "both" as BlogTargetSite, label: "Ambas webs" },
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setManualSite(s.key)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                    manualSite === s.key
                      ? "border-cyan-300 bg-cyan-400 text-slate-950"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {manualSite === s.key ? "✓ " : ""}
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="url"
              value={manualPrimaryUrl}
              onChange={(e) => setManualPrimaryUrl(e.target.value)}
              placeholder={
                manualSite === "kikegallego"
                  ? "URL si ya está publicado en kikegallego.com (opcional)"
                  : "URL si ya está publicado en kigaldev.com (opcional)"
              }
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            {manualSite === "both" && (
              <input
                type="url"
                value={manualSecondaryUrl}
                onChange={(e) => setManualSecondaryUrl(e.target.value)}
                placeholder="URL si ya está publicado en kikegallego.com (opcional)"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={!manualTitle.trim() || creatingManualIdea}
              onClick={() => void handleSubmitManual(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {creatingManualIdea ? "Guardando..." : "Guardar Idea"}
            </button>
            <button
              type="button"
              disabled={!manualTitle.trim() || creatingManualIdea}
              onClick={() => void handleSubmitManual(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {creatingManualIdea ? "Guardando..." : "Guardar y Estudiar con IA"}
            </button>
          </div>
        </div>
      )}

      {/* Active Idea Controls, Target Site, Canonical URL & Study Action */}
      {activeProject ? (
        <div className="space-y-3 border-t border-slate-800 pt-3">
          {/* Site recommendation (3 options: kikegallego / kigaldev / both) + Canonical Article URL */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                Web destino de la publicación
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      key: "kikegallego" as BlogTargetSite,
                      domain: SITE_SERVICES_CATALOG.kikegallego.domain,
                      subtitle: "Estrategia, dirección y ROI",
                    },
                    {
                      key: "kigaldev" as BlogTargetSite,
                      domain: SITE_SERVICES_CATALOG.kigaldev.domain,
                      subtitle: "IA aplicada, flujos y web",
                    },
                    {
                      key: "both" as BlogTargetSite,
                      domain: "Ambas webs",
                      subtitle: "Doble artículo + enlaces cruzados",
                    },
                  ] as const
                ).map((opt) => {
                  const active = selectedSite === opt.key;
                  const isRec = recommendedSite === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onSelectTargetSite(opt.key)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? "border-cyan-300 bg-cyan-400/20 text-white shadow-[0_0_12px_rgba(34,211,238,0.2)]"
                          : "border-slate-700/80 bg-[#050811] text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold">
                          {active ? "✓ " : ""}
                          {opt.domain}
                        </span>
                        {isRec && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                            Rec.
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-300/80 truncate mt-0.5">{opt.subtitle}</p>
                    </button>
                  );
                })}
              </div>

              {/* Micro-banner showing real editorial adaptation for selected site */}
              <div className="rounded-lg border border-slate-800 bg-[#050811] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-300">
                  {selectedSite === "kikegallego" && (
                    <>
                      <strong className="text-amber-300">Enfoque kikegallego.com:</strong> criterio directivo, impacto en margen y decisiones de negocio (<code className="text-cyan-300">C:\Repos\kigalweb</code>).
                    </>
                  )}
                  {selectedSite === "kigaldev" && (
                    <>
                      <strong className="text-cyan-300">Enfoque kigaldev.com:</strong> arquitectura técnica, automatización paso a paso y conversión web (<code className="text-cyan-300">C:\Repos\kigaldevWeb</code>).
                    </>
                  )}
                  {selectedSite === "both" && (
                    <>
                      <strong className="text-emerald-300">Enfoque dual:</strong> estrategia directiva en <code className="text-amber-200">kikegallego.com</code> + guía técnica en <code className="text-cyan-300">kigaldev.com</code> enlazadas entre sí.
                    </>
                  )}
                </span>
                {study && study.target_site !== selectedSite && (
                  <button
                    type="button"
                    disabled={studyingIdea}
                    onClick={() => void onStudyIdea({ targetSite: selectedSite })}
                    className="px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[10px] transition disabled:opacity-50 shrink-0"
                  >
                    {studyingIdea
                      ? "Adaptando..."
                      : `Adaptar estudio IA a ${selectedSite === "both" ? "Ambas webs" : SITE_SERVICES_CATALOG[selectedSite].domain}`}
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-2">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-1">
                  <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                  {selectedSite === "both"
                    ? "URL principal kigaldev.com (Pasos 2 al 8)"
                    : "URL del artículo web (usada en los Pasos 2 al 8)"}
                </label>
                <input
                  type="url"
                  value={kit?.article_url || ""}
                  onChange={(e) => onChangeArticleUrl(e.target.value)}
                  placeholder="https://kigaldev.com/recursos/mi-articulo"
                  className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-cyan-400"
                />
              </div>
              {selectedSite === "both" && onChangeSecondaryArticleUrl && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 mb-1">
                    <Link2 className="w-3.5 h-3.5 text-amber-300" />
                    URL complementaria kikegallego.com
                  </label>
                  <input
                    type="url"
                    value={kit?.article_payload?.secondary_article_url || ""}
                    onChange={(e) => onChangeSecondaryArticleUrl(e.target.value)}
                    placeholder="https://kikegallego.com/guias/mi-articulo"
                    className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-amber-200 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Web Research (Firecrawl) + Study Idea Actions */}
          <div className="rounded-xl border border-slate-800 bg-[#050811] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                Investigación Web y Estudio de la Idea
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  firecrawlConnected
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-700 bg-slate-900 text-slate-400"
                }`}
              >
                {firecrawlConnected
                  ? "✓ Firecrawl API conectada"
                  : "Web Reader gratuito activo (sin API Key)"}
              </span>
            </div>
            <div className="flex flex-col lg:flex-row gap-2 items-stretch lg:items-center">
              <input
                type="text"
                value={researchInput}
                onChange={(e) => setResearchInput(e.target.value)}
                placeholder="URL de referencia o ángulo concreto a investigar en web con Firecrawl (opcional)..."
                className="flex-1 rounded-xl bg-slate-900 border border-slate-700/90 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  disabled={researchingWeb || studyingIdea}
                  onClick={() => void handleResearchWeb()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-cyan-500/40 bg-slate-900 hover:bg-slate-800 text-cyan-200 text-xs font-bold transition disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  {researchingWeb ? "Extrayendo..." : "Investigar Web (Firecrawl)"}
                </button>
                <button
                  type="button"
                  disabled={studyingIdea}
                  onClick={() =>
                    void onStudyIdea({
                      runWebResearch: false,
                      researchUrl: /^https?:\/\//i.test(researchInput.trim())
                        ? researchInput.trim()
                        : undefined,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950 text-xs font-extrabold transition shadow disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {studyingIdea
                    ? "Estudiando idea..."
                    : study
                      ? "Re-estudiar Idea con IA"
                      : "Estudiar Idea con IA"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowNotesEditor((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:border-slate-500 text-xs font-semibold text-slate-300"
                >
                  {showNotesEditor ? "Ocultar notas" : "Notas / Contexto"}
                </button>
              </div>
            </div>

            {researchMsg && <p className="text-xs text-emerald-300">✓ {researchMsg}</p>}
            {researchError && <p className="text-xs text-amber-300">{researchError}</p>}

            {showNotesEditor && (
              <div className="pt-2 space-y-2 border-t border-slate-800">
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    Título de la idea:
                  </label>
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => onChangeTitleDraft(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    Notas, contexto de la idea y datos extraídos (se inyectan en los 8 prompts):
                  </label>
                  <textarea
                    rows={4}
                    value={contextNotesDraft}
                    onChange={(e) => onChangeContextNotesDraft(e.target.value)}
                    placeholder="Añade datos propios, casos de clientes o información extraída de la web..."
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingIdea}
                    onClick={() => void onSaveActiveIdea()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingIdea ? "Guardando..." : "Guardar cambios de la idea"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Strategic Dossier (when studied) */}
          {study && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-300" />
                  <h4 className="text-xs font-bold text-emerald-200 uppercase tracking-wider">
                    Dossier Estratégico de la Idea
                  </h4>
                  {study.keyword && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300">
                      SEO: {study.keyword}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDossier((v) => !v)}
                  className="text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1"
                >
                  {showDossier ? "Contraer" : "Ver dossier"}
                  {showDossier ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {showDossier && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-2">
                    {study.thesis && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Tesis central
                        </span>
                        <p className="text-slate-100 leading-relaxed">{study.thesis}</p>
                      </div>
                    )}
                    {study.aeo_question && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Pregunta AEO (ChatGPT / Perplexity)
                        </span>
                        <p className="text-cyan-200 italic">&ldquo;{study.aeo_question}&rdquo;</p>
                      </div>
                    )}
                    {study.recommended_channels && study.recommended_channels.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                          Canales prioritarios
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {study.recommended_channels.map((ch) => (
                            <span
                              key={ch}
                              className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-semibold text-slate-200"
                            >
                              {CHANNEL_PROMPT_SPECS[ch]?.shortTitle || ch}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {study.dual_angles && (
                      <div className="space-y-1 rounded-lg bg-slate-900/70 border border-slate-800 p-2">
                        <span className="text-[10px] font-bold uppercase text-emerald-300 block">
                          Enfoque Dual (Ambas webs)
                        </span>
                        {study.dual_angles.kikegallego && (
                          <p className="text-[11px] text-amber-200/90">
                            <strong>kikegallego.com:</strong> {study.dual_angles.kikegallego}
                          </p>
                        )}
                        {study.dual_angles.kigaldev && (
                          <p className="text-[11px] text-cyan-200/90">
                            <strong>kigaldev.com:</strong> {study.dual_angles.kigaldev}
                          </p>
                        )}
                      </div>
                    )}
                    {study.audience_pain_points && study.audience_pain_points.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Dolores del cliente ideal
                        </span>
                        <ul className="space-y-0.5 text-slate-200">
                          {study.audience_pain_points.slice(0, 3).map((p, i) => (
                            <li key={i}>• {p}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {study.reel_angles && study.reel_angles.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          3 Ángulos para Reels 9:16
                        </span>
                        <ul className="space-y-0.5 text-amber-200/90">
                          {study.reel_angles.slice(0, 3).map((r, i) => (
                            <li key={i}>{i + 1}. {r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 bg-[#050811] p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-200">
            Selecciona una idea de n8n o crea una idea manual para empezar
          </p>
          <p className="text-xs text-slate-400">
            Al elegirla podrás estudiarla con IA y copiar los prompts optimizados para cada uno de los 8 canales.
          </p>
        </div>
      )}
    </div>
  );
}
