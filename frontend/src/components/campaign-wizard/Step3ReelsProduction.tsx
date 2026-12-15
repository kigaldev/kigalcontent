"use client";

import React, { useState } from "react";
import {
  CalendarPlus,
  Check,
  Copy,
  Eye,
  Film,
  Pencil,
  Scissors,
  Sparkles,
  Terminal,
  Tv,
  Upload,
} from "lucide-react";
import { apiClient, getApiBaseUrl } from "@/lib/api";
import {
  detectSpanishSlop,
  estimateSpeechSeconds,
  hasAbruptCutoff,
} from "@/lib/copyQuality";
import {
  buildExternalReelEditPrompt,
  type VideoEditEngineOption,
} from "@/lib/externalAiPrompts";
import type { MediaQCReport, ReelItemPayload } from "@/types/engine";
import { StepQualityBar } from "./StepQualityBar";

interface Step3ReelsProductionProps {
  projectId: string;
  projectTitle?: string;
  assetCode?: string;
  creatorName?: string;
  niche?: string;
  reels: ReelItemPayload[];
  generating: boolean;
  syncing: boolean;
  copiedKey: string | null;
  instructions: string;
  onChangeInstructions: (v: string) => void;
  onChangeReels: (next: ReelItemPayload[]) => void;
  onGenerate: () => void;
  onSyncReelToPlanner: (reelIndex: number) => void;
  onOpenTeleprompter: (reel: ReelItemPayload) => void;
  onCopy: (key: string, text: string, label: string) => void;
  onToast: (type: "success" | "error" | "info", msg: string) => void;
}

export function Step3ReelsProduction({
  projectId,
  projectTitle = "Proyecto KigalContent",
  assetCode = "REEL",
  creatorName = "Kike Gallego",
  niche = "Automatización e IA aplicada a pymes",
  reels,
  generating,
  syncing,
  copiedKey,
  instructions,
  onChangeInstructions,
  onChangeReels,
  onGenerate,
  onSyncReelToPlanner,
  onOpenTeleprompter,
  onCopy,
  onToast,
}: Step3ReelsProductionProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [scriptPreviewMode, setScriptPreviewMode] = useState(false);
  const [copyPlatform, setCopyPlatform] = useState<"instagram" | "tiktok" | "youtube">("instagram");
  const [uploading, setUploading] = useState(false);
  const [uploadingMaster, setUploadingMaster] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [videoEngine, setVideoEngine] = useState<VideoEditEngineOption>("ffmpeg_whisper");
  const [sourceTool, setSourceTool] = useState<"claude_code" | "codex">("claude_code");
  const [lastQc, setLastQc] = useState<MediaQCReport | null>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, reels.length - 1));
  const currentReel = reels[safeIdx];

  const updateCurrentReel = (patch: Partial<ReelItemPayload>) => {
    const next = reels.map((r, i) => (i === safeIdx ? { ...r, ...patch } : r));
    onChangeReels(next);
  };

  const fullVoiceScript = currentReel
    ? (currentReel.blocks || [])
        .map((b) => b.audio_voiceover?.trim())
        .filter(Boolean)
        .join("\n\n")
    : "";
  const estimatedSeconds = estimateSpeechSeconds(fullVoiceScript, 145);
  const combinedReelText = currentReel
    ? [
        currentReel.hook_0_3s,
        fullVoiceScript,
        currentReel.instagram_caption,
        currentReel.tiktok_caption,
        currentReel.youtube_shorts_description,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const reelSlopMatches = detectSpanishSlop(combinedReelText);
  const reelCutoff = currentReel
    ? hasAbruptCutoff(currentReel.hook_0_3s || "") ||
      (currentReel.blocks || []).some((b) => hasAbruptCutoff(b.audio_voiceover || ""))
    : false;
  const fullScriptExport = currentReel
    ? [
        `GUIÓN: ${currentReel.angle_title}`,
        `GANCHO 0-3s: ${currentReel.hook_0_3s}`,
        "",
        ...(currentReel.blocks || []).map(
          (b, idx) =>
            `[${idx + 1}. ${b.section_label} · ${b.timecode}]\nVOZ: ${b.audio_voiceover}\nEN PANTALLA: ${b.on_screen_text}\nPLANO: ${b.visual_direction}`
        ),
      ].join("\n\n")
    : "";

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentReel) return;
    setUploading(true);
    try {
      const uploaded = await apiClient.uploadRawVideo(projectId, currentReel.reel_id, file);
      updateCurrentReel({ raw_media_url: uploaded.raw_media_url, qc_status: "UPLOADED" });
      onToast("success", `Grabación "${uploaded.filename}" subida. Pulsa 'Editar Vídeo Automáticamente'.`);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error al subir el vídeo");
    } finally {
      setUploading(false);
    }
  };

  const handleProcessVideo = async () => {
    if (!currentReel) return;
    setProcessing(true);
    try {
      const report = await apiClient.processMedia({
        project_id: projectId,
        raw_media_url: currentReel.raw_media_url || "demo",
        silence_noise_db: -38,
        min_silence_duration_sec: 0.4,
        target_lufs: -14,
        subtitle_y_percent: 62,
        target_platform_signature:
          copyPlatform === "tiktok"
            ? "TikTok"
            : copyPlatform === "youtube"
              ? "YouTube"
              : "Instagram",
      });
      setLastQc(report);
      updateCurrentReel({
        master_media_url: report.master_media_url,
        kigalcontent_master_media_url: report.master_media_url,
        selected_video_version: "kigalcontent",
        qc_status: report.qc_passed ? "READY" : "WARNING",
        measured_lufs: report.measured_lufs,
        silences_trimmed: report.silences_trimmed,
      });
      onToast(
        "success",
        `Vídeo editado: ${report.silences_trimmed} silencios eliminados · ${report.measured_lufs} LUFS.`
      );
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error al procesar el vídeo");
    } finally {
      setProcessing(false);
    }
  };

  const handleUploadExternalMaster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentReel) return;
    setUploadingMaster(true);
    try {
      const uploaded = await apiClient.uploadMasterVideo(
        projectId,
        currentReel.reel_id,
        file,
        sourceTool
      );
      updateCurrentReel({
        master_media_url: uploaded.master_media_url,
        external_master_media_url: uploaded.master_media_url,
        external_stream_url: uploaded.stream_url,
        external_source_tool: sourceTool,
        selected_video_version: "external",
        qc_status: "READY",
      });
      onToast(
        "success",
        `Vídeo editado con ${sourceTool === "codex" ? "Codex" : "Claude Code"} subido y seleccionado como versión activa.`
      );
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error al subir el vídeo editado");
    } finally {
      setUploadingMaster(false);
    }
  };

  const handleSelectVideoVersion = (version: "kigalcontent" | "external") => {
    if (!currentReel) return;
    const chosenUrl =
      version === "external"
        ? currentReel.external_master_media_url
        : currentReel.kigalcontent_master_media_url || currentReel.master_media_url;
    if (!chosenUrl) return;
    updateCurrentReel({
      selected_video_version: version,
      master_media_url: chosenUrl,
    });
    onToast(
      "info",
      version === "external"
        ? "Seleccionada la versión externa (Claude Code / Codex) para continuar."
        : "Seleccionada la versión automática de KigalContent."
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
              Paso 3 de 8 · Vídeo Vertical (IG, TikTok &amp; YouTube Shorts)
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <Film className="w-5 h-5 text-violet-400" />
              Guiones para 2–3 Reels y Editor de Grabación
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Genera 3 vídeos cortos distintos sacados del artículo, grábalos con el teleprompter y sube el archivo para editarlo automáticamente.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={instructions}
            onChange={(e) => onChangeInstructions(e.target.value)}
            placeholder="Instrucciones para los guiones (opcional, ej: hazlos muy visuales de 35 segundos)"
            className="flex-1 rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />
          <button
            type="button"
            disabled={generating}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-slate-950 font-bold text-sm transition disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Creando guiones..." : "Crear 3 Guiones de Reels"}
          </button>
        </div>

        {reels.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 pt-1">
              {reels.map((r, i) => (
                <button
                  key={r.reel_id || i}
                  type="button"
                  onClick={() => setActiveIdx(i)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                    safeIdx === i
                      ? "border-violet-400 bg-violet-500/20 text-white"
                      : "border-slate-700 bg-[#050811] text-slate-400 hover:text-white"
                  }`}
                >
                  {r.angle_title || `Reel ${i + 1}`}
                  {r.qc_status === "READY" && " ✓"}
                </button>
              ))}
            </div>

            {currentReel && (
              <StepQualityBar
                title={`Calidad Reel ${safeIdx + 1}`}
                checks={[
                  { label: `${reels.length}/3 Reels`, ok: reels.length >= 2 },
                  {
                    label: `${currentReel.blocks?.length || 0} bloques`,
                    ok: (currentReel.blocks?.length || 0) >= 3,
                  },
                  {
                    label: `~${estimatedSeconds}s lectura`,
                    ok: estimatedSeconds >= 20 && estimatedSeconds <= 75,
                  },
                  {
                    label: "Gancho 0–3s",
                    ok: (currentReel.hook_0_3s || "").trim().length >= 12,
                  },
                  {
                    label: "Captions IG/TikTok/YT",
                    ok:
                      Boolean(currentReel.instagram_caption?.trim()) &&
                      Boolean(currentReel.tiktok_caption?.trim()) &&
                      (currentReel.youtube_shorts_title || "").trim().length <= 60,
                  },
                  { label: "Sin cortes", ok: !reelCutoff },
                  { label: "Tono humano", ok: reelSlopMatches.length === 0 },
                ]}
                slopMatches={reelSlopMatches}
                cutoffDetected={reelCutoff}
              />
            )}
          </div>
        )}
      </div>

      {!currentReel ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Pulsa &ldquo;Crear 3 Guiones de Reels&rdquo; arriba para extraer 3 vídeos cortos desde tu artículo.
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left: Script blocks + Teleprompter (7 cols) */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex-1 min-w-[220px] space-y-1.5">
                <input
                  type="text"
                  value={currentReel.angle_title}
                  onChange={(e) => updateCurrentReel({ angle_title: e.target.value })}
                  className="w-full rounded-lg bg-[#050811] border border-slate-700 px-2.5 py-1.5 text-sm font-bold text-white focus:outline-none focus:border-violet-400"
                />
                <input
                  type="text"
                  value={currentReel.hook_0_3s}
                  onChange={(e) => updateCurrentReel({ hook_0_3s: e.target.value })}
                  placeholder="Gancho 0-3 segundos"
                  className="w-full rounded-lg bg-[#050811] border border-slate-700 px-2.5 py-1.5 text-xs text-violet-300 focus:outline-none focus:border-violet-400"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-[#050811] border border-slate-700 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setScriptPreviewMode(false)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold transition ${
                      !scriptPreviewMode ? "bg-violet-500 text-slate-950" : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptPreviewMode(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold transition ${
                      scriptPreviewMode ? "bg-violet-500 text-slate-950" : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    Vista Lectura
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onCopy(`reel-full-${safeIdx}`, fullScriptExport, "Guión completo del Reel")
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold transition"
                >
                  {copiedKey === `reel-full-${safeIdx}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar Guión
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTeleprompter(currentReel)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-slate-950 text-xs font-bold transition"
                >
                  <Tv className="w-3.5 h-3.5" />
                  Teleprompter
                </button>
              </div>
            </div>

            {scriptPreviewMode ? (
              <div className="rounded-xl border border-slate-300 bg-slate-50 text-slate-900 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
                    Guión listo para leer en cámara · ~{estimatedSeconds}s
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {currentReel.blocks?.length || 0} bloques
                  </span>
                </div>
                <div className="space-y-4">
                  {currentReel.blocks?.map((blk, bIdx) => (
                    <div key={blk.block_id || bIdx} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                        <span>
                          {bIdx + 1}. {blk.section_label}
                        </span>
                        <span className="font-mono">{blk.timecode}</span>
                      </div>
                      <p className="text-base font-medium text-slate-950 leading-relaxed">
                        {blk.audio_voiceover}
                      </p>
                      <p className="text-xs text-violet-700 font-semibold">
                        En pantalla: {blk.on_screen_text} · Plano: {blk.visual_direction}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {currentReel.blocks?.map((blk, bIdx) => (
                  <div
                    key={blk.block_id || bIdx}
                    className="rounded-xl border border-slate-700/80 bg-[#050811] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-cyan-300">
                        {bIdx + 1}. {blk.section_label}
                      </span>
                      <span className="font-mono text-slate-400">{blk.timecode}</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Lo que dices (Voz)
                        </label>
                        <textarea
                          rows={3}
                          value={blk.audio_voiceover}
                          onChange={(e) => {
                            const blocks = currentReel.blocks.map((item, j) =>
                              j === bIdx ? { ...item, audio_voiceover: e.target.value } : item
                            );
                            updateCurrentReel({ blocks });
                          }}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                            Texto en pantalla
                          </label>
                          <input
                            type="text"
                            value={blk.on_screen_text}
                            onChange={(e) => {
                              const blocks = currentReel.blocks.map((item, j) =>
                                j === bIdx ? { ...item, on_screen_text: e.target.value } : item
                              );
                              updateCurrentReel({ blocks });
                            }}
                            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400">Plano: {blk.visual_direction}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Video Upload & Auto Editor + Social Captions (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-emerald-500/40 bg-slate-900/90 p-5 space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Scissors className="w-4 h-4 text-emerald-400" />
                Edición Automática de tu Grabación
              </h4>
              <p className="text-xs text-slate-300">
                Sube el vídeo grabado con el móvil o cámara. La app quita silencios, nivela la voz (-14 LUFS) y añade subtítulos en 9:16.
              </p>

              <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-600 hover:border-emerald-400 bg-[#050811] px-4 py-4 cursor-pointer text-xs font-semibold text-slate-200 transition">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>{uploading ? "Subiendo vídeo..." : "Elegir vídeo grabado (.mp4 / .mov)"}</span>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.mkv"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
              </label>

              {currentReel.raw_media_url && (
                <p className="text-[11px] font-mono text-emerald-300 truncate">
                  Archivo listo: {currentReel.raw_media_url}
                </p>
              )}

              <button
                type="button"
                disabled={processing}
                onClick={() => void handleProcessVideo()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition disabled:opacity-60"
              >
                <Scissors className="w-4 h-4" />
                {processing ? "Editando con FFmpeg + Whisper..." : "Editar Vídeo Automáticamente"}
              </button>

              {(lastQc || currentReel.master_media_url || currentReel.external_stream_url) && (
                <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/40 p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-emerald-300">✓ Vídeo editado en 9:16 listo</p>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[10px] font-bold">
                      {currentReel.selected_video_version === "external"
                        ? `Versión: ${currentReel.external_source_tool === "codex" ? "Codex" : "Claude Code"}`
                        : "Versión: KigalContent IA"}
                    </span>
                  </div>
                  {lastQc && currentReel.selected_video_version !== "external" && (
                    <p className="text-slate-300">
                      Silencios recortados: {lastQc.silences_trimmed} · Sonoridad: {lastQc.measured_lufs} LUFS
                    </p>
                  )}

                  {(currentReel.kigalcontent_master_media_url || lastQc) &&
                    currentReel.external_master_media_url && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSelectVideoVersion("kigalcontent")}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                            currentReel.selected_video_version !== "external"
                              ? "bg-emerald-500 text-slate-950 border-emerald-300"
                              : "bg-slate-900 text-slate-300 border-slate-700 hover:text-white"
                          }`}
                        >
                          Usar KigalContent
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectVideoVersion("external")}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                            currentReel.selected_video_version === "external"
                              ? "bg-violet-500 text-white border-violet-300"
                              : "bg-slate-900 text-slate-300 border-slate-700 hover:text-white"
                          }`}
                        >
                          Usar Claude / Codex
                        </button>
                      </div>
                    )}

                  {currentReel.external_stream_url &&
                    currentReel.selected_video_version === "external" && (
                      <video
                        controls
                        src={`${getApiBaseUrl()}${currentReel.external_stream_url}`}
                        className="w-full max-h-60 rounded-lg border border-slate-700 bg-black"
                      />
                    )}

                  <a
                    href={
                      currentReel.external_stream_url &&
                      currentReel.selected_video_version === "external"
                        ? `${getApiBaseUrl()}${currentReel.external_stream_url}`
                        : `${getApiBaseUrl()}/api/v1/media/${projectId}/master-file`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-cyan-300 font-semibold underline"
                  >
                    Descargar vídeo elegido (.mp4)
                  </a>
                </div>
              )}
            </div>

            {/* External AI Video Edit Export & Re-import (Claude Code / Codex) */}
            <div className="rounded-2xl border border-violet-500/45 bg-slate-900/90 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-violet-400" />
                  Editar con tu Claude Code / Codex (0 € API)
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-[10px] font-bold text-violet-200">
                  3 Agentes + Skills
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Copia el prompt completo (con el equipo de 3 agentes, skills y herramientas) para editar este Reel en Claude Code o Codex, y vuelve a subir aquí el `.mp4` que más te guste.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "ffmpeg_whisper", label: "FFmpeg + Whisper" },
                    { id: "hyperframes", label: "HyperFrames" },
                    { id: "remotion", label: "Remotion" },
                  ] as const
                ).map((eng) => (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => setVideoEngine(eng.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                      videoEngine === eng.id
                        ? "bg-violet-500 text-white border-violet-300"
                        : "bg-[#050811] text-slate-300 border-slate-700 hover:text-white"
                    }`}
                  >
                    {eng.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  onCopy(
                    `reel-ext-prompt-${safeIdx}`,
                    buildExternalReelEditPrompt({
                      reel: currentReel,
                      projectTitle,
                      assetCode,
                      creatorName,
                      niche,
                      engine: videoEngine,
                    }),
                    "Prompt multiagente de vídeo para Claude Code / Codex"
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold transition"
              >
                {copiedKey === `reel-ext-prompt-${safeIdx}` ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                Copiar Prompt para Claude Code / Codex
              </button>

              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-300">
                    ¿Ya tienes el vídeo editado? Súbelo aquí:
                  </span>
                  <div className="inline-flex rounded-md bg-[#050811] border border-slate-700 p-0.5">
                    <button
                      type="button"
                      onClick={() => setSourceTool("claude_code")}
                      className={`px-2 py-0.5 rounded font-bold ${
                        sourceTool === "claude_code" ? "bg-violet-500 text-white" : "text-slate-400"
                      }`}
                    >
                      Claude Code
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceTool("codex")}
                      className={`px-2 py-0.5 rounded font-bold ${
                        sourceTool === "codex" ? "bg-sky-500 text-slate-950" : "text-slate-400"
                      }`}
                    >
                      Codex
                    </button>
                  </div>
                </div>

                <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-violet-500/45 hover:border-violet-400 bg-[#050811] px-4 py-3 cursor-pointer text-xs font-semibold text-violet-100 transition">
                  <Upload className="w-4 h-4 text-violet-400" />
                  <span>
                    {uploadingMaster
                      ? "Subiendo vídeo final..."
                      : `Subir Vídeo Final (${sourceTool === "codex" ? "Codex" : "Claude Code"})`}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.mkv"
                    onChange={(e) => void handleUploadExternalMaster(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white">Texto para Publicar este Reel</h4>
                <div className="inline-flex rounded-lg bg-[#050811] border border-slate-700 p-0.5 text-[11px]">
                  {(["instagram", "tiktok", "youtube"] as const).map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setCopyPlatform(plat)}
                      className={`px-2.5 py-1 rounded-md font-bold capitalize transition ${
                        copyPlatform === plat ? "bg-cyan-500 text-slate-950" : "text-slate-400"
                      }`}
                    >
                      {plat === "youtube" ? "Shorts" : plat}
                    </button>
                  ))}
                </div>
              </div>

              {copyPlatform === "youtube" && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400 font-semibold">Título YouTube Shorts</span>
                    <span
                      className={`font-mono font-bold ${
                        (currentReel.youtube_shorts_title || "").length <= 60
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      {(currentReel.youtube_shorts_title || "").length}/60
                    </span>
                  </div>
                  <input
                    type="text"
                    value={currentReel.youtube_shorts_title}
                    onChange={(e) => updateCurrentReel({ youtube_shorts_title: e.target.value })}
                    placeholder="Título para YouTube Shorts"
                    className="w-full rounded-lg bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-semibold text-white"
                  />
                </div>
              )}

              <textarea
                rows={4}
                value={
                  copyPlatform === "instagram"
                    ? currentReel.instagram_caption
                    : copyPlatform === "tiktok"
                      ? currentReel.tiktok_caption
                      : currentReel.youtube_shorts_description
                }
                onChange={(e) => {
                  if (copyPlatform === "instagram") {
                    updateCurrentReel({ instagram_caption: e.target.value });
                  } else if (copyPlatform === "tiktok") {
                    updateCurrentReel({ tiktok_caption: e.target.value });
                  } else {
                    updateCurrentReel({ youtube_shorts_description: e.target.value });
                  }
                }}
                className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-slate-100"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCopy(
                      `reel-copy-${safeIdx}-${copyPlatform}`,
                      copyPlatform === "instagram"
                        ? currentReel.instagram_caption
                        : copyPlatform === "tiktok"
                          ? currentReel.tiktok_caption
                          : `${currentReel.youtube_shorts_title}\n\n${currentReel.youtube_shorts_description}`,
                      "Texto del Reel"
                    )
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white border border-slate-600"
                >
                  {copiedKey === `reel-copy-${safeIdx}-${copyPlatform}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar Texto
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => onSyncReelToPlanner(safeIdx)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-bold"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  {syncing ? "Guardando..." : "Enviar al Planificador"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
