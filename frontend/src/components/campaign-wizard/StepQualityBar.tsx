"use client";

import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { QualityCheckItem } from "@/lib/copyQuality";

interface StepQualityBarProps {
  title?: string;
  checks: QualityCheckItem[];
  slopMatches?: string[];
  cutoffDetected?: boolean;
}

export function StepQualityBar({
  title = "Calidad del texto",
  checks,
  slopMatches = [],
  cutoffDetected = false,
}: StepQualityBarProps) {
  const passed = checks.filter((c) => c.ok).length;
  const total = Math.max(1, checks.length);
  const score = Math.round((passed / total) * 100);

  const badgeTone =
    score >= 85
      ? "bg-emerald-950/70 border-emerald-500/45 text-emerald-300"
      : score >= 60
        ? "bg-amber-950/60 border-amber-500/45 text-amber-300"
        : "bg-rose-950/60 border-rose-500/45 text-rose-300";

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`px-2.5 py-1 rounded-lg border font-bold ${badgeTone}`}>
          {title}: {score}%
        </span>
        {checks.map((item) => (
          <span
            key={item.label}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
              item.ok
                ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                : "bg-slate-950 border-slate-700 text-slate-400"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {item.label}
          </span>
        ))}
      </div>

      {(slopMatches.length > 0 || cutoffDetected) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {slopMatches.length > 0 && (
              <>
                Detectado lenguaje típico de IA ({slopMatches.slice(0, 3).join(", ")}).{" "}
              </>
            )}
            {cutoffDetected && (
              <>
                Una frase parece cortada al final.{" "}
              </>
            )}
            Pulsa el botón de regenerar o retócalo a mano para que suene 100% humano.
          </span>
        </div>
      )}
    </div>
  );
}
