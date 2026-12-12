export type NodeType = "track" | "community" | "jury" | "tag";

export interface TrackInfo {
  id: string;
  title: string;
  bpm: number;
  duration_sec: number;
  audio_url: string;
  video_url?: string;
  media_type?: "audio" | "video";
  visual_mood?: string;
  genre?: string;
  mood_summary?: string;
  energy_curve?: number[];
}

export interface SonicDNA {
  energy: number;
  melancholy: number;
  nostalgia: number;
  aggression: number;
  euphoria: number;
  [key: string]: number;
}

export interface GraphNode {
  id: string;
  label: string;
  type: NodeType;
  score: number;
  x: number;
  y: number;
  z: number;
  group?: string;
}

export interface GraphLink {
  source: string;
  target: string;
  weight: number;
  kind?: "primary" | "affinity" | "tag";
}

export interface HookWindow {
  start_sec: number;
  end_sec: number;
  reason: string;
  section_label?: string;
}

export interface AnalyzeResponse {
  track: TrackInfo;
  sonic_dna: SonicDNA;
  graph_nodes: GraphNode[];
  graph_links: GraphLink[];
  hooks_by_community: Record<string, HookWindow>;
}

export interface StoryboardFrame {
  frame: number;
  description: string;
  image_url: string;
  timestamp_cue?: string;
  camera_move?: string;
  lighting?: string;
}

export interface ViralConcept {
  id: string;
  title: string;
  trend_angle: string;
  hook_overlay: string;
  script: string;
  caption: string;
  hashtags: string[];
  storyboard_frames: StoryboardFrame[];
  format_type?: string;
  retention_score?: number;
  difficulty?: "Easy (Telefon)" | "Medium (Gimbal/Edit)" | "Pro (Echipă)";
  color_palette?: string[];
  audio_cue?: string;
}

export interface ConceptsResponse {
  community_id: string;
  concepts: ViralConcept[];
  source?: "live" | "mock" | "local-fallback";
}

export interface DemoItem {
  id: string;
  title: string;
  bpm?: number;
  duration_sec?: number;
  audio_url?: string;
  top_community?: string;
}

export interface GenerateConceptsRequest {
  track_title: string;
  track_genre?: string;
  track_bpm?: number;
  is_video?: boolean;
  video_url?: string;
  visual_mood?: string;
  sonic_dna: SonicDNA;
  community_id: string;
  community_label: string;
  hook: HookWindow;
}

export interface DemoPreset {
  id: string;
  title: string;
  subtitle: string;
  genre: string;
  bpm: number;
  accent: string;
  audio_url: string;
  sonic_dna: SonicDNA;
  mood_summary: string;
}
