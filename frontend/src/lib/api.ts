import mockAnalyze from "@shared/mock_analyze.json";
import mockConcepts from "@shared/mock_concepts.json";
import type {
  AnalyzeResponse,
  ConceptsResponse,
  GenerateConceptsRequest,
  ViralConcept,
} from "@/types/sonic";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const DEFAULT_USE_MOCK =
  process.env.NEXT_PUBLIC_USE_MOCK !== "false";

function resolveMediaUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  if (url.startsWith("/static/")) {
    return `${API_BASE_URL}${url}`;
  }
  return url;
}

function buildContextualMockConcepts(req: GenerateConceptsRequest): ConceptsResponse {
  if (req.community_id === "late-night") {
    return mockConcepts as ConceptsResponse;
  }

  const startLabel = `${Math.floor(req.hook.start_sec / 60)}:${(req.hook.start_sec % 60)
    .toString()
    .padStart(2, "0")}`;

  const customized: ViralConcept[] = [
    {
      id: `${req.community_id}-c1`,
      title: `${req.community_label}: POV sincronizat la ${startLabel}`,
      trend_angle: `${req.community_label} visual cut + beat-sync text overlay`,
      hook_overlay: `Când intră secunda ${startLabel} din „${req.track_title}” și tot vibe-ul devine ${req.community_label}.`,
      script: `Sec 0–3: Cadru de setup specific nișei ${req.community_label} (${req.hook.reason}). Sec 3–10: Tăietură dinamică pe drop la ${startLabel} cu versul cheie centrat. Sec 10–15: Reacție autentică + titlul piesei și buton Save Sound.`,
      caption: `Pentru comunitatea ${req.community_label} — cum vi se pare hook-ul de la ${startLabel}? 🔥🎧`,
      hashtags: [
        `#${req.community_id.replace(/[^a-z0-9]/gi, "")}`,
        "#sonicdna",
        "#muzicaromaneasca",
        "#tiktokromania",
      ],
      storyboard_frames: mockConcepts.concepts[0].storyboard_frames,
    },
    {
      id: `${req.community_id}-c2`,
      title: `Before / After Energy Shift (${req.community_label})`,
      trend_angle: "Audio transition + color grade switch on drop",
      hook_overlay: `Așteaptă drop-ul de la ${startLabel} 👀`,
      script: `Sec 0–3: Cadru static / liniștit înainte de hook. Sec 3–11: Activare hook (${req.hook.start_sec}s–${req.hook.end_sec}s) cu mișcare rapidă de cameră și text scurt. Sec 11–15: Call-to-action în comentarii.`,
      caption: `Trimite asta cuiva care trăiește pe vibe de ${req.community_label}. ✨`,
      hashtags: ["#reelsro", "#newmusic", "#viralsound", "#fyp"],
      storyboard_frames: mockConcepts.concepts[1].storyboard_frames,
    },
    {
      id: `${req.community_id}-c3`,
      title: `Behind the Hook: De ce prinde pe ${req.community_label}`,
      trend_angle: "Artist story + studio waveform breakdown",
      hook_overlay: `Fragmentul de 15s făcut special pentru ${req.community_label}.`,
      script: `Sec 0–4: Artistul explică pe scurt emoția din spatele piesei „${req.track_title}”. Sec 4–12: Intră fragmentul ${req.hook.start_sec}s–${req.hook.end_sec}s peste cadre b-roll din studio/live. Sec 12–15: Invitație la pre-save.`,
      caption: `Ce alte piese vreți să analizăm în Sonic DNA? 👇🎵`,
      hashtags: ["#behindthemusic", "#studiovibes", "#sonicdna", "#romanianmusic"],
      storyboard_frames: mockConcepts.concepts[2].storyboard_frames,
    },
  ];

  return {
    community_id: req.community_id,
    concepts: customized,
  };
}

export async function analyzeTrack(params: {
  file?: File | null;
  title?: string;
  lyrics?: string;
  demoId?: string;
  useMock: boolean;
}): Promise<AnalyzeResponse> {
  if (params.useMock) {
    await new Promise((r) => setTimeout(r, 950));
    const cloned = structuredClone(mockAnalyze) as AnalyzeResponse;
    if (params.file) {
      const cleanName = params.file.name.replace(/\.[^/.]+$/, "");
      cloned.track.title = params.title?.trim() || cleanName;
      cloned.track.audio_url = URL.createObjectURL(params.file);
      const trackNode = cloned.graph_nodes.find((n) => n.type === "track");
      if (trackNode) {
        trackNode.label = cloned.track.title;
      }
    } else if (params.title?.trim()) {
      cloned.track.title = params.title.trim();
    }
    return cloned;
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
    await new Promise((r) => setTimeout(r, 350));
    return buildContextualMockConcepts(req);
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
