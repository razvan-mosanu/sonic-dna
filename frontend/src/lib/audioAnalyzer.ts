import communitiesData from "@shared/communities.json";
import type {
  AnalyzeResponse,
  DemoPreset,
  GraphLink,
  GraphNode,
  HookWindow,
  SonicDNA,
} from "@/types/sonic";

interface CommunityEntry {
  id: string;
  label: string;
  description: string;
  target_dna: SonicDNA;
  color: string;
}

const COMMUNITIES = communitiesData as CommunityEntry[];

const DNA_KEYS = ["energy", "melancholy", "nostalgia", "aggression", "euphoria"] as const;

interface TagHub {
  id: string;
  label: string;
  communities: string[];
}

const TAG_HUBS: TagHub[] = [
  {
    id: "tag-nocturnal",
    label: "#nocturnal",
    communities: ["late-night", "underground-club", "dark-romance", "heartbreak-pov", "lofi-study"],
  },
  {
    id: "tag-bass-drop",
    label: "#bass-drop",
    communities: ["gym-adrenaline", "street-cypher", "festival-euphoria", "gaming-montage", "underground-club", "alt-rock-rebel"],
  },
  {
    id: "tag-cinematic",
    label: "#cinematic-pov",
    communities: ["main-character", "late-night", "dark-romance", "indie-art-house", "sunset-rooftop", "alt-rock-rebel"],
  },
  {
    id: "tag-euphoria",
    label: "#crowd-euphoria",
    communities: ["festival-euphoria", "roadtrip-crew", "sunset-rooftop", "main-character", "afro-summer-groove"],
  },
  {
    id: "tag-storytelling",
    label: "#emotional-lyrics",
    communities: ["heartbreak-pov", "couple-edits", "nostalgic-2000s", "indie-art-house", "acoustic-unplugged"],
  },
  {
    id: "tag-lifestyle",
    label: "#aesthetic-vlog",
    communities: ["coffee-focus", "sunset-rooftop", "nostalgic-2000s", "roadtrip-crew", "couple-edits", "lofi-study", "afro-summer-groove"],
  },
];

const JURY_PROFILES = [
  {
    id: "jury-1",
    label: "Juriu #1 · A&R Label",
    dna: { energy: 0.78, melancholy: 0.32, nostalgia: 0.58, aggression: 0.35, euphoria: 0.80 },
    focus: "Potențial radio/streaming & retenție imediată pe refren",
  },
  {
    id: "jury-2",
    label: "Juriu #2 · TikTok Lead",
    dna: { energy: 0.84, melancholy: 0.28, nostalgia: 0.52, aggression: 0.56, euphoria: 0.76 },
    focus: "Beat switch clar la secunda 3, format viral POV / transition",
  },
  {
    id: "jury-3",
    label: "Juriu #3 · Festival Promoter",
    dna: { energy: 0.94, melancholy: 0.14, nostalgia: 0.38, aggression: 0.62, euphoria: 0.92 },
    focus: "Energie de mainstage, crowd-jump și drop exploziv",
  },
];

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "demo-noapte-alba",
    title: "Noapte Albă",
    subtitle: "Synth-Pop Nocturn · 124 BPM",
    genre: "Synth-Pop / Melodic",
    bpm: 124,
    accent: "#38bdf8",
    audio_url: "/demo-track.wav",
    sonic_dna: {
      energy: 0.76,
      melancholy: 0.44,
      nostalgia: 0.72,
      aggression: 0.24,
      euphoria: 0.68,
    },
    mood_summary: "Atmosferic, cinematic, ideal pentru cadre nocturne și storytelling vizual",
  },
  {
    id: "demo-808-bucharest",
    title: "808 BUCHAREST",
    subtitle: "Trap / Street Drill · 142 BPM",
    genre: "Trap / Hip-Hop",
    bpm: 142,
    accent: "#fb7185",
    audio_url: "/demo-track.wav",
    sonic_dna: {
      energy: 0.95,
      melancholy: 0.12,
      nostalgia: 0.18,
      aggression: 0.91,
      euphoria: 0.62,
    },
    mood_summary: "Sub-bass agresiv, percuție tăioasă, impact maxim pe car-bass & gym edits",
  },
  {
    id: "demo-ecoul-tau",
    title: "Ecoul Tău (Acoustic)",
    subtitle: "Indie Ballad · 86 BPM",
    genre: "Indie Pop / Ballad",
    bpm: 86,
    accent: "#60a5fa",
    audio_url: "/demo-track.wav",
    sonic_dna: {
      energy: 0.36,
      melancholy: 0.91,
      nostalgia: 0.88,
      aggression: 0.09,
      euphoria: 0.26,
    },
    mood_summary: "Intim, vulnerabil, perfect pentru POV-uri melancolice și 35mm photo dumps",
  },
  {
    id: "demo-halo-0300",
    title: "HALO 03:00",
    subtitle: "Melodic Techno / Rave · 132 BPM",
    genre: "Electronic / Techno",
    bpm: 132,
    accent: "#c084fc",
    audio_url: "/demo-track.wav",
    sonic_dna: {
      energy: 0.92,
      melancholy: 0.26,
      nostalgia: 0.34,
      aggression: 0.66,
      euphoria: 0.94,
    },
    mood_summary: "Build-up hipnotic + drop de festival, strobo & lasere pentru club/rave",
  },
];

/**
 * Exact parity with backend/audio/matcher.py compute_similarity_score:
 * 38% centered cosine similarity + 62% Gaussian RBF proximity.
 */
function computeSimilarityScore(a: SonicDNA, b: SonicDNA): number {
  let cDot = 0;
  let cMagA = 0;
  let cMagB = 0;
  let sqDiff = 0;
  for (const k of DNA_KEYS) {
    const va = a[k] ?? 0;
    const vb = b[k] ?? 0;
    const ca = va - 0.5;
    const cb = vb - 0.5;
    cDot += ca * cb;
    cMagA += ca * ca;
    cMagB += cb * cb;
    sqDiff += (va - vb) * (va - vb);
  }
  const cosCentered =
    cMagA < 1e-12 || cMagB < 1e-12
      ? 0
      : cDot / (Math.sqrt(cMagA) * Math.sqrt(cMagB));
  const cosNorm = clamp((cosCentered + 1.0) * 0.5, 0, 1);
  const rbfSim = Math.exp(-sqDiff / 0.40);
  const blended = 0.38 * cosNorm + 0.62 * rbfSim;
  return Number(clamp(blended, 0.08, 0.98).toFixed(3));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function inferGenreFromDna(dna: SonicDNA, bpm: number): { genre: string; summary: string } {
  if (dna.aggression >= 0.72 && dna.energy >= 0.78) {
    return {
      genre: bpm >= 134 ? "Trap / Drill" : "Hip-Hop / Bass",
      summary: "Percuție agresivă și energie brută — domină nișele Street, Gym și Gaming",
    };
  }
  if (dna.melancholy >= 0.68 && dna.energy <= 0.52) {
    return {
      genre: "Indie Ballad / Alt-Pop",
      summary: "Textură intimă și nostalgică — ideală pentru Heartbreak POV & Art Dumps",
    };
  }
  if (dna.euphoria >= 0.78 && dna.energy >= 0.80) {
    return {
      genre: bpm >= 126 ? "Melodic Techno / EDM" : "Pop / Festival Anthem",
      summary: "Dynamic build-up și euforie mare — optim pentru Festival, Club & Roadtrip",
    };
  }
  if (dna.nostalgia >= 0.62 && dna.energy >= 0.5) {
    return {
      genre: "Synth-Pop / Nocturnal",
      summary: "Groove atmosferic și cinematic — magnet pentru Late-Night Drive & Main Character",
    };
  }
  return {
    genre: "Modern Pop / Crossover",
    summary: "Profil echilibrat cu potențial cross-nișă pe TikTok & Reels",
  };
}

interface ExtractedAudioProfile {
  durationSec: number;
  bpm: number;
  dna: SonicDNA;
  energyCurve: number[];
  windows: {
    peakDrop: number;
    highestEnergy: number;
    atmospheric: number;
    introGroove: number;
    outroClimax: number;
  };
}

export async function analyzeAudioFileInBrowser(file: File): Promise<ExtractedAudioProfile> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const durationSec = Math.max(18, Math.round(audioBuffer.duration));
    const channelData = audioBuffer.getChannelData(0);
    const sr = audioBuffer.sampleRate;

    // 1-second RMS energy and zero-crossing brightness
    const totalSecs = Math.max(1, Math.floor(audioBuffer.duration));
    const rmsPerSec: number[] = [];
    const zcrPerSec: number[] = [];

    for (let s = 0; s < totalSecs; s++) {
      const start = s * sr;
      const end = Math.min(channelData.length, (s + 1) * sr);
      let sumSq = 0;
      let crossings = 0;
      const step = 4; // downsample 4x for ultra-fast decoding
      let count = 0;
      let prev = channelData[start] ?? 0;
      for (let i = start; i < end; i += step) {
        const sample = channelData[i];
        sumSq += sample * sample;
        if ((sample >= 0 && prev < 0) || (sample < 0 && prev >= 0)) {
          crossings++;
        }
        prev = sample;
        count++;
      }
      rmsPerSec.push(Math.sqrt(sumSq / Math.max(1, count)));
      zcrPerSec.push(crossings / Math.max(1, count));
    }

    const maxRms = Math.max(...rmsPerSec, 0.001);
    const normEnergy = rmsPerSec.map((v) => clamp(v / maxRms, 0.05, 1));
    const avgEnergy = normEnergy.reduce((a, b) => a + b, 0) / normEnergy.length;

    // Use median ZCR (resistant to WhatsApp AAC compression high-frequency spikes)
    const sortedZcr = [...zcrPerSec].sort((a, b) => a - b);
    const medianZcr = sortedZcr[Math.floor(sortedZcr.length * 0.5)] ?? 0.08;

    // Dynamic contrast (difference between chorus & verse)
    const sorted = [...normEnergy].sort((a, b) => a - b);
    const p20 = sorted[Math.floor(sorted.length * 0.2)] ?? 0.2;
    const p85 = sorted[Math.floor(sorted.length * 0.85)] ?? 0.85;
    const dynamicRange = clamp(p85 - p20, 0.05, 0.9);

    // Estimate rough BPM from energy onset peaks
    let onsetCount = 0;
    for (let i = 1; i < normEnergy.length; i++) {
      if (normEnergy[i] - normEnergy[i - 1] > 0.14) onsetCount++;
    }
    const onsetDensity = onsetCount / Math.max(1, totalSecs);
    const estimatedBpm = Math.round(clamp(84 + avgEnergy * 42 + onsetDensity * 35, 78, 152));

    // Map real acoustic traits into 5 Sonic DNA dimensions (calibrated against WhatsApp compression)
    const energy = Number(clamp(avgEnergy * 1.05, 0.18, 0.96).toFixed(2));
    const aggression = Number(
      clamp(avgEnergy * 0.42 + Math.max(0, medianZcr - 0.09) * 1.15 + onsetDensity * 0.35 - 0.05, 0.08, 0.94).toFixed(2)
    );
    const melancholy = Number(
      clamp(0.76 - energy * 0.68 + (0.14 - Math.min(0.14, medianZcr)) * 0.9, 0.08, 0.92).toFixed(2)
    );
    const nostalgia = Number(
      clamp(0.30 + dynamicRange * 0.48 + (1 - aggression) * 0.24, 0.14, 0.92).toFixed(2)
    );
    const euphoria = Number(
      clamp(energy * 0.58 + dynamicRange * 0.42 + (1 - melancholy) * 0.22, 0.15, 0.96).toFixed(2)
    );

    // Find 5 distinct 15-second hook windows across the actual song
    const maxStart = Math.max(0, totalSecs - 15);
    let highestEnergy = Math.min(maxStart, Math.floor(totalSecs * 0.45));
    let bestHighScore = -1;

    let peakDrop = Math.min(maxStart, Math.floor(totalSecs * 0.25));
    let bestDropScore = -1;

    let atmospheric = Math.min(maxStart, Math.floor(totalSecs * 0.55));
    let bestAtmoScore = 999;

    for (let s = 2; s <= maxStart; s++) {
      let winSum = 0;
      for (let k = 0; k < 15; k++) winSum += normEnergy[s + k] ?? 0;
      const winAvg = winSum / 15;

      if (winAvg > bestHighScore) {
        bestHighScore = winAvg;
        highestEnergy = s;
      }

      // Drop = sharpest jump within first 4 seconds of the 15s hook
      const pre = normEnergy[Math.max(0, s - 2)] ?? 0;
      const post = Math.max(
        normEnergy[s + 2] ?? 0,
        normEnergy[s + 3] ?? 0,
        normEnergy[s + 4] ?? 0
      );
      const jump = post - pre + winAvg * 0.35;
      if (jump > bestDropScore) {
        bestDropScore = jump;
        peakDrop = s;
      }

      // Atmospheric break = lower energy after the intro
      if (s > Math.floor(totalSecs * 0.12) && winAvg < bestAtmoScore) {
        bestAtmoScore = winAvg;
        atmospheric = s;
      }
    }

    const introGroove = Math.min(maxStart, Math.max(4, Math.floor(totalSecs * 0.08)));
    const outroClimax = Math.min(maxStart, Math.max(highestEnergy, Math.floor(totalSecs * 0.68)));

    // Downsample energyCurve to 48 bars for mini visualizer
    const curve: number[] = [];
    const bucket = normEnergy.length / 48;
    for (let i = 0; i < 48; i++) {
      const idx = Math.min(normEnergy.length - 1, Math.floor(i * bucket));
      curve.push(Number(normEnergy[idx].toFixed(2)));
    }

    return {
      durationSec,
      bpm: estimatedBpm,
      dna: { energy, melancholy, nostalgia, aggression, euphoria },
      energyCurve: curve,
      windows: { peakDrop, highestEnergy, atmospheric, introGroove, outroClimax },
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export interface VideoVisualProfile {
  brightness: number; // 0 (dark) .. 1 (bright daylight)
  warmth: number; // 0 (cool blue) .. 1 (warm golden)
  motion: number; // 0 (calm) .. 1 (fast cuts/action)
  visualMood: string;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(
      0,
      Math.min(Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.1) : timeSec, timeSec)
    );
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    const timeout = setTimeout(() => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    }, 900);
    video.addEventListener("seeked", () => {
      clearTimeout(timeout);
      onSeeked();
    }, { once: true });
    try {
      video.currentTime = clamped;
    } catch {
      clearTimeout(timeout);
      resolve();
    }
  });
}

export async function analyzeVideoVisuals(
  videoUrl: string
): Promise<VideoVisualProfile> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = videoUrl;

  await new Promise<void>((resolve) => {
    const done = () => resolve();
    video.addEventListener("loadeddata", done, { once: true });
    video.addEventListener("error", done, { once: true });
    setTimeout(done, 1500);
  });

  const dur = Number.isFinite(video.duration) && video.duration > 1 ? video.duration : 30;
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 27;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { brightness: 0.5, warmth: 0.5, motion: 0.5, visualMood: "Vizual Echilibrat" };
  }

  const samples = 5;
  let totalBright = 0;
  let totalWarm = 0;
  let totalDiff = 0;
  let prevPixels: Uint8ClampedArray | null = null;

  for (let i = 0; i < samples; i++) {
    const t = ((i + 0.5) / samples) * dur;
    await seekVideo(video, t);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    let brightSum = 0;
    let warmSum = 0;
    let diffSum = 0;
    const pixelCount = data.length / 4;

    for (let p = 0; p < data.length; p += 4) {
      const r = data[p] / 255;
      const g = data[p + 1] / 255;
      const b = data[p + 2] / 255;
      brightSum += 0.299 * r + 0.587 * g + 0.114 * b;
      warmSum += clamp(0.5 + (r - b) * 0.8, 0, 1);
      if (prevPixels) {
        diffSum +=
          (Math.abs(data[p] - prevPixels[p]) +
            Math.abs(data[p + 1] - prevPixels[p + 1]) +
            Math.abs(data[p + 2] - prevPixels[p + 2])) /
          (3 * 255);
      }
    }

    totalBright += brightSum / pixelCount;
    totalWarm += warmSum / pixelCount;
    if (prevPixels) totalDiff += diffSum / pixelCount;
    prevPixels = new Uint8ClampedArray(data);
  }

  const brightness = Number((totalBright / samples).toFixed(2));
  const warmth = Number((totalWarm / samples).toFixed(2));
  const motion = Number(clamp((totalDiff / Math.max(1, samples - 1)) * 3.2, 0.1, 0.98).toFixed(2));

  let visualMood = "Cinematic / Echilibrat";
  if (brightness >= 0.54 && warmth >= 0.48) {
    visualMood = "Luminos & Cald (Daylight / Feel-Good)";
  } else if (brightness >= 0.54) {
    visualMood = "Luminos & Aerisit (Clean Daylight)";
  } else if (brightness <= 0.30 && motion >= 0.45) {
    visualMood = "Nocturn & Intens (Dark Club / Neon)";
  } else if (brightness <= 0.34) {
    visualMood = "Nocturn & Atmosferic (Low-Key)";
  } else if (warmth >= 0.58) {
    visualMood = "Golden Hour / Warm Tones";
  }

  return { brightness, warmth, motion, visualMood };
}

export function blendAudioWithVisualDna(
  audioDna: SonicDNA,
  visual: VideoVisualProfile
): SonicDNA {
  const isBright = visual.brightness >= 0.52;
  const isDark = visual.brightness <= 0.34;
  return {
    energy: Number(clamp(audioDna.energy * 0.7 + visual.motion * 0.3, 0.15, 0.98).toFixed(2)),
    melancholy: Number(
      clamp(
        audioDna.melancholy * (isBright ? 0.65 : 1.05) + (isDark ? 0.1 : 0),
        0.08,
        0.95
      ).toFixed(2)
    ),
    nostalgia: Number(
      clamp(audioDna.nostalgia * 0.75 + visual.warmth * 0.25, 0.14, 0.95).toFixed(2)
    ),
    aggression: Number(
      clamp(
        isBright ? audioDna.aggression * 0.45 : audioDna.aggression * 0.8 + visual.motion * 0.2,
        0.06,
        0.96
      ).toFixed(2)
    ),
    euphoria: Number(
      clamp(
        audioDna.euphoria * 0.65 + (isBright ? 0.28 : 0.08) + visual.warmth * 0.12,
        0.15,
        0.97
      ).toFixed(2)
    ),
  };
}

export async function captureVideoKeyframes(
  videoUrl: string,
  startSec: number,
  endSec: number
): Promise<string[]> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = videoUrl;

  await new Promise<void>((resolve) => {
    const done = () => resolve();
    video.addEventListener("loadeddata", done, { once: true });
    video.addEventListener("error", done, { once: true });
    setTimeout(done, 1500);
  });

  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];

  const span = Math.max(3, endSec - startSec);
  const timestamps = [
    startSec + Math.min(0.8, span * 0.1),
    startSec + span * 0.48,
    Math.max(startSec + 1, endSec - Math.min(1.2, span * 0.15)),
  ];

  const urls: string[] = [];
  for (const ts of timestamps) {
    await seekVideo(video, ts);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      urls.push(canvas.toDataURL("image/jpeg", 0.82));
    } catch {
      // Ignore tainted canvas errors
    }
  }
  return urls;
}

export async function analyzeVideoVisualFallback(
  videoUrl: string
): Promise<ExtractedAudioProfile> {
  const durationSec = await new Promise<number>((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = videoUrl;
    v.onloadedmetadata = () => {
      const d = Number.isFinite(v.duration) && v.duration > 1 ? Math.round(v.duration) : 60;
      resolve(Math.max(16, d));
    };
    v.onerror = () => resolve(60);
  });

  const maxStart = Math.max(0, durationSec - 15);
  return {
    durationSec,
    bpm: 122,
    dna: { energy: 0.78, melancholy: 0.34, nostalgia: 0.58, aggression: 0.42, euphoria: 0.74 },
    energyCurve: Array.from({ length: 48 }, (_, i) =>
      Number((0.35 + 0.55 * Math.abs(Math.sin(i * 0.25))).toFixed(2))
    ),
    windows: {
      introGroove: Math.min(maxStart, Math.round(durationSec * 0.08)),
      peakDrop: Math.min(maxStart, Math.round(durationSec * 0.28)),
      highestEnergy: Math.min(maxStart, Math.round(durationSec * 0.42)),
      atmospheric: Math.min(maxStart, Math.round(durationSec * 0.58)),
      outroClimax: Math.min(maxStart, Math.round(durationSec * 0.70)),
    },
  };
}

export function buildObsidianGraphResponse(params: {
  id: string;
  title: string;
  bpm: number;
  durationSec: number;
  audioUrl: string;
  videoUrl?: string;
  mediaType?: "audio" | "video";
  visualMood?: string;
  dna: SonicDNA;
  genre?: string;
  moodSummary?: string;
  energyCurve?: number[];
  windows?: {
    peakDrop: number;
    highestEnergy: number;
    atmospheric: number;
    introGroove: number;
    outroClimax: number;
  };
}): AnalyzeResponse {
  const { id, title, bpm, durationSec, audioUrl, videoUrl, mediaType, visualMood, dna } = params;
  const inferred = inferGenreFromDna(dna, bpm);
  const genre = params.genre ?? inferred.genre;
  const moodSummary = params.moodSummary ?? inferred.summary;

  const maxStart = Math.max(0, durationSec - 15);
  const w = params.windows ?? {
    introGroove: Math.min(maxStart, Math.round(durationSec * 0.08)),
    peakDrop: Math.min(maxStart, Math.round(durationSec * 0.25)),
    highestEnergy: Math.min(maxStart, Math.round(durationSec * 0.39)),
    atmospheric: Math.min(maxStart, Math.round(durationSec * 0.50)),
    outroClimax: Math.min(maxStart, Math.round(durationSec * 0.61)),
  };

  // Compute exact backend-parity similarity score for every community
  const scoredCommunities = COMMUNITIES.map((c) => {
    const score = computeSimilarityScore(dna, c.target_dna);
    return { ...c, score };
  }).sort((a, b) => b.score - a.score);

  const nodes: GraphNode[] = [
    { id: "track", label: title, type: "track", score: 1.0, x: 0, y: 0, z: 0 },
  ];
  const links: GraphLink[] = [];
  const hooksByCommunity: Record<string, HookWindow> = {};

  // Place communities in concentric rings (higher match closer to track!)
  scoredCommunities.forEach((c, idx) => {
    const angle = (idx / scoredCommunities.length) * Math.PI * 2 + 0.35;
    const radius = 16 + (1 - c.score) * 34;
    const x = Number((Math.cos(angle) * radius).toFixed(1));
    const y = Number((Math.sin(angle) * radius).toFixed(1));
    const z = Number((((idx % 5) - 2) * 8).toFixed(1));

    nodes.push({
      id: c.id,
      label: c.label,
      type: "community",
      score: c.score,
      x,
      y,
      z,
    });

    // Link track to communities (strongest links visually emphasized)
    links.push({
      source: "track",
      target: c.id,
      weight: c.score,
      kind: "primary",
    });

    // Assign tailored 15-second hook slice based on community's acoustic preference
    const startSec = pickHookStart(c.id, w, maxStart);
    hooksByCommunity[c.id] = {
      start_sec: startSec,
      end_sec: Math.min(durationSec, startSec + 15),
      reason: buildHookReason(c.id, bpm, genre),
      section_label: pickSectionLabel(c.id),
    };
  });

  // Obsidian-style inter-community affinity web (connect emotionally similar communities!)
  for (let i = 0; i < scoredCommunities.length; i++) {
    const a = scoredCommunities[i];
    const neighbors = scoredCommunities
      .filter((b) => b.id !== a.id)
      .map((b) => ({ id: b.id, sim: computeSimilarityScore(a.target_dna, b.target_dna) }))
      .sort((u, v) => v.sim - u.sim)
      .slice(0, 2);

    for (const nb of neighbors) {
      if (nb.sim >= 0.72) {
        const exists = links.some(
          (l) =>
            (l.source === a.id && l.target === nb.id) ||
            (l.source === nb.id && l.target === a.id)
        );
        if (!exists) {
          links.push({
            source: a.id,
            target: nb.id,
            weight: Number(nb.sim.toFixed(2)),
            kind: "affinity",
          });
        }
      }
    }
  }

  // Obsidian-style Tag Hubs (#nocturnal, #bass-drop, #cinematic-pov, etc.)
  TAG_HUBS.forEach((hub, idx) => {
    const angle = (idx / TAG_HUBS.length) * Math.PI * 2 + 0.15;
    const radius = 38;
    nodes.push({
      id: hub.id,
      label: hub.label,
      type: "tag",
      score: 0.65,
      x: Number((Math.cos(angle) * radius).toFixed(1)),
      y: Number((Math.sin(angle) * radius).toFixed(1)),
      z: Number(((idx % 2 === 0 ? 1 : -1) * 14).toFixed(1)),
    });
    for (const cid of hub.communities) {
      links.push({
        source: hub.id,
        target: cid,
        weight: 0.55,
        kind: "tag",
      });
    }
  });

  // Jury Profiles connected to track AND their top matching community
  JURY_PROFILES.forEach((jury, idx) => {
    const score = computeSimilarityScore(dna, jury.dna);
    const angle = (idx / JURY_PROFILES.length) * Math.PI * 2 - 0.7;
    const radius = 22;

    nodes.push({
      id: jury.id,
      label: jury.label,
      type: "jury",
      score,
      x: Number((Math.cos(angle) * radius).toFixed(1)),
      y: Number((Math.sin(angle) * radius).toFixed(1)),
      z: 10 - idx * 8,
    });

    links.push({
      source: "track",
      target: jury.id,
      weight: score,
      kind: "primary",
    });

    const topCommunityForJury = scoredCommunities
      .map((c) => ({ id: c.id, sim: computeSimilarityScore(jury.dna, c.target_dna) }))
      .sort((a, b) => b.sim - a.sim)[0];

    if (topCommunityForJury) {
      links.push({
        source: jury.id,
        target: topCommunityForJury.id,
        weight: 0.75,
        kind: "affinity",
      });
    }

    const startSec =
      idx === 0 ? w.highestEnergy : idx === 1 ? w.peakDrop : w.outroClimax;
    hooksByCommunity[jury.id] = {
      start_sec: startSec,
      end_sec: Math.min(durationSec, startSec + 15),
      reason: jury.focus,
      section_label: idx === 0 ? "Refren / Streaming Hook" : idx === 1 ? "Sec 3 Beat-Switch" : "Mainstage Drop",
    };
  });

  return {
    track: {
      id,
      title,
      bpm,
      duration_sec: durationSec,
      audio_url: audioUrl,
      video_url: videoUrl,
      media_type: mediaType ?? (videoUrl ? "video" : "audio"),
      visual_mood: visualMood,
      genre,
      mood_summary: visualMood ? `${visualMood} · ${moodSummary}` : moodSummary,
      energy_curve: params.energyCurve,
    },
    sonic_dna: dna,
    graph_nodes: nodes,
    graph_links: links,
    hooks_by_community: hooksByCommunity,
  };
}

/**
 * Enrich a real FastAPI /api/analyze response with Obsidian #Tag Hubs,
 * inter-community affinity links, and inferred genre/mood summary
 * while preserving 100% of backend scores, coordinates, and 15s hooks.
 */
export function enrichBackendAnalyzeResponse(data: AnalyzeResponse): AnalyzeResponse {
  const inferred = inferGenreFromDna(data.sonic_dna, data.track.bpm);
  const nodes: GraphNode[] = [...data.graph_nodes];
  const links: GraphLink[] = data.graph_links.map((l) => ({
    ...l,
    kind: l.kind ?? "primary",
  }));

  const existingIds = new Set(nodes.map((n) => n.id));
  const communityMap = new Map(COMMUNITIES.map((c) => [c.id, c]));

  // Add inter-community emotional affinity links
  const presentCommunities = nodes
    .filter((n) => n.type === "community")
    .map((n) => communityMap.get(n.id))
    .filter((c): c is CommunityEntry => Boolean(c));

  for (let i = 0; i < presentCommunities.length; i++) {
    const a = presentCommunities[i];
    const neighbors = presentCommunities
      .filter((b) => b.id !== a.id)
      .map((b) => ({ id: b.id, sim: computeSimilarityScore(a.target_dna, b.target_dna) }))
      .sort((u, v) => v.sim - u.sim)
      .slice(0, 2);

    for (const nb of neighbors) {
      if (nb.sim >= 0.72) {
        const exists = links.some(
          (l) =>
            (l.source === a.id && l.target === nb.id) ||
            (l.source === nb.id && l.target === a.id)
        );
        if (!exists) {
          links.push({
            source: a.id,
            target: nb.id,
            weight: Number(nb.sim.toFixed(2)),
            kind: "affinity",
          });
        }
      }
    }
  }

  // Add Obsidian #Tag Hubs linked to present communities
  TAG_HUBS.forEach((hub, idx) => {
    if (existingIds.has(hub.id)) return;
    const matchedTargets = hub.communities.filter((cid) => existingIds.has(cid));
    if (matchedTargets.length === 0) return;

    const angle = (idx / TAG_HUBS.length) * Math.PI * 2 + 0.15;
    const radius = 38;
    nodes.push({
      id: hub.id,
      label: hub.label,
      type: "tag",
      score: 0.65,
      x: Number((Math.cos(angle) * radius).toFixed(1)),
      y: Number((Math.sin(angle) * radius).toFixed(1)),
      z: Number(((idx % 2 === 0 ? 1 : -1) * 14).toFixed(1)),
    });
    for (const cid of matchedTargets) {
      links.push({
        source: hub.id,
        target: cid,
        weight: 0.55,
        kind: "tag",
      });
    }
  });

  return {
    ...data,
    track: {
      ...data.track,
      genre: data.track.genre ?? inferred.genre,
      mood_summary: data.track.mood_summary ?? inferred.summary,
    },
    graph_nodes: nodes,
    graph_links: links,
  };
}

/**
 * Dynamically inject a custom live Jury member into the current analysis
 * (computes real cosine similarity against the track's Sonic DNA & connects neighbors).
 */
export function addCustomJuryToAnalysis(
  analysis: AnalyzeResponse,
  jury: { name: string; role: string; dna: SonicDNA; focusNote?: string }
): { updated: AnalyzeResponse; newNodeId: string } {
  const newNodeId = `jury-live-${Date.now()}`;
  const score = computeSimilarityScore(analysis.sonic_dna, jury.dna);

  // Find top 2 matching communities for this judge's taste
  const presentCommunityIds = new Set(
    analysis.graph_nodes.filter((n) => n.type === "community").map((n) => n.id)
  );
  const bestCommunities = COMMUNITIES.filter((c) => presentCommunityIds.has(c.id))
    .map((c) => ({ id: c.id, label: c.label, sim: computeSimilarityScore(jury.dna, c.target_dna) }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 2);

  const angle = Math.random() * Math.PI * 2;
  const radius = 16 + (1 - score) * 24;
  const displayLabel = jury.role.trim()
    ? `${jury.name.trim()} · ${jury.role.trim()}`
    : jury.name.trim();

  const newNode: GraphNode = {
    id: newNodeId,
    label: displayLabel,
    type: "jury",
    score,
    x: Number((Math.cos(angle) * radius).toFixed(1)),
    y: Number((Math.sin(angle) * radius).toFixed(1)),
    z: Number(((Math.random() - 0.5) * 18).toFixed(1)),
  };

  const newLinks: GraphLink[] = [
    { source: "track", target: newNodeId, weight: score, kind: "primary" },
    ...bestCommunities.map((c) => ({
      source: newNodeId,
      target: c.id,
      weight: Number(c.sim.toFixed(2)),
      kind: "affinity" as const,
    })),
  ];

  // Reuse the best matching community's 15s hook window for this judge
  const topCommId = bestCommunities[0]?.id;
  const inheritedHook = topCommId ? analysis.hooks_by_community[topCommId] : undefined;
  const maxStart = Math.max(0, analysis.track.duration_sec - 15);
  const startSec = inheritedHook?.start_sec ?? Math.min(maxStart, Math.floor(analysis.track.duration_sec * 0.35));
  const endSec = Math.min(analysis.track.duration_sec, startSec + 15);

  const newHook: HookWindow = {
    start_sec: startSec,
    end_sec: endSec,
    reason:
      jury.focusNote?.trim() ||
      `Profil live (${displayLabel}) — rezonanță maximă cu zona ${bestCommunities[0]?.label ?? "principală"}`,
    section_label: "Custom Jury Hook",
  };

  return {
    newNodeId,
    updated: {
      ...analysis,
      graph_nodes: [...analysis.graph_nodes, newNode],
      graph_links: [...analysis.graph_links, ...newLinks],
      hooks_by_community: {
        ...analysis.hooks_by_community,
        [newNodeId]: newHook,
      },
    },
  };
}

function pickHookStart(
  communityId: string,
  w: { peakDrop: number; highestEnergy: number; atmospheric: number; introGroove: number; outroClimax: number },
  maxStart: number
): number {
  switch (communityId) {
    case "late-night":
    case "dark-romance":
      return clamp(w.peakDrop, 0, maxStart);
    case "gym-adrenaline":
    case "street-cypher":
    case "gaming-montage":
      return clamp(w.highestEnergy, 0, maxStart);
    case "festival-euphoria":
    case "underground-club":
      return clamp(w.outroClimax, 0, maxStart);
    case "heartbreak-pov":
    case "indie-art-house":
    case "couple-edits":
      return clamp(w.atmospheric, 0, maxStart);
    case "sunset-rooftop":
    case "nostalgic-2000s":
    case "coffee-focus":
      return clamp(w.introGroove, 0, maxStart);
    case "main-character":
    case "roadtrip-crew":
    default:
      return clamp(w.highestEnergy, 0, maxStart);
  }
}

function pickSectionLabel(communityId: string): string {
  switch (communityId) {
    case "late-night":
    case "dark-romance":
      return "Drop Atmosferic";
    case "gym-adrenaline":
    case "street-cypher":
    case "gaming-montage":
      return "Peak 808 / Energy Climax";
    case "festival-euphoria":
    case "underground-club":
      return "Build-Up + Main Drop";
    case "heartbreak-pov":
    case "indie-art-house":
    case "couple-edits":
      return "Vocal Break Introspectiv";
    default:
      return "Hook Melodic Principal";
  }
}

function buildHookReason(communityId: string, bpm: number, genre: string): string {
  const map: Record<string, string> = {
    "late-night": `Tranziție fluidă pe ${bpm} BPM + textură atmosferică ideală pentru cadre de noapte din mașină`,
    "main-character": `Intrare dramatică de refren (${genre}) cu potențial maxim de walk-up / confidence edit`,
    "gym-adrenaline": `Vârf de energie acustică și atac ritmic la ${bpm} BPM, sincronizat pentru PR sets`,
    "heartbreak-pov": `Secțiune aerisită cu dinamică joasă și încărcătură emoțională ridicată pentru text confessional`,
    "festival-euphoria": `Build-up clar urmat de explozie pe drop, perfect pentru POV din mulțime`,
    "sunset-rooftop": `Groove cald și luminos care fixează vibe-ul de apus încă din primele 2 secunde`,
    "underground-club": `Segment hipnotic axat pe kick & sub-bass, ideal pentru lumini strobo 03:00`,
    "nostalgic-2000s": `Progresie cu nostalgie puternică, potrivită pentru montaj tip camcorder / memory dump`,
    "street-cypher": `Impact greu pe frecvențele joase, optimizat pentru car-bass & cadre urbane low-angle`,
    "coffee-focus": `Ritm curat și constant fără agresivitate, excelent pentru GRWM & rutine de dimineață`,
    "roadtrip-crew": `Hook melodic memorabil de fredonat în grup cu geamurile lăsate`,
    "dark-romance": `Tensiune sonoră seducătoare cu contrast mare înainte de intrarea basului`,
    "couple-edits": `Moment vocal intim și cald, ideal pentru tranziții lente de cuplu`,
    "gaming-montage": `Atac rapid pe percuție (${bpm} BPM) perfect pentru velocity edits & clutch sync`,
    "indie-art-house": `Textură organică minimalistă care lasă spațiu cadrelor 35mm și titlurilor poetice`,
    "acoustic-unplugged": `Dinamică vocală intimă și respirație acustică naturală, ideală pentru sesiuni live`,
    "lofi-study": `Ritm calm fără spike-uri agresive, optim pentru focus nocturn și coding POV`,
    "alt-rock-rebel": `Energie brută și tensiune emoțională pe refren (${bpm} BPM), gata de shout-along`,
    "afro-summer-groove": `Groove solar și percuție dansabilă, perfect pentru tranziții de vară & beach club`,
  };
  return map[communityId] ?? `Fragment optimizat de 15s (${bpm} BPM · ${genre})`;
}
