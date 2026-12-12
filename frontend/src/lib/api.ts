import type {
  AnalyzeResponse,
  ConceptsResponse,
  GenerateConceptsRequest,
} from "@/types/sonic";
import {
  DEMO_PRESETS,
  analyzeAudioFileInBrowser,
  buildObsidianGraphResponse,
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
    // If the user uploaded a real audio file, actually analyze it in-browser via Web Audio API!
    if (params.file) {
      const cleanName = params.file.name.replace(/\.[^/.]+$/, "");
      const title = params.title?.trim() || cleanName;
      const objectUrl = URL.createObjectURL(params.file);
      try {
        const extracted = await analyzeAudioFileInBrowser(params.file);
        return buildObsidianGraphResponse({
          id: `upload-${Date.now()}`,
          title,
          bpm: extracted.bpm,
          durationSec: extracted.durationSec,
          audioUrl: objectUrl,
          dna: extracted.dna,
          energyCurve: extracted.energyCurve,
          windows: extracted.windows,
        });
      } catch {
        // Fallback if browser cannot decode exotic codec
        const fallbackPreset = DEMO_PRESETS[0];
        return buildObsidianGraphResponse({
          id: `upload-${Date.now()}`,
          title,
          bpm: fallbackPreset.bpm,
          durationSec: 195,
          audioUrl: objectUrl,
          dna: fallbackPreset.sonic_dna,
        });
      }
    }

    // Preset Instant Demo mode (4 genuinely diverse genres)
    await new Promise((r) => setTimeout(r, 550));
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
  return data;
}

export async function generateConcepts(
  req: GenerateConceptsRequest,
  useMock: boolean
): Promise<ConceptsResponse> {
  if (useMock) {
    await new Promise((r) => setTimeout(r, 240));
    return generateRichLocalConcepts(req);
  }

  const res = await fetch(`${API_BASE_URL}/api/generate-concepts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Concept generation failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as ConceptsResponse;
  data.concepts = data.concepts.map((concept) => ({
    ...concept,
    storyboard_frames: concept.storyboard_frames.map((frame) => ({
      ...frame,
      image_url: resolveMediaUrl(frame.image_url),
    })),
  }));
  return data;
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
