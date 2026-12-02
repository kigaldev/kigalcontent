"use client";

import React from "react";
import {
  Clock,
  Download,
  FileText,
  Gauge,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Tv,
  Wand2,
} from "lucide-react";
import type {
  DurationPreset,
  HookCandidate,
  ScriptTargetPlatform,
  TwoColumnScriptBlock,
} from "@/types/engine";

const MASTER_PLATFORM_OPTIONS: Array<{ id: ScriptTargetPlatform; label: string }> = [
  { id: "YouTube", label: "YouTube" },
  { id: "Instagram", label: "Instagram" },
  { id: "TikTok", label: "TikTok" },
  { id: "LinkedIn", label: "LinkedIn" },
  { id: "X", label: "X (Twitter)" },
];

interface MasterScriptVisorProps {
  blocks: TwoColumnScriptBlock[];
  hookVariants: HookCandidate[];
  selectedHookIndex: number;
  targetPlatforms: ScriptTargetPlatform[];
  preset: DurationPreset;
  wpm: number;
  wordCount: number;
  oralTimingSeconds: number;
  spec: {
    label: string;
    shortLabel: string;
    durationRange: [number, number];
    wordRange: [number, number];
  };
  timingDelta: number;
  isOverLimit: boolean;
  isUnderLimit: boolean;
  qualityAudit: {
    slopClean: boolean;
    slopMatches: string[];
    evidenceOk: boolean;
    evidenceCount: number;
  };
  antiSlopEnabled: boolean;
  aiPolishing?: boolean;
  aiInstructions?: string;
  onChangeAiInstructions?: (val: string) => void;
  onPolishWithAI?: () => void;
  onTogglePlatform?: (platform: ScriptTargetPlatform) => void;
  onSelectHook: (index: number) => void;
  onUpdateHook?: (index: number, hookText: string) => void;
  onUpdateBlock: (index: number, field: keyof TwoColumnScriptBlock, value: string | number) => void;
  onAddBlock: () => void;
  onRemoveBlock: (index: number) => void;
  onOpenTeleprompter: () => void;
  onOpenExporter: () => void;
  onCleanSlop: () => void;
  onCopy: (key: string, text: string, label: string) => Promise<void>;
  copiedKey: string | null;
}

export function MasterScriptVisor({
  blocks,
  hookVariants,
  selectedHookIndex,
  targetPlatforms,
  wpm,
  wordCount,
  oralTimingSeconds,
  spec,
  timingDelta,
  isOverLimit,
  isUnderLimit,
  qualityAudit,
  antiSlopEnabled,
  aiPolishing = false,
  aiInstructions = "",
  onChangeAiInstructions,
  onPolishWithAI,
  onTogglePlatform,
  onSelectHook,
  onUpdateHook,
  onUpdateBlock,
  onAddBlock,
  onRemoveBlock,
  onOpenTeleprompter,
  onOpenExporter,
  onCleanSlop,
}: MasterScriptVisorProps) {
  const targetSeconds = Math.round((spec.durationRange[0] + spec.durationRange[1]) / 2);

  return (
    <div className="space-y-5">
      {/* Unified Compact Action & Metrics Bar */}
      <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
        <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300">
              <FileText className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Guión Maestro Audiovisual
              </h3>
              <p className="text-[11px] text-slate-300">
                Base de producción: lo que edites aquí alimenta Teleprompter, Exportador y redes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenTeleprompter}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-slate-950 text-xs font-bold transition shadow-sm"
            >
              <Tv className="w-3.5 h-3.5" />
              Modo Teleprompter
            </button>
            <button
              type="button"
              onClick={onOpenExporter}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:border-cyan-400 text-xs font-semibold text-slate-100 transition"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" />
              Exportar
            </button>
          </div>
        </div>

        {/* Single-Row Scannable KPI Strip */}
        <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center gap-2.5 text-xs bg-[#080d1a]">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-slate-100">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <strong>{oralTimingSeconds}s</strong>
            <span className="text-slate-400">/ {targetSeconds}s ({wordCount} pal · {wpm} WPM)</span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono font-semibold ${
              isOverLimit
                ? "border-rose-500/40 bg-rose-950/30 text-rose-300"
                : isUnderLimit
                ? "border-amber-500/40 bg-amber-950/30 text-amber-300"
                : "border-emerald-500/40 bg-emerald-950/30 text-emerald-300"
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            {timingDelta > 0 ? `+${timingDelta.toFixed(1)}s` : `${timingDelta.toFixed(1)}s`}
            <span className="font-sans font-normal text-[11px] opacity-90">
              {isOverLimit ? "· Recortar" : isUnderLimit ? "· Corto" : "· Calce ideal"}
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono font-semibold ${
              qualityAudit.slopClean
                ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-300"
                : "border-amber-500/40 bg-amber-950/30 text-amber-300"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Anti-Slop: {qualityAudit.slopClean ? "PASS" : `${qualityAudit.slopMatches.length} cliché(s)`}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono font-semibold ${
              qualityAudit.evidenceOk
                ? "border-cyan-500/40 bg-cyan-950/30 text-cyan-300"
                : "border-slate-700 bg-slate-900 text-amber-300"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {qualityAudit.evidenceCount} cifras
          </span>
        </div>

        {/* Direct Platform Selector + AI Co-Editor inside Master Script */}
        <div className="border-t border-slate-700/60 bg-slate-900/60 px-4 py-3.5 sm:px-5 space-y-3">
          {onTogglePlatform && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Redes activas:
                </span>
                {MASTER_PLATFORM_OPTIONS.map((plat) => {
                  const active = targetPlatforms.includes(plat.id);
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => onTogglePlatform(plat.id)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                        active
                          ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200 shadow-sm"
                          : "border-slate-700 bg-[#050811] text-slate-400 hover:border-slate-500 hover:text-slate-200"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {plat.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-slate-400">
                Activa o desactiva aquí las redes de los siguientes pasos
              </span>
            </div>
          )}

          {onPolishWithAI && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 border-t border-slate-800/80">
              <input
                type="text"
                value={aiInstructions}
                onChange={(e) => onChangeAiInstructions?.(e.target.value)}
                placeholder="Instrucciones opcionales para la IA (ej: hazlo más directo para pymes, añade un ejemplo real, tono cercano...)"
                className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
              />
              <button
                type="button"
                disabled={aiPolishing}
                onClick={onPolishWithAI}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 text-slate-950 text-xs font-bold transition shadow-md disabled:opacity-60 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiPolishing ? "Puliendo con IA..." : "Pulir Ganchos y Guión con IA"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Step 1 inside Master: HookLab */}
      {hookVariants.length > 0 && (
        <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
          <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-violet-500/25 text-violet-200 font-mono text-[11px]">
                  1
                </span>
                Elige o Edita tu Gancho de Apertura (0–3s)
              </h4>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Haz clic en una tarjeta para activarla o edita su texto directamente a mano.
              </p>
            </div>
            <span className="text-[11px] font-mono text-violet-200 bg-violet-500/20 border border-violet-400/40 px-2.5 py-1 rounded-full">
              {hookVariants.length} variantes
            </span>
          </div>

          <div className="p-4 sm:p-5 grid md:grid-cols-3 gap-3 bg-[#080d1a]">
            {hookVariants.slice(0, 3).map((hook, idx) => {
              const isSelected = selectedHookIndex === idx;
              return (
                <div
                  key={idx}
                  onClick={() => onSelectHook(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectHook(idx);
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-left transition flex flex-col justify-between gap-2.5 cursor-pointer ${
                    isSelected
                      ? "border-violet-400 bg-violet-950/40 shadow-md shadow-violet-950/40 ring-1 ring-violet-400/30"
                      : "border-slate-700/80 bg-slate-900/70 hover:border-slate-500 text-slate-200"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-violet-300 font-mono">
                        {hook.category}
                      </span>
                      {isSelected ? (
                        <span className="rounded-full bg-violet-500 text-slate-950 px-2 py-0.5 text-[10px] font-bold">
                          Activo ✓
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-emerald-300">
                          {hook.estimated_hold_rate ? `~${hook.estimated_hold_rate}%` : "Opción"}
                        </span>
                      )}
                    </div>
                    {onUpdateHook ? (
                      <textarea
                        rows={3}
                        value={hook.hook_text}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectHook(idx);
                        }}
                        onChange={(e) => onUpdateHook(idx, e.target.value)}
                        aria-label={`Texto del gancho ${hook.category}`}
                        className="w-full rounded-lg bg-[#050811]/90 border border-slate-700/80 px-2.5 py-1.5 text-xs text-white leading-relaxed font-medium focus:outline-none focus:border-violet-400 resize-none"
                      />
                    ) : (
                      <p className="text-xs text-white leading-relaxed font-medium">
                        &ldquo;{hook.hook_text}&rdquo;
                      </p>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-300 border-t border-slate-700/60 pt-2 truncate">
                    Visual: {hook.pattern_interrupt}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 2 inside Master: Two-Column AV Script Blocks */}
      <div className="rounded-2xl border border-slate-700/75 bg-slate-900/80 shadow-lg shadow-black/30 overflow-hidden">
        <div className="bg-slate-800/50 border-b border-slate-700/60 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-cyan-500/25 text-cyan-200 font-mono text-[11px]">
                2
              </span>
              Bloques del Guión (Lo que dices · Lo que se ve)
            </h4>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Edita la locución a la izquierda y el texto en pantalla / plano a la derecha.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!qualityAudit.slopClean && antiSlopEnabled && (
              <button
                type="button"
                onClick={onCleanSlop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 text-xs font-bold text-amber-200 transition"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Limpiar {qualityAudit.slopMatches.length} Cliché(s)
              </button>
            )}
            <button
              type="button"
              onClick={onAddBlock}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir Bloque
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 bg-[#080d1a]">
          {blocks.map((block, idx) => (
            <div
              key={block.block_id || idx}
              className="rounded-xl border border-slate-700/80 bg-slate-900/75 overflow-hidden hover:border-slate-600 transition"
            >
              <div className="flex items-center justify-between bg-slate-800/45 border-b border-slate-700/60 px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 font-mono text-[10px] font-bold">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={block.section_label}
                    onChange={(e) => onUpdateBlock(idx, "section_label", e.target.value)}
                    placeholder="Etiqueta (ej: Gancho, Problema, Solución)"
                    className="w-full max-w-xs rounded bg-transparent border-0 font-semibold text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400 px-1.5 py-0.5"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-300 bg-slate-950/60 border border-slate-700/70 rounded px-2 py-0.5">
                    ~{Math.round((block.audio_voiceover.split(/\s+/).length / wpm) * 60)}s
                  </span>
                  {blocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveBlock(idx)}
                      className="p-1 text-slate-400 hover:text-rose-400 transition"
                      title="Eliminar bloque"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 grid md:grid-cols-12 gap-3.5 text-xs">
                <div className="md:col-span-7 space-y-1.5">
                  <label className="font-semibold text-slate-200 block">
                    🎙️ Audio / Locución Oral
                  </label>
                  <textarea
                    rows={3}
                    value={block.audio_voiceover}
                    onChange={(e) => onUpdateBlock(idx, "audio_voiceover", e.target.value)}
                    placeholder="Lo que dirás frente a la cámara o micrófono..."
                    className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 leading-relaxed font-sans focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="md:col-span-5 space-y-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-200 block">
                      📺 En Pantalla (Texto Seguro)
                    </label>
                    <input
                      type="text"
                      value={block.on_screen_text}
                      onChange={(e) => onUpdateBlock(idx, "on_screen_text", e.target.value)}
                      placeholder="Texto superpuesto en el video..."
                      className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-1.5 text-xs text-cyan-200 font-mono focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-300 block">
                      ⚡ Dirección Visual / Edición
                    </label>
                    <input
                      type="text"
                      value={block.visual_direction}
                      onChange={(e) => onUpdateBlock(idx, "visual_direction", e.target.value)}
                      placeholder="Ej: Zoom punch 115%, corte seco..."
                      className="w-full rounded-lg bg-[#050811] border border-slate-700/80 px-3 py-1.5 text-[11px] text-slate-200 font-mono focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
