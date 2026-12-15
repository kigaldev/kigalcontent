"use client";

import React, { useState } from "react";
import { Bookmark, Heart, MessageCircle, Share2, ShieldCheck, Smartphone } from "lucide-react";
import type { ReelItemPayload } from "@/types/engine";

interface ReelSafeZonePreviewProps {
  reel: ReelItemPayload;
  handle?: string;
}

export function ReelSafeZonePreview({
  reel,
  handle = "@kigaldev",
}: ReelSafeZonePreviewProps) {
  const blocks = reel.blocks || [];
  const [platform, setPlatform] = useState<"instagram" | "tiktok" | "youtube">("instagram");
  const [blockIdx, setBlockIdx] = useState(0);
  const [showSafeZones, setShowSafeZones] = useState(true);

  const safeBlockIdx = Math.min(blockIdx, Math.max(0, blocks.length - 1));
  const activeBlock = blocks[safeBlockIdx];

  const captionLine =
    platform === "instagram"
      ? reel.instagram_caption
      : platform === "tiktok"
        ? reel.tiktok_caption
        : reel.youtube_shorts_title || reel.youtube_shorts_description;

  const voiceLine = activeBlock?.audio_voiceover
    ? activeBlock.audio_voiceover.split(/\s+/).slice(0, 12).join(" ") +
      (activeBlock.audio_voiceover.split(/\s+/).length > 12 ? "…" : "")
    : reel.hook_0_3s;

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-cyan-400" />
          Vista Previa 9:16 y Zonas Seguras
        </h4>
        <button
          type="button"
          onClick={() => setShowSafeZones((prev) => !prev)}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
            showSafeZones
              ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
              : "border-slate-700 bg-slate-950 text-slate-400"
          }`}
        >
          <ShieldCheck className="w-3 h-3" />
          {showSafeZones ? "Zonas UI visibles" : "Mostrar zonas UI"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[#050811] border border-slate-700 p-0.5 text-[11px]">
          {(
            [
              { id: "instagram", label: "IG Reels" },
              { id: "tiktok", label: "TikTok" },
              { id: "youtube", label: "Shorts" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlatform(p.id)}
              className={`px-2.5 py-1 rounded-md font-bold transition ${
                platform === p.id ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {blocks.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {blocks.map((b, i) => (
              <button
                key={b.block_id || i}
                type="button"
                onClick={() => setBlockIdx(i)}
                className={`px-2 py-1 rounded-md border text-[10px] font-mono font-bold transition ${
                  safeBlockIdx === i
                    ? "border-violet-400 bg-violet-500/25 text-white"
                    : "border-slate-700 bg-[#050811] text-slate-400 hover:text-white"
                }`}
              >
                B{i + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 9:16 Phone Frame */}
      <div className="mx-auto max-w-[260px] aspect-[9/16] rounded-[26px] border-2 border-slate-600 bg-gradient-to-b from-slate-900 via-[#0f172a] to-black relative overflow-hidden shadow-2xl">
        {/* Top Unsafe Zone (15%) */}
        <div
          className={`absolute inset-x-0 top-0 h-[15%] px-3 pt-2.5 flex items-start justify-between text-[10px] font-bold text-white/85 ${
            showSafeZones ? "bg-rose-500/15 border-b border-dashed border-rose-400/50" : ""
          }`}
        >
          <span>{platform === "tiktok" ? "Siguiendo · Para ti" : platform === "youtube" ? "Shorts" : "Reels"}</span>
          {showSafeZones && (
            <span className="text-[9px] text-rose-200 bg-rose-950/80 px-1.5 py-0.5 rounded">
              15% libre
            </span>
          )}
        </div>

        {/* Right Action Rail Unsafe Zone (18%) */}
        <div
          className={`absolute right-0 top-[24%] bottom-[26%] w-[18%] flex flex-col items-center justify-end gap-3 pb-2 text-white/85 ${
            showSafeZones ? "bg-rose-500/10 border-l border-dashed border-rose-400/40" : ""
          }`}
        >
          <Heart className="w-4 h-4" />
          <MessageCircle className="w-4 h-4" />
          <Share2 className="w-4 h-4" />
          <Bookmark className="w-4 h-4" />
        </div>

        {/* Center Safe Canvas */}
        <div className="absolute top-[16%] bottom-[26%] left-3 right-[20%] flex flex-col items-center justify-center text-center gap-3 px-1">
          {activeBlock?.on_screen_text && (
            <div className="rounded-lg bg-cyan-400 text-slate-950 px-2.5 py-1.5 text-[11px] font-black uppercase tracking-tight shadow-md">
              {activeBlock.on_screen_text}
            </div>
          )}

          <p className="text-[10px] text-slate-300/90 italic leading-snug line-clamp-2">
            🎬 {activeBlock?.visual_direction || "Plano directo a cámara"}
          </p>

          <div className="mt-2 rounded-lg bg-black/75 border border-white/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 leading-snug">
            {voiceLine || "Subtítulo dinámico en zona segura"}
          </div>
        </div>

        {/* Bottom Unsafe Zone (25%) */}
        <div
          className={`absolute inset-x-0 bottom-0 h-[25%] px-3 pb-3 pt-2 flex flex-col justify-end text-left ${
            showSafeZones ? "bg-rose-500/15 border-t border-dashed border-rose-400/50" : "bg-gradient-to-t from-black/85 to-transparent"
          }`}
        >
          <p className="text-[11px] font-bold text-white truncate">{handle}</p>
          <p className="text-[10px] text-slate-200 line-clamp-2 leading-tight">
            {captionLine || reel.angle_title}
          </p>
        </div>
      </div>

      <p className="text-[11px] text-slate-400 text-center">
        Todo lo que ves en la zona central queda 100% libre de botones en {platform === "instagram" ? "Instagram" : platform === "tiktok" ? "TikTok" : "YouTube Shorts"}.
      </p>
    </div>
  );
}
