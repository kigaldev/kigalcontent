"use client";

import React, { useEffect, useState } from "react";
import { ClipboardPaste, Sparkles, X } from "lucide-react";
import { parseImprovedStepOutput } from "@/lib/importStepParser";
import type { CampaignKit, CampaignStepId } from "@/types/engine";

interface ImportImprovedResultModalProps {
  isOpen: boolean;
  stepId: CampaignStepId;
  stepNum: number;
  stepTitle: string;
  kit: CampaignKit;
  onClose: () => void;
  onApply: (patch: Partial<CampaignKit>, summary: string) => void;
}

export function ImportImprovedResultModal({
  isOpen,
  stepId,
  stepNum,
  stepTitle,
  kit,
  onClose,
  onApply,
}: ImportImprovedResultModalProps) {
  const [rawText, setRawText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleApply = () => {
    try {
      const { patch, summary } = parseImprovedStepOutput(stepId, rawText, kit);
      setRawText("");
      setErrorMsg(null);
      onApply(patch, summary);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo interpretar el texto pegado."
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-improved-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
      />
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#070b14] p-5 sm:p-6 text-slate-100 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Importar desde Claude / ChatGPT / Gemini / Codex
            </span>
            <h3 id="import-improved-title" className="text-base font-bold text-white mt-0.5 flex items-center gap-2">
              <ClipboardPaste className="w-4 h-4 text-cyan-400" />
              Pegar Resultado Mejorado · Paso {stepNum} ({stepTitle})
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Pega aquí el JSON devuelto por el prompt &ldquo;Mejorar en Claude / ChatGPT&rdquo; o el texto limpio para actualizar la vista previa al instante.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <textarea
          rows={11}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder='Pega aquí el bloque ```json ... ``` o el texto estructurado del paso...'
          className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-3 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
        />

        {errorMsg && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-300"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!rawText.trim()}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Aplicar a la Vista Previa y Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
