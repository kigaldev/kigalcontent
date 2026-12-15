"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Check,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  Rocket,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { apiClient, type InspirationReferenceItem } from "@/lib/api";
import { toSafeHttpUrl } from "@/lib/urlSafety";
import { useEngineStore } from "@/store/useEngineStore";

interface InspirationBankViewProps {
  onRefresh: () => Promise<void>;
}

const MEDIA_TYPES = [
  { id: "reel_video", label: "🎬 Reel / Vídeo", icon: Film },
  { id: "carousel_image", label: "🖼️ Carrusel / Imagen", icon: ImageIcon },
  { id: "editing_style", label: "✂️ Estilo de Edición", icon: Scissors },
] as const;

async function fileToBase64DataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

async function extractVideoFrameJpeg(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("No se pudo leer el vídeo."));
    });
    video.currentTime = Math.min(1.0, (video.duration || 2) / 3);
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      setTimeout(resolve, 600);
    });
    const w = Math.min(960, video.videoWidth || 720);
    const h = Math.round(w * ((video.videoHeight || 1280) / (video.videoWidth || 720)));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressImageToJpeg(file: File): Promise<string> {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Imagen inválida."));
      el.src = objUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return await fileToBase64DataUrl(file);
    ctx.fillStyle = "#0B0D10";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function InspirationBankView({ onRefresh }: InspirationBankViewProps) {
  const { backendOnline, setActiveTab, setSelectedProjectId, showToast } = useEngineStore(
    useShallow((s) => ({
      backendOnline: s.backendOnline,
      setActiveTab: s.setActiveTab,
      setSelectedProjectId: s.setSelectedProjectId,
      showToast: s.showToast,
    }))
  );

  const [items, setItems] = useState<InspirationReferenceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");

  // Add form state
  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<string>("reel_video");
  const [sourceUrl, setSourceUrl] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [previewFrameB64, setPreviewFrameB64] = useState<string | null>(null);
  const [whatILike, setWhatILike] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [replicatingId, setReplicatingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadItems = useCallback(async () => {
    if (!backendOnline) return;
    setLoading(true);
    try {
      const res = await apiClient.listInspiration();
      setItems(res.items || []);
    } catch {
      // keep existing items on transient error
    } finally {
      setLoading(false);
    }
  }, [backendOnline]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    if (!backendOnline) {
      showToast("error", "Sin conexión con el servidor.");
      return;
    }
    if (file.size > 24 * 1024 * 1024) {
      showToast("error", "El archivo supera los 24 MB. Usa un vídeo más corto o pega su enlace.");
      return;
    }

    setUploadingFile(true);
    try {
      const isVideo = file.type.startsWith("video/");
      setMediaType(isVideo ? "reel_video" : "carousel_image");
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
      }

      if (isVideo) {
        const frame = await extractVideoFrameJpeg(file);
        if (frame) {
          setPreviewFrameB64(frame);
          const thumbUp = await apiClient.uploadPublishingMedia({
            filename: `thumb-${Date.now()}.jpg`,
            content_type: "image/jpeg",
            data_base64: frame,
          });
          setThumbnailUrl(thumbUp.url);
        }
        const vidB64 = await fileToBase64DataUrl(file);
        const vidUp = await apiClient.uploadPublishingMedia({
          filename: file.name,
          content_type: file.type || "video/mp4",
          data_base64: vidB64,
        });
        setSourceUrl(vidUp.url);
        showToast("success", "✅ Vídeo subido. Ahora cuenta qué te gusta y pulsa Guardar.");
      } else {
        const jpegB64 = await compressImageToJpeg(file);
        setPreviewFrameB64(jpegB64);
        const imgUp = await apiClient.uploadPublishingMedia({
          filename: `${file.name.replace(/\.[^.]+$/, "")}.jpg`,
          content_type: "image/jpeg",
          data_base64: jpegB64,
        });
        setSourceUrl(imgUp.url);
        setThumbnailUrl(imgUp.url);
        showToast("success", "✅ Imagen subida y lista para analizar con IA.");
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error subiendo archivo");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSaveInspiration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("info", "Ponle un nombre corto a esta referencia (ej. «Reel ritmo rápido»).");
      return;
    }
    if (!backendOnline) {
      showToast("error", "Sin conexión con el servidor.");
      return;
    }
    setSaving(true);
    try {
      const created = await apiClient.createInspiration({
        title: title.trim(),
        media_type: mediaType,
        source_url: sourceUrl.trim() || undefined,
        thumbnail_url: thumbnailUrl.trim() || undefined,
        preview_image_base64: previewFrameB64 || undefined,
        what_i_like: whatILike.trim(),
        apply_to_future: true,
      });
      setItems((prev) => [created, ...prev]);
      setTitle("");
      setSourceUrl("");
      setThumbnailUrl("");
      setPreviewFrameB64(null);
      setWhatILike("");
      showToast("success", "✨ Referencia guardada y analizada por la IA.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error guardando referencia");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleApply = async (item: InspirationReferenceItem) => {
    try {
      const updated = await apiClient.updateInspiration(item.id, {
        apply_to_future: !item.apply_to_future,
      });
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error actualizando");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiClient.deleteInspiration(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
      showToast("info", "Referencia eliminada.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error eliminando");
    }
  };

  const handleReplicateInKanban = async (item: InspirationReferenceItem) => {
    setReplicatingId(item.id);
    try {
      const proj = await apiClient.createProjectFromInspiration(item.id);
      await onRefresh();
      setSelectedProjectId(proj.id);
      setActiveTab("campaign-wizard");
      showToast(
        "success",
        `🚀 Idea «${proj.asset_code}» creada en la Fábrica de 8 Pasos lista para generar.`
      );
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Error creando idea");
    } finally {
      setReplicatingId(null);
    }
  };

  const visibleItems =
    filterType === "all" ? items : items.filter((i) => i.media_type === filterType);

  return (
    <div className="space-y-6">
      {/* Add New Reference Card (Ultra-Simple 1-Step Form) */}
      <form
        onSubmit={handleSaveInspiration}
        className="glass-panel p-5 space-y-4 border border-cyan-500/25"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              Añadir Nueva Referencia (Imagen, Vídeo o Enlace)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Sube un Reel/captura que te guste o pega su enlace. La IA extrae el gancho, el ritmo de edición y la fórmula para replicarlo.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MEDIA_TYPES.map((mt) => (
              <button
                key={mt.id}
                type="button"
                onClick={() => setMediaType(mt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  mediaType === mt.id
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500"
                }`}
              >
                {mt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Drop/Upload Box */}
          <div className="lg:col-span-4 space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/mp4,video/quicktime,video/webm"
              className="hidden"
              onChange={(e) => {
                void handleFileUpload(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={uploadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-xl border-2 border-dashed border-cyan-500/35 hover:border-cyan-400 bg-slate-950/70 p-4 text-center transition flex flex-col items-center justify-center gap-2 min-h-[140px]"
            >
              {uploadingFile ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                  <span className="text-xs font-semibold text-cyan-200">
                    Subiendo archivo...
                  </span>
                </>
              ) : thumbnailUrl ? (
                <div className="space-y-1.5 w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumbnailUrl}
                    alt="Vista previa"
                    className="max-h-28 mx-auto rounded-lg object-contain border border-slate-700"
                  />
                  <span className="text-[11px] text-emerald-300 font-semibold block">
                    ✓ Archivo listo · Pulsa para cambiar
                  </span>
                </div>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-cyan-400" />
                  <span className="text-xs font-bold text-white">
                    Subir imagen o vídeo corto (.mp4 / .jpg / .png)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Hasta 24 MB · O pega un enlace a la derecha
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Right: Simple Fields */}
          <div className="lg:col-span-8 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  1. Nombre corto de esta referencia *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Reel cortes rápidos con subtítulos grandes"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  2. Enlace de Instagram / TikTok / YouTube (opcional)
                </label>
                <div className="relative">
                  <Link2 className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://www.instagram.com/reel/..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                3. ¿Qué te gusta de este vídeo o imagen? (Qué quieres replicar)
              </label>
              <textarea
                rows={2}
                value={whatILike}
                onChange={(e) => setWhatILike(e.target.value)}
                placeholder="Ej. Me gusta cómo empieza con una pregunta directa en 2 segundos, cambia de plano cada frase y usa textos cortos limpios..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || uploadingFile || !backendOnline}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow-sm transition"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>
                  {saving ? "Analizando con IA y guardando..." : "✨ Guardar y Analizar con IA"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: `Todos (${items.length})` },
            { id: "reel_video", label: "🎬 Reels / Vídeos" },
            { id: "carousel_image", label: "🖼️ Carruseles / Imágenes" },
            { id: "editing_style", label: "✂️ Edición" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                filterType === f.id
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-400">
          Activas para inspirar futuros guiones:{" "}
          <strong className="text-emerald-300">
            {items.filter((i) => i.apply_to_future).length}
          </strong>
        </span>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="glass-panel p-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          <span>Cargando tu Banco de Inspiración...</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="glass-panel p-10 text-center space-y-2">
          <p className="text-sm font-bold text-white">
            Tu Banco de Inspiración está listo
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Sube aquí arriba tu primer Reel, captura de carrusel o enlace que quieras usar como referencia de edición y la IA extraerá su fórmula automáticamente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleItems.map((item) => {
            const bd = item.ai_breakdown || {};
            const isVideoUrl =
              item.source_url &&
              /\.(mp4|mov|webm)(\?|$)/i.test(item.source_url);

            return (
              <article
                key={item.id}
                className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-3 border border-white/10"
              >
                <div className="space-y-3">
                  {/* Top Media Preview */}
                  {isVideoUrl && item.source_url ? (
                    <video
                      src={item.source_url}
                      poster={item.thumbnail_url || undefined}
                      controls
                      className="w-full max-h-56 rounded-xl bg-black border border-slate-800 object-contain"
                    />
                  ) : item.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnail_url}
                      alt={item.title}
                      className="w-full max-h-56 rounded-xl bg-slate-950 border border-slate-800 object-cover"
                    />
                  ) : null}

                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 mb-1">
                        {MEDIA_TYPES.find((m) => m.id === item.media_type)?.label ||
                          "Referencia"}
                      </span>
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {item.title}
                      </h3>
                    </div>

                    {toSafeHttpUrl(item.source_url) && (
                      <a
                        href={toSafeHttpUrl(item.source_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400 text-cyan-300 shrink-0"
                        title="Abrir enlace o archivo original"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {item.what_i_like && (
                    <p className="text-xs text-slate-300 italic bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-2">
                      «{item.what_i_like}»
                    </p>
                  )}

                  {/* AI Breakdown */}
                  <div className="space-y-1.5 text-[11px] bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                    {bd.hook_pattern && (
                      <p className="text-slate-200">
                        <strong className="text-cyan-300">🧲 Gancho:</strong>{" "}
                        {bd.hook_pattern}
                      </p>
                    )}
                    {bd.editing_pace && (
                      <p className="text-slate-300">
                        <strong className="text-amber-300">✂️ Ritmo:</strong>{" "}
                        {bd.editing_pace}
                      </p>
                    )}
                    {bd.visual_style && (
                      <p className="text-slate-300">
                        <strong className="text-violet-300">🎨 Visual:</strong>{" "}
                        {bd.visual_style}
                      </p>
                    )}
                    {bd.replicable_formula && (
                      <p className="text-emerald-200 pt-1 border-t border-slate-800">
                        <strong>📋 Fórmula:</strong> {bd.replicable_formula}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => void handleToggleApply(item)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                      item.apply_to_future
                        ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/40"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}
                  >
                    {item.apply_to_future ? <Check className="h-3 w-3" /> : null}
                    <span>{item.apply_to_future ? "Activa en IA" : "Pausada"}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={replicatingId === item.id}
                      onClick={() => void handleReplicateInKanban(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-[11px] transition"
                    >
                      {replicatingId === item.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Rocket className="h-3 w-3" />
                      )}
                      <span>Replicar en 8 Pasos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition"
                      title="Eliminar referencia"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
