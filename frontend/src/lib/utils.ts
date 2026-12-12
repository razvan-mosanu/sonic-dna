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

const COMMUNITY_COLORS: Record<string, string> = {
  "late-night": "#38bdf8",
  "main-character": "#c084fc",
  "gym-adrenaline": "#fb7185",
  "heartbreak-pov": "#60a5fa",
  "festival-euphoria": "#facc15",
  "sunset-rooftop": "#fb923c",
  "underground-club": "#f43f5e",
  "nostalgic-2000s": "#a78bfa",
  "street-cypher": "#ef4444",
  "coffee-focus": "#34d399",
  "roadtrip-crew": "#2dd4bf",
  "dark-romance": "#e879f9",
  "couple-edits": "#f472b6",
  "gaming-montage": "#22d3ee",
  "indie-art-house": "#94a3b8",
  "acoustic-unplugged": "#f59e0b",
  "lofi-study": "#818cf8",
  "alt-rock-rebel": "#f97316",
  "afro-summer-groove": "#10b981",
};

export function getNodeColor(id: string, type: NodeType): string {
  if (type === "track") return "#a855f7";
  if (type === "jury") return "#fbbf24";
  if (type === "tag") return "#64748b";
  return COMMUNITY_COLORS[id] ?? "#38bdf8";
}
