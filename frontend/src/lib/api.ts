import type {
  AnalyzeResponse,
  ConceptsResponse,
  DemoItem,
  GenerateConceptsRequest,
} from "@/types/sonic";
import {
  DEMO_PRESETS,
  analyzeAudioFileInBrowser,
  analyzeVideoVisualFallback,
  analyzeVideoVisuals,
  buildObsidianGraphResponse,
  captureVideoKeyframes,
  enrichBackendAnalyzeResponse,
} from "@/lib/audioAnalyzer";
import { generateRichLocalConcepts } from "@/lib/conceptLibrary";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const DEFAULT_USE_MOCK =
  process.env.NEXT_PUBLIC_USE_MOCK !== "false";

function resolveMediaUrl(url: string): string {
  if (!url) return url;
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("blob:")
  ) {
    return url;
  }
  if (url.startsWith("/static/")) {
    return `${API_BASE_URL}${url}`;
  }
  return url;
}

export async function analyzeTrack(params: {
  file?: File | null;
  title?: string;
  lyrics?: string;
  demoId?: string;
  useMock: boolean;
}): Promise<AnalyzeResponse> {
  if (params.useMock) {
    if (params.file) {
      const cleanName = params.file.name.replace(/\.[^/.]+$/, "");
      const title = params.title?.trim() || cleanName;
      const objectUrl = URL.createObjectURL(params.file);
      const isVideo =
        params.file.type.startsWith("video/") ||
        /\.(mp4|webm|mov|m4v)$/i.test(params.file.name);

      const visualProfile = isVideo
        ? await analyzeVideoVisuals(objectUrl).catch(() => undefined)
        : undefined;

      try {
        const extracted = await analyzeAudioFileInBrowser(params.file);
        return buildObsidianGraphResponse({
          id: `upload-${Date.now()}`,
          title,
          bpm: extracted.bpm,
          durationSec: extracted.durationSec,
          audioUrl: objectUrl,
          videoUrl: isVideo ? objectUrl : undefined,
          mediaType: isVideo ? "video" : "audio",
          visualMood: visualProfile?.visualMood,
          dna: extracted.dna,
          energyCurve: extracted.energyCurve,
          windows: extracted.windows,
        });
      } catch {
        if (isVideo) {
          const fallbackVideo = await analyzeVideoVisualFallback(objectUrl);
          return buildObsidianGraphResponse({
            id: `upload-${Date.now()}`,
            title,
            bpm: fallbackVideo.bpm,
            durationSec: fallbackVideo.durationSec,
            audioUrl: "/demo-track.wav",
            videoUrl: objectUrl,
            mediaType: "video",
            visualMood: visualProfile?.visualMood,
            dna: fallbackVideo.dna,
            energyCurve: fallbackVideo.energyCurve,
            windows: fallbackVideo.windows,
          });
        }
        const fallbackPreset = DEMO_PRESETS[0];
        return buildObsidianGraphResponse({
          id: `upload-${Date.now()}`,
          title,
          bpm: fallbackPreset.bpm,
          durationSec: 195,
          audioUrl: objectUrl,
          mediaType: "audio",
          dna: fallbackPreset.sonic_dna,
        });
      }
    }

    await new Promise((r) => setTimeout(r, 450));
    const preset =
      DEMO_PRESETS.find((p) => p.id === params.demoId) ?? DEMO_PRESETS[0];

    return buildObsidianGraphResponse({
      id: preset.id,
      title: params.title?.trim() || preset.title,
      bpm: preset.bpm,
      durationSec: 195,
      audioUrl: preset.audio_url,
      dna: preset.sonic_dna,
      genre: preset.genre,
      moodSummary: preset.mood_summary,
    });
  }

  const formData = new FormData();
  if (params.file) {
    formData.append("file", params.file);
  }
  if (params.title) {
    formData.append("title", params.title);
  }
  if (params.lyrics) {
    formData.append("lyrics", params.lyrics);
  }
  if (params.demoId) {
    formData.append("demo_id", params.demoId);
  }

  const res = await fetch(`${API_BASE_URL}/api/analyze`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Analyze failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as AnalyzeResponse;
  data.track.audio_url = resolveMediaUrl(data.track.audio_url);
  if (data.track.video_url) {
    data.track.video_url = resolveMediaUrl(data.track.video_url);
  }
  // Keep all real backend scores/hooks intact while adding Obsidian #tags & affinity edges
  return enrichBackendAnalyzeResponse(data);
}

export async function generateConcepts(
  req: GenerateConceptsRequest,
  useMock: boolean
): Promise<ConceptsResponse> {
  const videoKeyframes =
    req.is_video && req.video_url
      ? await captureVideoKeyframes(
          req.video_url,
          req.hook.start_sec,
          req.hook.end_sec
        ).catch(() => [])
      : undefined;

  if (useMock) {
    await new Promise((r) => setTimeout(r, 180));
    return {
      ...generateRichLocalConcepts(req, videoKeyframes),
      source: "mock",
    };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/generate-concepts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        track_title: req.track_title,
        track_genre: req.track_genre,
        track_bpm: req.track_bpm,
        is_video: req.is_video,
        video_url: req.video_url,
        visual_mood: req.visual_mood,
        sonic_dna: req.sonic_dna,
        community_id: req.community_id,
        community_label: req.community_label,
        hook: {
          start_sec: req.hook.start_sec,
          end_sec: req.hook.end_sec,
          reason: req.hook.reason,
          section_label: req.hook.section_label,
        },
      }),
    });

    if (!res.ok) {
      // Graceful fallback if /api/generate-concepts isn't mounted on backend yet
      const fallback = generateRichLocalConcepts(req, videoKeyframes);
      return { ...fallback, source: "local-fallback" };
    }

    const data = (await res.json()) as ConceptsResponse;
    const localTemplates = generateRichLocalConcepts(req).concepts;

    data.concepts = data.concepts.map((concept, idx) => {
      const tpl = localTemplates[idx % localTemplates.length];
      return {
        ...concept,
        format_type: concept.format_type ?? tpl?.format_type,
        retention_score: concept.retention_score ?? tpl?.retention_score,
        difficulty: concept.difficulty ?? tpl?.difficulty,
        color_palette: concept.color_palette ?? tpl?.color_palette,
        audio_cue: concept.audio_cue ?? tpl?.audio_cue,
        storyboard_frames: (concept.storyboard_frames?.length
          ? concept.storyboard_frames
          : tpl?.storyboard_frames ?? []
        ).map((frame, fIdx) => ({
          ...frame,
          timestamp_cue: frame.timestamp_cue ?? tpl?.storyboard_frames[fIdx]?.timestamp_cue,
          camera_move: frame.camera_move ?? tpl?.storyboard_frames[fIdx]?.camera_move,
          lighting: frame.lighting ?? tpl?.storyboard_frames[fIdx]?.lighting,
          image_url: resolveMediaUrl(frame.image_url),
        })),
      };
    });

    return { ...data, source: "live" };
  } catch {
    const fallback = generateRichLocalConcepts(req);
    return { ...fallback, source: "local-fallback" };
  }
}

export async function fetchBackendDemos(): Promise<DemoItem[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/demos`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { demos?: DemoItem[] };
    return Array.isArray(data.demos) ? data.demos : [];
  } catch {
    return [];
  }
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, {
      signal: AbortSignal.timeout(2500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface TikTokStatus {
  configured: boolean;
  connected: boolean;
  username?: string | null;
  avatar_url?: string | null;
  redirect_uri?: string;
}

export interface TikTokExportPayload {
  track_title: string;
  start_sec: number;
  end_sec: number;
  audio_url?: string;
  video_url?: string;
  hook_overlay: string;
  caption: string;
  hashtags: string[];
  storyboard_urls: string[];
}

export interface TikTokPublishResult {
  status: "uploaded_to_drafts" | "auth_required" | "export_ready";
  export_url: string;
  filename: string;
  publish_id?: string;
  username?: string;
  tiktok_upload_url?: string;
  message: string;
}

export async function getTikTokStatus(): Promise<TikTokStatus> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/tiktok/status`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { configured: false, connected: false };
    return (await res.json()) as TikTokStatus;
  } catch {
    return { configured: false, connected: false };
  }
}

export async function getTikTokAuthUrl(): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/api/tiktok/auth-url`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Nu s-a putut iniția conectarea TikTok.");
  }
  const data = (await res.json()) as { auth_url: string };
  return data.auth_url;
}

export async function disconnectTikTok(): Promise<void> {
  await fetch(`${API_BASE_URL}/api/tiktok/disconnect`, { method: "POST" });
}

export async function exportVerticalClip(
  payload: TikTokExportPayload
): Promise<{ export_url: string; filename: string; size_bytes: number; duration_sec: number }> {
  const res = await fetch(`${API_BASE_URL}/api/tiktok/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Export 9:16 eșuat (${res.status})`);
  }
  const data = await res.json();
  data.export_url = resolveMediaUrl(data.export_url);
  return data;
}

export async function publishClipToTikTok(
  payload: TikTokExportPayload
): Promise<TikTokPublishResult> {
  const res = await fetch(`${API_BASE_URL}/api/tiktok/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Publish TikTok eșuat (${res.status})`);
  }
  const data = (await res.json()) as TikTokPublishResult;
  data.export_url = resolveMediaUrl(data.export_url);
  return data;
}
