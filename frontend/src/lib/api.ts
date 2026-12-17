import type {
  AdCampaignGenerateRequest,
  AdCampaignResponse,
  AnalyticsOverview,
  AuditLogEntry,
  BestTimeHeatmapResponse,
  BlogTargetSite,
  CampaignKit,
  CampaignStepId,
  ComposerPostCreateRequest,
  ContentProject,
  ContentFormat,
  ConversionGoal,
  CreatorProfile,
  DurationPreset,
  FSMState,
  GitHubRepoItem,
  IdeaAIEvaluationRequest,
  IdeaAIEvaluationResponse,
  IdeaChatRefineRequest,
  IdeaChatRefineResponse,
  IdeaStudyPayload,
  KigalChatInteraction,
  KigalChatStatus,
  LeadMagnetItem,
  LinkedInAdLibrarySearchRequest,
  LinkedInAdLibrarySearchResponse,
  LinkedInAdLibraryStatusResponse,
  MediaQCReport,
  N8nLiveStatusResponse,
  N8nWorkflowTemplate,
  ProjectDetail,
  PublishingCalendarResponse,
  RMTADiagnosisResponse,
  ScriptTargetPlatform,
  SocialAccountItem,
  SocialChannel,
  SocialPost,
  TwoColumnScriptBlock,
  WatchTimeShareResponse,
  ZImageStatusResponse,
} from "@/types/engine";
import {
  DEFAULT_PRODUCTION_BACKEND_URL,
  normalizeBackendUrl,
} from "@/lib/backendUrl";

function isAllowedBackendOverride(raw: string): boolean {
  const normalized = normalizeBackendUrl(raw);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Resolves the API base URL depending on execution environment:
 * 1. Build/runtime env: `NEXT_PUBLIC_API_URL` or `BACKEND_URL`.
 * 2. Client override: `localStorage.getItem("ACE_BACKEND_URL")` (validated https or localhost).
 * 3. Vercel deployment fallback: production Railway backend so every browser works out of the box.
 * 4. Self-hosted browser fallback: `window.location.origin` on non-localhost origins.
 * 5. Local development fallback: `http://localhost:8000`.
 */
export function getApiBaseUrl(): string {
  let url = "";

  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    url = process.env.NEXT_PUBLIC_API_URL;
  } else if (typeof process !== "undefined" && process.env.BACKEND_URL) {
    url = process.env.BACKEND_URL;
  }

  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem("ACE_BACKEND_URL");
      if (stored && stored.trim() && isAllowedBackendOverride(stored)) {
        url = stored.trim();
      }
    } catch {
      // localStorage restricted/unavailable
    }

    if (!url && window.location?.hostname) {
      const host = window.location.hostname;
      if (host.includes("vercel.app")) {
        url = DEFAULT_PRODUCTION_BACKEND_URL;
      } else if (host !== "localhost" && host !== "127.0.0.1") {
        url = window.location.origin;
      }
    }
  } else if (!url && typeof process !== "undefined" && process.env.VERCEL) {
    url = DEFAULT_PRODUCTION_BACKEND_URL;
  }

  if (!url) {
    url = "http://localhost:8000";
  }

  return normalizeBackendUrl(url);
}

export function setCustomBackendUrl(url: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (url && url.trim() && isAllowedBackendOverride(url)) {
      window.localStorage.setItem("ACE_BACKEND_URL", normalizeBackendUrl(url));
    } else if (!url || !url.trim()) {
      window.localStorage.removeItem("ACE_BACKEND_URL");
    }
  } catch {
    // ignore
  }
}

export function getCustomBackendUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem("ACE_BACKEND_URL");
    return stored && isAllowedBackendOverride(stored) ? stored : null;
  } catch {
    return null;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const targetUrl = `${base}/api/v1${normalizedPath}`;

  const res = await fetch(targetUrl, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      message = err.detail || message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export interface InspirationReferenceItem {
  id: string;
  title: string;
  media_type: string;
  source_url: string | null;
  thumbnail_url: string | null;
  what_i_like: string;
  ai_breakdown: {
    hook_pattern?: string;
    editing_pace?: string;
    visual_style?: string;
    subtitle_style?: string;
    replicable_formula?: string;
    tags?: string[];
    analyzed_by?: string;
  };
  apply_to_future: boolean;
  created_at: string | null;
}

export const apiClient = {
  get apiBase(): string {
    return getApiBaseUrl();
  },

  health: async (customUrl?: string): Promise<{ status: string }> => {
    const rawBase = customUrl || getApiBaseUrl();
    const cleanBase = normalizeBackendUrl(rawBase);

    const candidateEndpoints = [
      `${cleanBase}/health`,
      `${cleanBase}/api/health`,
      `${cleanBase}/api/v1/health`,
    ];

    let lastError: Error | null = null;
    for (const ep of candidateEndpoints) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);
        const res = await fetch(ep, {
          cache: "no-store",
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          return await res.json();
        }
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }

    throw new Error(lastError?.message || `Servidor no responde en ${cleanBase}`);
  },

  listProjects: () => requestJson<ContentProject[]>("/projects"),

  getProjectDetail: (projectId: string) =>
    requestJson<ProjectDetail>(`/projects/${projectId}`),

  createProject: (payload: {
    working_title: string;
    target_duration: DurationPreset;
    conversion_goal: ConversionGoal;
    tam_classification: "CORE_80" | "EXPANSION_20";
    impact: number;
    confidence: number;
    ease: number;
    context_notes?: string;
    source_origin?: string;
    target_platforms?: ScriptTargetPlatform[];
    content_format?: ContentFormat;
  }) =>
    requestJson<ContentProject>("/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProject: (
    projectId: string,
    payload: { working_title?: string; context_notes?: string }
  ) =>
    requestJson<ContentProject>(`/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteProject: (projectId: string) =>
    requestJson<{ deleted: boolean; project_id: string; asset_code: string }>(
      `/projects/${projectId}`,
      { method: "DELETE" }
    ),

  updateProjectPlatforms: (projectId: string, targetPlatforms: ScriptTargetPlatform[]) =>
    requestJson<ContentProject>(`/projects/${projectId}/platforms`, {
      method: "PATCH",
      body: JSON.stringify({ target_platforms: targetPlatforms }),
    }),

  chatRefineIdea: (payload: IdeaChatRefineRequest) =>
    requestJson<IdeaChatRefineResponse>("/ideas/chat-refine", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  evaluateIdeaWithAI: (payload: IdeaAIEvaluationRequest) =>
    requestJson<IdeaAIEvaluationResponse>("/ideas/ai-evaluate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  transitionProject: (
    projectId: string,
    payload: {
      target_state: FSMState;
      agent_or_user: string;
      hitl_token?: string;
      reason?: string;
    }
  ) =>
    requestJson<ContentProject>(`/projects/${projectId}/transition`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getCreatorProfile: () => requestJson<CreatorProfile>("/creator-profile"),

  updateCreatorProfile: (payload: Partial<CreatorProfile>) =>
    requestJson<CreatorProfile>("/creator-profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  importGitHubReposBatch: (payload: {
    repos: Array<{ repo_url_or_slug: string; github_token?: string | null }>;
  }) =>
    requestJson<{
      imported_repos: GitHubRepoItem[];
      suggested_name: string;
      suggested_tagline: string;
      suggested_niche: string;
      suggested_icp: string;
      suggested_project_context: string;
      suggested_strategic_goals: string[];
      suggested_communication_style: string;
      suggested_visual_style: string;
      suggested_content_pillars: string[];
      suggested_voice_guidelines: string;
      suggested_social_accounts: SocialAccountItem[];
      extracted_lead_magnets: LeadMagnetItem[];
    }>("/creator-profile/import-github-batch", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  triggerManyChatKeyword: (payload: {
    keyword: string;
    platform?: string;
    username?: string;
    comment_text?: string;
    /** true: solo comprueba la coincidencia; no suma contadores ni registra nada. */
    dry_run?: boolean;
  }) =>
    requestJson<{
      matched: boolean;
      keyword: string;
      platform: string;
      lead_magnet: LeadMagnetItem | null;
      public_comment_reply?: string;
      dm_reply_text: string;
      delivery_url: string;
      manychat_flow_id?: string | null;
      triggers_count: number;
    }>("/manychat/trigger", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateScript: (
    scriptId: string,
    payload: {
      duration_preset: DurationPreset;
      conversion_goal: ConversionGoal;
      wpm_rate: number;
      two_column_blocks: TwoColumnScriptBlock[];
      hook_variants?: import("@/types/engine").HookCandidate[];
      selected_hook_index: number;
    }
  ) =>
    requestJson<import("@/types/engine").ScriptDocument>(`/scripts/${scriptId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  aiPolishScript: (
    scriptId: string,
    payload: {
      instructions?: string;
      working_title?: string;
      context_notes?: string;
      duration_preset?: DurationPreset;
      conversion_goal?: ConversionGoal;
      wpm_rate?: number;
      current_blocks?: TwoColumnScriptBlock[];
    }
  ) =>
    requestJson<{
      script: import("@/types/engine").ScriptDocument;
      engine: string;
      used_ai_llm: boolean;
    }>(`/scripts/${scriptId}/ai-polish`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  importGoogleDriveMedia: (payload: {
    project_id: string;
    file_url_or_id: string;
    auto_process?: boolean;
  }) =>
    requestJson<MediaQCReport>("/media/google-drive/import", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  initS3Multipart: (payload: {
    project_id: string;
    filename: string;
    part_count: number;
  }) =>
    requestJson<{
      upload_id: string;
      object_key: string;
      bucket: string;
      presigned_part_urls: Array<{ part_number: number; presigned_url: string }>;
      download_url: string;
    }>("/media/s3/multipart-init", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  processMedia: (payload: {
    project_id: string;
    raw_media_url: string;
    silence_noise_db: number;
    min_silence_duration_sec: number;
    target_lufs: number;
    subtitle_y_percent: number;
    target_platform_signature?: string;
  }) =>
    requestJson<MediaQCReport>("/media/process", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateSocialCopy: (payload: {
    project_id: string;
    headline: string;
    core_value: string;
    debate_question: string;
    conversion_goal: ConversionGoal;
  }) =>
    requestJson<SocialPost[]>("/social/copycraft", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateSocialPost: (
    postId: string,
    payload: {
      title?: string | null;
      post_body?: string;
      first_comment?: string | null;
      hashtags?: string[];
      metadata_payload?: Record<string, unknown>;
    }
  ) =>
    requestJson<SocialPost>(`/social/posts/${postId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getZImageStatus: () => requestJson<ZImageStatusResponse>("/zimage/status"),

  prepareVisualPrompt: (payload: {
    title: string;
    body: string;
    channel?: string;
    visual_type?: "CAROUSEL" | "IMAGE" | "INFOGRAPHIC" | "THUMBNAIL_9_16" | "THUMBNAIL_16_9";
    provider?: "z_image" | "nano_banana" | "gpt_images" | "svg_local";
    mode?: "single" | "carousel_plan";
    user_idea?: string;
    slide_count?: number;
  }) =>
    requestJson<{
      ok: boolean;
      mode: "single" | "carousel_plan";
      prompt: string;
      negative_prompt: string;
      headline_suggestion: string;
      visual_notes: string;
      skills_applied: string[];
      engine_used: string;
      slides: Array<{
        slide_number: number;
        role: string;
        objective?: string;
        headline: string;
        subtext: string;
        prompt: string;
      }>;
    }>("/social/prepare-visual-prompt", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateSocialVisual: (payload: {
    title: string;
    body: string;
    channel?: string;
    visual_type: "INFOGRAPHIC" | "IMAGE";
    provider: "z_image" | "nano_banana" | "gpt_images" | "svg_local";
    prompt?: string;
    auto_enhance_prompt?: boolean;
    author_name?: string;
    width?: number;
    height?: number;
    steps?: number;
    seed?: number;
  }) =>
    requestJson<{
      image_url: string;
      provider: string;
      visual_type: string;
      prompt: string;
      note: string;
    }>("/social/generate-visual", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  polishLinkedInPost: (payload: {
    title: string;
    body?: string;
    context_notes?: string;
    project_id?: string | null;
    preferred_engine?: "auto" | "ollama_local" | "anthropic" | "gemini" | "openai";
  }) =>
    requestJson<{
      hook: string;
      post_body: string;
      first_comment: string;
      hashtags: string[];
      engine: string;
      used_ai_llm: boolean;
      note: string;
    }>("/social/polish-linkedin", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  optimizeSocialCopy: (payload: {
    channel: "YouTube" | "Instagram" | "TikTok" | "LinkedIn" | "X";
    title: string;
    body?: string;
    context_notes?: string;
    keyword?: string;
    blocks?: Array<Record<string, unknown>>;
    project_id?: string | null;
    preferred_engine?: "auto" | "ollama" | "anthropic" | "gemini" | "openai";
  }) =>
    requestJson<{
      channel: string;
      title: string;
      post_body: string;
      hashtags: string[];
      engine: string;
      used_ai_llm: boolean;
    }>("/social/optimize-copy", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getLLMConfig: () =>
    requestJson<{
      active_provider: string;
      effective_provider: string;
      ollama_base_url: string;
      ollama_model: string;
      ollama_api_key_configured?: boolean;
      ollama_reachable: boolean;
      ollama_models_detected: string[];
      anthropic_model: string;
      anthropic_key_configured: boolean;
      openai_compatible_base_url: string;
      openai_compatible_model: string;
      openai_compatible_key_configured: boolean;
      gemini_key_configured?: boolean;
    }>("/llm/config"),

  updateLLMConfig: (payload: {
    active_provider?: string;
    ollama_base_url?: string;
    ollama_model?: string;
    ollama_api_key?: string;
    anthropic_api_key?: string;
    openai_compatible_base_url?: string;
    openai_compatible_model?: string;
    openai_compatible_api_key?: string;
  }) =>
    requestJson<{
      active_provider: string;
      effective_provider: string;
      ollama_base_url: string;
      ollama_model: string;
      ollama_api_key_configured?: boolean;
      ollama_reachable: boolean;
      ollama_models_detected: string[];
      anthropic_model: string;
      anthropic_key_configured: boolean;
      openai_compatible_base_url: string;
      openai_compatible_model: string;
      openai_compatible_key_configured: boolean;
      gemini_key_configured?: boolean;
    }>("/llm/config", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  testLLMConnection: (payload: {
    provider?: string;
    ollama_base_url?: string;
    ollama_model?: string;
    ollama_api_key?: string;
  }) =>
    requestJson<{
      reachable: boolean;
      provider: string;
      active_model: string;
      installed_models: string[];
      latency_ms: number;
      sample_output: string;
      fallback_used: boolean;
      message: string;
    }>("/llm/test-connection", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  publishSocial: (payload: {
    project_id: string;
    channels: SocialChannel[];
    social_post_id?: string;
    hitl_token?: string;
    actor: string;
  }) =>
    requestJson<{
      status: string;
      project_id: string;
      publications: Array<{
        status?: string;
        mode?: string;
        error?: string;
        message?: string;
        channel?: string;
        external_platform_id?: string;
        canonical_url?: string;
      }>;
    }>("/social/publish", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getSocialCredentials: () =>
    requestJson<{
      channels: Record<
        string,
        {
          channel: string;
          configured: boolean;
          source: "database" | "env" | "none";
          person_urn: string;
          account_name: string;
          masked_token: string;
        }
      >;
    }>("/social/credentials"),

  saveSocialCredential: (payload: {
    channel: string;
    access_token: string;
    person_urn?: string;
    account_name?: string;
  }) =>
    requestJson<{
      saved: boolean;
      channel: string;
      configured: boolean;
      person_urn: string;
      account_name: string;
    }>("/social/credentials", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  testSocialCredential: (payload: {
    channel: string;
    access_token?: string;
    person_urn?: string;
  }) =>
    requestJson<{
      ok: boolean;
      channel: string;
      account_name?: string;
      person_urn?: string;
      message: string;
    }>("/social/credentials/test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listAuditLogs: () => requestJson<AuditLogEntry[]>("/audit-logs"),

  getAnalyticsOverview: () => requestJson<AnalyticsOverview>("/analytics/overview"),

  syncAnalytics: () =>
    requestJson<import("@/types/engine").AnalyticsSyncResponse>("/analytics/sync", {
      method: "POST",
    }),

  recordManualAnalyticsSnapshot: (payload: {
    project_id: string;
    social_post_id?: string | null;
    channel: string;
    canonical_url?: string | null;
    window_type?: "24h" | "7d" | "30d";
    view_count: number;
    likes: number;
    comments: number;
    shares: number;
    web_clicks?: number;
    leads?: number;
    hold_rate_3s?: number | null;
    completion_rate?: number | null;
  }) =>
    requestJson<{
      ok: boolean;
      social_post_id: string;
      project_id: string;
      view_count: number;
      likes: number;
      comments: number;
      shares: number;
      web_clicks?: number;
      leads?: number;
    }>("/analytics/snapshots/manual", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  calculateWatchTimeShare: (payload: {
    variant_a: { impressions: number; ctr_pct: number; avd_seconds: number };
    variant_b: { impressions: number; ctr_pct: number; avd_seconds: number };
  }) =>
    requestJson<WatchTimeShareResponse>("/analytics/watch-time-share", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  diagnoseRmta: (payload: {
    project_id?: string;
    window_type: "24h" | "7d" | "30d";
    views: number;
    baseline_views: number;
    hold_rate_3s: number;
    completion_rate: number;
    sends_per_reach: number;
    dwell_time_seconds: number;
    watch_time_share: number;
    consecutive_bottom_quartile_iterations: number;
    persist_rule: boolean;
  }) =>
    requestJson<RMTADiagnosisResponse>("/analytics/diagnose-rmta", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listN8nWorkflows: () => requestJson<N8nWorkflowTemplate[]>("/n8n/workflows"),

  getN8nLiveStatus: () => requestJson<N8nLiveStatusResponse>("/n8n/live-status"),

  saveN8nConnection: (payload: { base_url: string; api_key?: string }) =>
    requestJson<N8nLiveStatusResponse>("/n8n/connection", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listKigalChatInteractions: () =>
    requestJson<KigalChatInteraction[]>("/kigalchat/interactions"),

  getKigalChatStatus: () => requestJson<KigalChatStatus>("/kigalchat/status"),

  generateAdCampaign: (payload: AdCampaignGenerateRequest) =>
    requestJson<AdCampaignResponse>("/ads/generate-campaign", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Metricool-style Publishing Scheduler, Best Times & Autolists ---

  getPublishingCalendar: (params?: { start?: string; end?: string; channel?: string }) => {
    const qs = new URLSearchParams();
    if (params?.start) qs.set("start", params.start);
    if (params?.end) qs.set("end", params.end);
    if (params?.channel) qs.set("channel", params.channel);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<PublishingCalendarResponse>(`/publishing/calendar${suffix}`);
  },

  createComposerPost: (payload: ComposerPostCreateRequest) =>
    requestJson<{
      created_count: number;
      posts: SocialPost[];
      publications?: Array<Record<string, unknown>>;
    }>("/publishing/posts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  rescheduleSocialPost: (
    postId: string,
    payload: {
      scheduled_at?: string | null;
      timezone?: string;
      auto_publish?: boolean;
      publish_status?: string;
      hitl_token?: string | null;
    }
  ) =>
    requestJson<SocialPost>(`/publishing/schedule/${postId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteSocialPost: (postId: string) =>
    requestJson<{ deleted: boolean; post_id: string }>(`/publishing/posts/${postId}`, {
      method: "DELETE",
    }),

  uploadPublishingMedia: (payload: {
    filename: string;
    content_type: string;
    data_base64: string;
  }) =>
    requestJson<{
      id: string;
      filename: string;
      content_type: string;
      size_bytes: number;
      url: string;
    }>("/publishing/media/upload", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listInspiration: () =>
    requestJson<{ items: InspirationReferenceItem[]; active_count: number }>("/inspiration"),

  createInspiration: (payload: {
    title: string;
    media_type: string;
    source_url?: string;
    thumbnail_url?: string;
    preview_image_base64?: string;
    what_i_like?: string;
    apply_to_future?: boolean;
  }) =>
    requestJson<InspirationReferenceItem>("/inspiration", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateInspiration: (
    id: string,
    payload: { title?: string; what_i_like?: string; apply_to_future?: boolean }
  ) =>
    requestJson<InspirationReferenceItem>(`/inspiration/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteInspiration: (id: string) =>
    requestJson<{ deleted: boolean; id: string }>(`/inspiration/${id}`, {
      method: "DELETE",
    }),

  createProjectFromInspiration: (id: string) =>
    requestJson<ContentProject>(`/inspiration/${id}/to-project`, {
      method: "POST",
    }),

  getBestTimes: (channel: string, timezone = "Europe/Madrid") =>
    requestJson<BestTimeHeatmapResponse>(
      `/publishing/best-times?channel=${encodeURIComponent(channel)}&timezone=${encodeURIComponent(timezone)}`
    ),

  // --- LinkedIn Ads Library API & Idea Conversion ---

  getLinkedInAdLibraryStatus: () =>
    requestJson<LinkedInAdLibraryStatusResponse>("/ads/linkedin-library/status"),

  searchLinkedInAdLibrary: (payload: LinkedInAdLibrarySearchRequest) =>
    requestJson<LinkedInAdLibrarySearchResponse>("/ads/linkedin-library/search", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  importLinkedInAdToIdea: (payload: {
    advertiser_name: string;
    headline?: string | null;
    body_text: string;
    format: string;
    landing_page_url?: string | null;
  }) =>
    requestJson<{
      imported: boolean;
      project_id: string;
      asset_code: string;
      working_title: string;
    }>("/ads/linkedin-library/to-idea", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- 7-Step Blog-First Omnichannel Campaign Kit ---

  getCampaignKit: (projectId: string) =>
    requestJson<CampaignKit>(`/projects/${projectId}/campaign-kit`),

  updateCampaignKit: (projectId: string, payload: Partial<CampaignKit>) =>
    requestJson<CampaignKit>(`/projects/${projectId}/campaign-kit`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  generateCampaignStep: (
    projectId: string,
    payload: {
      step: CampaignStepId;
      instructions?: string;
      reel_count?: number;
      story_count?: number;
      slide_count?: number;
      twitter_mode?: "single" | "thread";
      thread_count?: number;
      target_site?: "kigaldev" | "kikegallego";
    }
  ) =>
    requestJson<{
      kit: CampaignKit;
      step: CampaignStepId;
      engine: string;
      used_ai_llm: boolean;
    }>(`/projects/${projectId}/campaign-kit/generate`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  publishCampaignBlog: (
    projectId: string,
    payload?: {
      mode_override?: string;
      commit_message?: string;
      target_site?: "kigaldev" | "kikegallego";
    }
  ) =>
    requestJson<{
      published: boolean;
      provider: string;
      article_url: string;
      file_path?: string | null;
      message: string;
    }>(`/projects/${projectId}/campaign-kit/publish-blog`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  researchCampaignTopic: (
    projectId: string,
    payload: { query?: string; url?: string; append_to_notes?: boolean }
  ) =>
    requestJson<{
      provider: string;
      sources: Array<{ title: string; url: string; snippet: string }>;
      summary_markdown: string;
      context_notes: string;
    }>(`/projects/${projectId}/campaign-kit/research`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updatePublishedLink: (payload: {
    project_id: string;
    channel: string;
    post_id?: string | null;
    canonical_url: string;
  }) =>
    requestJson<{
      ok: boolean;
      project_id: string;
      channel: string;
      step_id: string | null;
      canonical_url: string;
    }>("/analytics/published-link", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  studyCampaignIdea: (
    projectId: string,
    payload?: {
      working_title?: string;
      context_notes?: string;
      target_site?: BlogTargetSite;
      run_web_research?: boolean;
      research_url?: string;
    }
  ) =>
    requestJson<{
      kit: CampaignKit;
      idea_study: IdeaStudyPayload;
      working_title: string;
      context_notes: string;
      engine: string;
      used_ai_llm: boolean;
      research_provider?: string | null;
      research_sources?: Array<{ title: string; url: string; snippet: string }>;
    }>(`/projects/${projectId}/campaign-kit/study`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  sendCampaignEmail: (
    projectId: string,
    payload: { send_now: boolean; test_email?: string | null }
  ) =>
    requestJson<{
      status: string;
      provider: string;
      campaign_id?: string | null;
      message: string;
    }>(`/projects/${projectId}/campaign-kit/send-email`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  publishCampaignGmb: (projectId: string, payload?: { cta_type?: string }) =>
    requestJson<{
      published: boolean;
      provider: string;
      message: string;
    }>(`/projects/${projectId}/campaign-kit/publish-gmb`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  syncCampaignSocial: (
    projectId: string,
    payload: { step: "linkedin" | "reels" | "carousel"; reel_index?: number }
  ) =>
    requestJson<{ synced_count: number; posts: SocialPost[] }>(
      `/projects/${projectId}/campaign-kit/sync-social`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  uploadRawVideo: async (projectId: string, reelId: string, file: File) => {
    const base = getApiBaseUrl();
    const form = new FormData();
    form.append("project_id", projectId);
    form.append("reel_id", reelId);
    form.append("file", file);
    const res = await fetch(`${base}/api/v1/media/upload-raw`, {
      method: "POST",
      body: form,
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        msg = err.detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<{
      raw_media_url: string;
      filename: string;
      size_bytes: number;
    }>;
  },

  uploadMasterVideo: async (
    projectId: string,
    reelId: string,
    file: File,
    sourceTool = "claude_code"
  ) => {
    const base = getApiBaseUrl();
    const form = new FormData();
    form.append("project_id", projectId);
    form.append("reel_id", reelId);
    form.append("source_tool", sourceTool);
    form.append("file", file);
    const res = await fetch(`${base}/api/v1/media/upload-master`, {
      method: "POST",
      body: form,
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        msg = err.detail || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<{
      master_media_url: string;
      stream_url: string;
      filename: string;
      size_bytes: number;
      source_tool: string;
    }>;
  },
};
