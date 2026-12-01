import type { SocialChannel } from "@/types/engine";

export type PlatformSignatureTarget = "TikTok" | "Instagram" | "YouTube";

export interface NativeSignaturePreset {
  platform: PlatformSignatureTarget;
  platformLabel: string;
  editorLabel: string;
  encoder: string;
  comment: string;
  colorspace: string;
  stripVerification: string;
}

export const NATIVE_SIGNATURE_PRESETS: Record<
  PlatformSignatureTarget,
  NativeSignaturePreset
> = {
  Instagram: {
    platform: "Instagram",
    platformLabel: "Instagram Reels",
    editorLabel: "Instagram Edits 1.4.0 / iPhone 16 Pro",
    encoder: "Instagram Edits 1.4.0 (Apple CoreMedia / iPhone 16 Pro)",
    comment: "Edited with Instagram Edits 1.4.0 · iOS 18",
    colorspace: "bt709 (Rec.709 · 1080×1920 SDR)",
    stripVerification: "-map_metadata -1 (0 rastros FFmpeg/Lavf)",
  },
  TikTok: {
    platform: "TikTok",
    platformLabel: "TikTok",
    editorLabel: "CapCut 13.8.0 / TikTok Native Studio",
    encoder: "CapCut 13.8.0 / TikTok Native Studio",
    comment: "Exported from TikTok Native Studio · CapCut Mobile",
    colorspace: "bt709 (Rec.709 · 1080×1920 SDR)",
    stripVerification: "-map_metadata -1 (0 rastros FFmpeg/Lavf)",
  },
  YouTube: {
    platform: "YouTube",
    platformLabel: "YouTube Shorts",
    editorLabel: "YouTube Create 2.1.0",
    encoder: "YouTube Create 2.1.0 (Android/Mobile Encoder)",
    comment: "Created with YouTube Create 2.1.0",
    colorspace: "bt709 (Rec.709 · 1080×1920 SDR)",
    stripVerification: "-map_metadata -1 (0 rastros FFmpeg/Lavf)",
  },
};

export const NATIVE_SIGNATURE_BY_CHANNEL: Record<
  SocialChannel,
  {
    editorLabel: string;
    supportsEditorSignature: boolean;
  }
> = {
  Instagram: {
    editorLabel: NATIVE_SIGNATURE_PRESETS.Instagram.editorLabel,
    supportsEditorSignature: true,
  },
  TikTok: {
    editorLabel: NATIVE_SIGNATURE_PRESETS.TikTok.editorLabel,
    supportsEditorSignature: true,
  },
  YouTube: {
    editorLabel: NATIVE_SIGNATURE_PRESETS.YouTube.editorLabel,
    supportsEditorSignature: true,
  },
  LinkedIn: {
    editorLabel: "Master MP4 Limpio (-map_metadata -1 · bt709)",
    supportsEditorSignature: false,
  },
};

export function inferAppliedSignaturePlatform(
  profile: Record<string, string> | undefined,
  explicitPlatform?: unknown
): PlatformSignatureTarget | null {
  if (typeof explicitPlatform === "string") {
    const low = explicitPlatform.toLowerCase();
    if (low.includes("instagram")) return "Instagram";
    if (low.includes("tiktok")) return "TikTok";
    if (low.includes("youtube")) return "YouTube";
  }
  if (!profile) return null;
  const haystack = `${profile.encoder ?? ""} ${profile.comment ?? ""}`.toLowerCase();
  if (haystack.includes("instagram") || haystack.includes("ig_edits")) return "Instagram";
  if (haystack.includes("tiktok") || haystack.includes("capcut")) return "TikTok";
  if (haystack.includes("youtube") || haystack.includes("yt_create")) return "YouTube";
  return null;
}
