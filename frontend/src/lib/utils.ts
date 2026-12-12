import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { NodeType } from "@/types/sonic";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/* Curated editorial vinyl-sleeve color palette (warm, artistic, zero neon AI purple/cyan) */
const COMMUNITY_COLORS: Record<string, string> = {
  "late-night": "#7ea8be",
  "main-character": "#d88c9a",
  "gym-adrenaline": "#ff5a36",
  "heartbreak-pov": "#8b9eb7",
  "festival-euphoria": "#e5a93c",
  "sunset-rooftop": "#e07a5f",
  "underground-club": "#d64550",
  "nostalgic-2000s": "#c299fc",
  "street-cypher": "#e84828",
  "coffee-focus": "#81b29a",
  "roadtrip-crew": "#52b788",
  "dark-romance": "#b56576",
  "couple-edits": "#e5989b",
  "gaming-montage": "#64b5f6",
  "indie-art-house": "#b8b0a4",
  "acoustic-unplugged": "#d4a373",
  "study-lofi": "#84a59d",
  "afterhours-minimal": "#9a8c98",
  "summer-beach-club": "#f2cc8f",
};

export function getNodeColor(id: string, type: NodeType): string {
  if (type === "track") return "#ff4d2e";
  if (type === "jury") return "#e5a93c";
  if (type === "tag") return "#756e64";
  return COMMUNITY_COLORS[id] ?? "#d4a373";
}
