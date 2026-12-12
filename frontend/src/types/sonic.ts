export type NodeType = "track" | "community" | "jury";

export interface TrackInfo {
  id: string;
  title: string;
  bpm: number;
  duration_sec: number;
  audio_url: string;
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
}

export interface GraphLink {
  source: string;
  target: string;
  weight: number;
}

export interface HookWindow {
  start_sec: number;
  end_sec: number;
  reason: string;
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
}

export interface ConceptsResponse {
  community_id: string;
  concepts: ViralConcept[];
}

export interface GenerateConceptsRequest {
  track_title: string;
  sonic_dna: SonicDNA;
  community_id: string;
  community_label: string;
  hook: HookWindow;
}
