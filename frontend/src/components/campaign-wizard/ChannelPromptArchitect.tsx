"use client";

import React, { useEffect, useState } from "react";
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
  CHANNEL_PROMPT_SPECS,
  SITE_SERVICES_CATALOG,
  type ChannelPromptOptions,
  type TargetAiTool,
  type VideoEditEngineOption,
} from "@/lib/externalAiPrompts";
import type { BlogTargetSite, CampaignStepId } from "@/types/engine";

interface ChannelPromptArchitectProps {
  stepId: CampaignStepId;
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

export function ChannelPromptArchitect({
  stepId,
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
  const spec = CHANNEL_PROMPT_SPECS[stepId];
  const [editedPrompt, setEditedPrompt] = useState(generatedPrompt);
  const [isDirty, setIsDirty] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);

  useEffect(() => {
    setEditedPrompt(generatedPrompt);
    setIsDirty(false);
  }, [generatedPrompt, stepId]);

  const activeSite = options.targetSite || "kigaldev";
  const siteCatalog = SITE_SERVICES_CATALOG[activeSite];
  const isVisualStep =
    stepId === "article" || stepId === "reels" || stepId === "carousel" || stepId === "stories";
  const copyId = `master-prompt-${stepId}`;
  const isCopied = copiedKey === copyId;

  const charCount = editedPrompt.length;
  const wordCount = editedPrompt.trim() ? editedPrompt.trim().split(/\s+/).length : 0;

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 sm:p-5 space-y-4 shadow-lg">
      {/* Header: Step Name, Mission, and Claude Code / Codex Target Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-extrabold">
              Paso {spec.num} de 8 · {spec.shortTitle}
            </span>
            <h3 className="text-base font-bold text-white">{spec.channelTitle}</h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{spec.mission}</p>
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
                onClick={() => onChangeOptions({ targetTool: tool.id })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  active
                    ? "bg-violet-500 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                {tool.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Per-Channel Configuration */}
      <div className="rounded-xl border border-slate-800 bg-[#050811] p-3.5 space-y-3">
        {stepId === "article" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Web destino del artículo
              </label>
              <div className="flex gap-2">
                {(["kikegallego", "kigaldev"] as BlogTargetSite[]).map((sKey) => (
                  <button
                    key={sKey}
                    type="button"
                    onClick={() => onSelectSite(sKey)}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      activeSite === sKey
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {SITE_SERVICES_CATALOG[sKey].domain}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Servicio CTA enlazado en el artículo
              </label>
              <select
                value={options.servicePath || siteCatalog.services[0].path}
                onChange={(e) => onChangeOptions({ servicePath: e.target.value })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                {siteCatalog.services.map((srv) => (
                  <option key={srv.path} value={srv.path}>
                    {srv.label}
                  </option>
                ))}
              </select>
            </div>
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
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeOptions({ linkedinLinkPlacement: opt.id })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.linkedinLinkPlacement || "body") === opt.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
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
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => onChangeOptions({ linkedinFormat: fmt.id })}
                    className={`flex-1 px-2.5 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.linkedinFormat || "narrative") === fmt.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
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
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeOptions({ reelsMode: m.id })}
                    className={`flex-1 px-2.5 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.reelsMode || "scripts_only") === m.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                Motor de edición
              </label>
              <select
                value={options.reelsEngine || "hyperframes"}
                onChange={(e) =>
                  onChangeOptions({ reelsEngine: e.target.value as VideoEditEngineOption })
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
                {([2, 3] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => onChangeOptions({ reelsCount: cnt })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.reelsCount || 3) === cnt
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {cnt} Reels
                  </button>
                ))}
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
                {([6, 7, 8] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChangeOptions({ carouselSlides: n })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.carouselSlides || 7) === n
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {n} slides
                  </button>
                ))}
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
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onChangeOptions({ carouselStyle: st.id })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.carouselStyle || "editorial_clean") === st.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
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
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onChangeOptions({ emailGoal: g.id })}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition ${
                    (options.emailGoal || "article_traffic") === g.id
                      ? "border-cyan-400 bg-cyan-500/20 text-white"
                      : "border-slate-700 bg-slate-900 text-slate-300"
                  }`}
                >
                  {g.label}
                </button>
              ))}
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
                {([3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChangeOptions({ storiesCount: n })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.storiesCount || 4) === n
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {n} Stories
                  </button>
                ))}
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
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeOptions({ storiesFirstType: t.id })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.storiesFirstType || "poll") === t.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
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
                ].map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onChangeOptions({ gmbPostType: pt.id })}
                    className={`flex-1 px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.gmbPostType || "article_update") === pt.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {pt.label}
                  </button>
                ))}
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
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeOptions({ gmbCtaType: c.id })}
                    className={`flex-1 px-2.5 py-2 rounded-lg border text-xs font-bold transition ${
                      (options.gmbCtaType || "LEARN_MORE") === c.id
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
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
                    onClick={() =>
                      onChangeOptions({
                        twitterMode: opt.mode,
                        twitterThreadCount: opt.count,
                      })
                    }
                    className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition ${
                      isSel
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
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
                    onClick={() => onToggleInspiration(item.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                      selected
                        ? "border-amber-400 bg-amber-500/20 text-amber-100"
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
            onChange={(e) => onChangeOptions({ extraInstructions: e.target.value })}
            placeholder="Matiz o indicación extra para este canal (opcional, se integra en tiempo real dentro del prompt)..."
            className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* Specialized Agents, Skills & Connectors Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-slate-800 bg-[#050811] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-300">
            <Bot className="w-3.5 h-3.5" />
            Equipo orquestado ({spec.agents.length} agentes especializados)
          </div>
          <ul className="space-y-1 text-[11px] text-slate-300">
            {spec.agents.map((ag) => (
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
            {spec.skills.map((sk) => (
              <span
                key={sk}
                className="px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-semibold text-cyan-200"
              >
                {sk}
              </span>
            ))}
            {spec.connectors.map((conn) => (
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
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-violet-200">
              Prompt Maestro para {options.targetTool === "codex" ? "Codex" : "Claude Code"}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {wordCount} palabras · {charCount} chars
            </span>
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
            <span>Checklist automática exigida al agente ({spec.qualityChecklist.length} controles)</span>
            {showChecklist ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {showChecklist && (
            <ul className="mt-2 space-y-1 text-[11px] text-slate-300 pl-2 border-l border-emerald-500/40">
              {spec.qualityChecklist.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
