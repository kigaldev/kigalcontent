"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  RotateCcw,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { InspirationReferenceItem } from "@/lib/api";
import {
  resolveDynamicChannelSpec,
  SITE_SERVICES_CATALOG,
  type ChannelPromptOptions,
  type TargetAiTool,
  type VideoEditEngineOption,
} from "@/lib/externalAiPrompts";
import type { BlogTargetSite, CampaignKit, CampaignStepId } from "@/types/engine";

interface ChannelPromptArchitectProps {
  stepId: CampaignStepId;
  kit?: CampaignKit | null;
  options: ChannelPromptOptions;
  generatedPrompt: string;
  inspirations: InspirationReferenceItem[];
  selectedInspirationIds: string[];
  copiedKey: string | null;
  onChangeOptions: (patch: Partial<ChannelPromptOptions>) => void;
  onSelectSite: (site: BlogTargetSite) => void;
  onToggleInspiration: (id: string) => void;
  onCopyPrompt: (text: string) => void;
}

const ACTIVE_TOGGLE_CLASS =
  "border-cyan-300 bg-cyan-400 text-slate-950 font-extrabold shadow-[0_0_12px_rgba(34,211,238,0.28)]";
const IDLE_TOGGLE_CLASS =
  "border-slate-700 bg-slate-900 text-slate-300 font-semibold hover:border-cyan-500/60 hover:text-white";

export function ChannelPromptArchitect({
  stepId,
  kit,
  options,
  generatedPrompt,
  inspirations,
  selectedInspirationIds,
  copiedKey,
  onChangeOptions,
  onSelectSite,
  onToggleInspiration,
  onCopyPrompt,
}: ChannelPromptArchitectProps) {
  const dynamicSpec = useMemo(
    () => resolveDynamicChannelSpec(stepId, options, kit),
    [stepId, options, kit]
  );

  const [editedPrompt, setEditedPrompt] = useState(generatedPrompt);
  const [isDirty, setIsDirty] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [pulseUpdated, setPulseUpdated] = useState(false);

  useEffect(() => {
    setEditedPrompt(generatedPrompt);
    setIsDirty(false);
  }, [generatedPrompt, stepId]);

  const applyOptionChange = (patch: Partial<ChannelPromptOptions>) => {
    setIsDirty(false);
    setPulseUpdated(true);
    onChangeOptions(patch);
    window.setTimeout(() => setPulseUpdated(false), 1200);
  };

  const applySiteChange = (site: BlogTargetSite) => {
    setIsDirty(false);
    setPulseUpdated(true);
    onSelectSite(site);
    window.setTimeout(() => setPulseUpdated(false), 1200);
  };

  const activeSite = options.targetSite || "kigaldev";
  const singleSiteCatalog =
    activeSite === "kikegallego"
      ? SITE_SERVICES_CATALOG.kikegallego
      : SITE_SERVICES_CATALOG.kigaldev;
  const isVisualStep =
    stepId === "article" || stepId === "reels" || stepId === "carousel" || stepId === "stories";
  const copyId = `master-prompt-${stepId}`;
  const isCopied = copiedKey === copyId;

  const charCount = editedPrompt.length;
  const wordCount = editedPrompt.trim() ? editedPrompt.trim().split(/\s+/).length : 0;

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 sm:p-5 space-y-4 shadow-lg">
      {/* Header: Step Name, Dynamic Mission, and Claude Code / Codex Target Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-extrabold">
              Paso {dynamicSpec.num} de 8 · {dynamicSpec.shortTitle}
            </span>
            <h3 className="text-base font-bold text-white">{dynamicSpec.channelTitle}</h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{dynamicSpec.mission}</p>
        </div>

        {/* Target AI Tool Switch */}
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#050811] p-1 shrink-0 self-start lg:self-center">
          {(
            [
              { id: "claude_code" as TargetAiTool, label: "Claude Code" },
              { id: "codex" as TargetAiTool, label: "Codex" },
            ] as const
          ).map((tool) => {
            const active = options.targetTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyOptionChange({ targetTool: tool.id })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
                  active
                    ? "bg-violet-400 text-slate-950 font-extrabold shadow"
                    : "text-slate-400 font-semibold hover:text-white"
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                {active ? "✓ " : ""}
                {tool.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Per-Channel Configuration */}
      <div className="rounded-xl border border-slate-800 bg-[#050811] p-3.5 space-y-3">
        {stepId === "article" && (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1.5">
                Web destino del artículo (adapta enfoque, repos y prompt)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: "kikegallego" as BlogTargetSite, label: "kikegallego.com" },
                    { id: "kigaldev" as BlogTargetSite, label: "kigaldev.com" },
                    { id: "both" as BlogTargetSite, label: "Ambas webs" },
                  ] as const
                ).map((opt) => {
                  const active = activeSite === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applySiteChange(opt.id)}
                      className={`px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeSite === "both" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-amber-300 uppercase block mb-1">
                    Servicio CTA en kikegallego.com
                  </label>
                  <select
                    value={
                      options.secondaryServicePath ||
                      SITE_SERVICES_CATALOG.kikegallego.services[0].path
                    }
                    onChange={(e) => applyOptionChange({ secondaryServicePath: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    {SITE_SERVICES_CATALOG.kikegallego.services.map((srv) => (
                      <option key={srv.path} value={srv.path}>
                        {srv.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-cyan-300 uppercase block mb-1">
                    Servicio CTA en kigaldev.com
                  </label>
                  <select
                    value={options.servicePath || SITE_SERVICES_CATALOG.kigaldev.services[0].path}
                    onChange={(e) => applyOptionChange({ servicePath: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    {SITE_SERVICES_CATALOG.kigaldev.services.map((srv) => (
                      <option key={srv.path} value={srv.path}>
                        {srv.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                  Servicio CTA enlazado en {singleSiteCatalog.domain}
                </label>
                <select
                  value={options.servicePath || singleSiteCatalog.services[0].path}
                  onChange={(e) => applyOptionChange({ servicePath: e.target.value })}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  {singleSiteCatalog.services.map((srv) => (
                    <option key={srv.path} value={srv.path}>
                      {srv.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {stepId === "linkedin" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Dónde poner el enlace al artículo
              </label>
              <div className="flex gap-2">
                {[
                  { id: "body" as const, label: "En el cuerpo del post" },
                  { id: "first_comment" as const, label: "En el 1er comentario" },
                ].map((opt) => {
                  const active = (options.linkedinLinkPlacement || "body") === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ linkedinLinkPlacement: opt.id })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Formato del post
              </label>
              <div className="flex gap-1.5">
                {[
                  { id: "narrative" as const, label: "Narrativo" },
                  { id: "actionable_list" as const, label: "Lista práctica" },
                  { id: "visual_diagram" as const, label: "Con Diagrama" },
                ].map((fmt) => {
                  const active = (options.linkedinFormat || "narrative") === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ linkedinFormat: fmt.id })}
                      className={`flex-1 px-2.5 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {fmt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {stepId === "reels" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Modo de trabajo
              </label>
              <div className="flex gap-1.5">
                {[
                  { id: "scripts_only" as const, label: "Solo Guiones" },
                  { id: "edit_recording" as const, label: "Editar Vídeo" },
                ].map((m) => {
                  const active = (options.reelsMode || "scripts_only") === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ reelsMode: m.id })}
                      className={`flex-1 px-2.5 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Motor de edición
              </label>
              <select
                value={options.reelsEngine || "hyperframes"}
                onChange={(e) =>
                  applyOptionChange({ reelsEngine: e.target.value as VideoEditEngineOption })
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="hyperframes">Hyperframes [Instalada] + Whisper</option>
                <option value="ffmpeg_whisper">FFmpeg + Faster-Whisper</option>
                <option value="remotion">Remotion + GSAP</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Número de Reels
              </label>
              <div className="flex gap-2">
                {([2, 3] as const).map((cnt) => {
                  const active = (options.reelsCount || 3) === cnt;
                  return (
                    <button
                      key={cnt}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ reelsCount: cnt })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {cnt} Reels
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {stepId === "carousel" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Cantidad de láminas (1080×1350)
              </label>
              <div className="flex gap-2">
                {([6, 7, 8] as const).map((n) => {
                  const active = (options.carouselSlides || 7) === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ carouselSlides: n })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {n} slides
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Estilo gráfico
              </label>
              <div className="flex gap-2">
                {[
                  { id: "editorial_clean" as const, label: "Editorial Sobrio" },
                  { id: "diagram_infographic" as const, label: "Infografía / Esquemas" },
                ].map((st) => {
                  const active = (options.carouselStyle || "editorial_clean") === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ carouselStyle: st.id })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {stepId === "email" && (
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
              Objetivo principal del email
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "article_traffic" as const, label: "Llevar clics al artículo completo" },
                { id: "direct_reply" as const, label: "Generar respuestas directas / leads" },
              ].map((g) => {
                const active = (options.emailGoal || "article_traffic") === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyOptionChange({ emailGoal: g.id })}
                    className={`px-3.5 py-2 rounded-lg border text-xs transition ${
                      active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                    }`}
                  >
                    {active ? "✓ " : ""}
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {stepId === "stories" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Longitud de la secuencia
              </label>
              <div className="flex gap-2">
                {([3, 4, 5] as const).map((n) => {
                  const active = (options.storiesCount || 4) === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ storiesCount: n })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {n} Stories
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Interacción en Story 1
              </label>
              <div className="flex gap-2">
                {[
                  { id: "poll" as const, label: "Encuesta (POLL)" },
                  { id: "question_box" as const, label: "Caja de Preguntas" },
                ].map((t) => {
                  const active = (options.storiesFirstType || "poll") === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ storiesFirstType: t.id })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {stepId === "gmb" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Tipo de novedad
              </label>
              <div className="flex gap-2">
                {[
                  { id: "article_update" as const, label: "Resumen de artículo" },
                  { id: "local_tip" as const, label: "Consejo práctico local" },
                ].map((pt) => {
                  const active = (options.gmbPostType || "article_update") === pt.id;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ gmbPostType: pt.id })}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {pt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Botón CTA de Google
              </label>
              <div className="flex gap-1.5">
                {[
                  { id: "LEARN_MORE" as const, label: "Más info" },
                  { id: "BOOK" as const, label: "Reservar" },
                  { id: "CALL" as const, label: "Llamar" },
                ].map((c) => {
                  const active = (options.gmbCtaType || "LEARN_MORE") === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyOptionChange({ gmbCtaType: c.id })}
                      className={`flex-1 px-2.5 py-2 rounded-lg border text-xs transition ${
                        active ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {stepId === "twitter" && (
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
              Formato en X / Twitter
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { mode: "single" as const, count: 2 as const, label: "1 Tweet simple" },
                { mode: "thread" as const, count: 2 as const, label: "Hilo de 2 Tweets" },
                { mode: "thread" as const, count: 3 as const, label: "Hilo de 3 Tweets" },
              ].map((opt) => {
                const isSel =
                  opt.mode === "single"
                    ? options.twitterMode === "single"
                    : (options.twitterMode || "thread") === "thread" &&
                      (options.twitterThreadCount || 3) === opt.count;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={isSel}
                    onClick={() =>
                      applyOptionChange({
                        twitterMode: opt.mode,
                        twitterThreadCount: opt.count,
                      })
                    }
                    className={`px-3.5 py-2 rounded-lg border text-xs transition ${
                      isSel ? ACTIVE_TOGGLE_CLASS : IDLE_TOGGLE_CLASS
                    }`}
                  >
                    {isSel ? "✓ " : ""}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inspiration selector for visual/video channels */}
        {isVisualStep && inspirations.length > 0 && (
          <div className="border-t border-slate-800/80 pt-2.5 space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Referencias del Banco de Inspiración inyectadas ({selectedInspirationIds.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {inspirations.map((item) => {
                const selected = selectedInspirationIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setIsDirty(false);
                      onToggleInspiration(item.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                      selected
                        ? "border-amber-300 bg-amber-400 text-slate-950 font-bold"
                        : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                    }`}
                  >
                    {selected ? "✓ " : "+ "}
                    {item.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 1-Line Extra nuance input */}
        <div className="pt-1">
          <input
            type="text"
            value={options.extraInstructions || ""}
            onChange={(e) => {
              setIsDirty(false);
              onChangeOptions({ extraInstructions: e.target.value });
            }}
            placeholder="Matiz o indicación extra para este canal (opcional, se integra en tiempo real dentro del prompt)..."
            className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* Specialized Agents, Skills & Connectors Summary (100% reactive to toggles) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-slate-800 bg-[#050811] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-300">
            <Bot className="w-3.5 h-3.5" />
            Equipo orquestado ({dynamicSpec.agents.length} agentes especializados)
          </div>
          <ul className="space-y-1 text-[11px] text-slate-300">
            {dynamicSpec.agents.map((ag) => (
              <li key={ag.name}>
                <span className="font-semibold text-white">{ag.name}:</span> {ag.role}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#050811] p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <Layers className="w-3.5 h-3.5" />
            Skills y Conectores MCP cargados en el prompt
          </div>
          <div className="flex flex-wrap gap-1.5">
            {dynamicSpec.skills.map((sk) => (
              <span
                key={sk}
                className="px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-semibold text-cyan-200"
              >
                {sk}
              </span>
            ))}
            {dynamicSpec.connectors.map((conn) => (
              <span
                key={conn}
                className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-semibold text-emerald-200"
              >
                MCP/CLI: {conn}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Hero Prompt Output Box */}
      <div className="rounded-xl border border-violet-500/40 bg-[#050811] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-violet-200">
              Prompt Maestro para {options.targetTool === "codex" ? "Codex" : "Claude Code"}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {wordCount} palabras · {charCount} chars
            </span>
            {pulseUpdated && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold">
                ✓ Prompt actualizado
              </span>
            )}
            {isDirty && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                Editado manualmente
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={() => {
                  setEditedPrompt(generatedPrompt);
                  setIsDirty(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 text-[11px] font-semibold text-slate-300"
              >
                <RotateCcw className="w-3 h-3" />
                Resetear
              </button>
            )}
            <button
              type="button"
              onClick={() => onCopyPrompt(editedPrompt)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 text-slate-950 font-extrabold text-xs transition shadow-md"
            >
              {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {isCopied
                ? "¡Prompt copiado!"
                : `Copiar Prompt para ${options.targetTool === "codex" ? "Codex" : "Claude Code"}`}
            </button>
          </div>
        </div>

        {/* Live active configuration chips strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {dynamicSpec.activeSummaryChips.map((chip) => (
            <span
              key={chip}
              className="px-2 py-0.5 rounded-md bg-violet-500/15 border border-violet-400/35 text-[10px] font-bold text-violet-200"
            >
              {chip}
            </span>
          ))}
        </div>

        <textarea
          rows={15}
          value={editedPrompt}
          onChange={(e) => {
            setEditedPrompt(e.target.value);
            setIsDirty(true);
          }}
          className="w-full rounded-xl bg-[#03050c] border border-slate-800 px-3.5 py-3 font-mono text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-violet-400"
        />

        {/* Collapsible Agent Checklist */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowChecklist((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-cyan-300"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Checklist automática exigida al agente ({dynamicSpec.qualityChecklist.length} controles)
            </span>
            {showChecklist ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {showChecklist && (
            <ul className="mt-2 space-y-1 text-[11px] text-slate-300 pl-2 border-l border-emerald-500/40">
              {dynamicSpec.qualityChecklist.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
