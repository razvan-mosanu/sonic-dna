"use client";

import React, { useEffect, useState } from "react";
import {
  Clapperboard,
  Copy,
  Check,
  Sparkles,
  Loader2,
  Hash,
  MessageSquareText,
  Camera,
  Sun,
  Gauge,
  Music,
  Maximize2,
  X,
} from "lucide-react";
import type { HookWindow, StoryboardFrame, ViralConcept } from "@/types/sonic";
import { cn, formatSeconds } from "@/lib/utils";

interface ConceptsPanelProps {
  communityLabel: string;
  communityScore?: number;
  hook?: HookWindow;
  concepts: ViralConcept[];
  isLoading: boolean;
}

export function ConceptsPanel({
  communityLabel,
  communityScore,
  hook,
  concepts,
  isLoading,
}: ConceptsPanelProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lightboxFrame, setLightboxFrame] = useState<StoryboardFrame | null>(null);

  useEffect(() => {
    setActiveIndex(0);
  }, [communityLabel, concepts]);

  const activeConcept = concepts[activeIndex] ?? concepts[0];

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be restricted
    }
  };

  return (
    <>
      <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#0d111b]/95 p-4 backdrop-blur-md">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
              <Clapperboard className="h-3.5 w-3.5" />
              <span>Director &amp; Viral Studio</span>
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-white">
              {communityLabel}
            </h2>
            {hook && (
              <p className="mt-0.5 text-xs text-slate-400">
                Hook{" "}
                <span className="font-mono font-semibold text-cyan-300">
                  {formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)}
                </span>
                {hook.section_label && (
                  <span className="ml-1.5 text-slate-300">· {hook.section_label}</span>
                )}
                {typeof communityScore === "number" && (
                  <span className="ml-1.5 font-semibold text-emerald-400">
                    · {Math.round(communityScore * 100)}%
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {/* Concept Tabs */}
        {concepts.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black/40 p-1">
            {concepts.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  "flex flex-col items-center rounded-lg px-2 py-1.5 text-center transition",
                  idx === activeIndex
                    ? "bg-gradient-to-r from-violet-500/35 to-cyan-500/30 text-white ring-1 ring-violet-400/50"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <span className="text-[11px] font-bold">Concept #{idx + 1}</span>
                {c.retention_score && (
                  <span className="text-[10px] text-emerald-300">
                    {c.retention_score}% ret.
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
            <p className="text-sm font-medium text-slate-300">
              Construim regia &amp; storyboard-ul pentru {communityLabel}...
            </p>
          </div>
        ) : activeConcept ? (
          <div className="mt-3 flex-1 space-y-3.5 overflow-y-auto pr-1">
            {/* Title + Director Meta Badges */}
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeConcept.format_type && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
                    <Sparkles className="h-3 w-3" />
                    {activeConcept.format_type}
                  </span>
                )}
                {activeConcept.retention_score && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <Gauge className="h-3 w-3" />
                    Est. Retention {activeConcept.retention_score}%
                  </span>
                )}
                {activeConcept.difficulty && (
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                    {activeConcept.difficulty}
                  </span>
                )}
              </div>

              <h3 className="mt-2 text-base font-bold leading-snug text-white">
                {activeConcept.title}
              </h3>

              {/* Audio Sync Cue + Color Grade Swatches */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-cyan-200">
                  <Music className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>{activeConcept.audio_cue || activeConcept.trend_angle}</span>
                </div>
                {activeConcept.color_palette && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">
                      LUT
                    </span>
                    {activeConcept.color_palette.map((hex) => (
                      <span
                        key={hex}
                        title={`Color grade ${hex}`}
                        className="h-3.5 w-3.5 rounded-full ring-1 ring-white/25"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 15s Pacing Timeline Bar */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
              <div className="mb-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Pacing 15s</span>
                <span className="text-cyan-300">Beat-Sync Cut Structure</span>
              </div>
              <div className="grid grid-cols-12 gap-1 text-center text-[10px] font-semibold">
                <div className="col-span-3 rounded-md bg-cyan-500/25 py-1 text-cyan-200 ring-1 ring-cyan-400/30">
                  0–3s Hook
                </div>
                <div className="col-span-6 rounded-md bg-violet-500/25 py-1 text-violet-200 ring-1 ring-violet-400/30">
                  3–11s Drop / Climax
                </div>
                <div className="col-span-3 rounded-md bg-emerald-500/25 py-1 text-emerald-200 ring-1 ring-emerald-400/30">
                  11–15s CTA
                </div>
              </div>
            </div>

            {/* Hook Overlay */}
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  Text pe ecran (primele 3s)
                </span>
                <button
                  type="button"
                  onClick={() => copyText("hook", activeConcept.hook_overlay)}
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-200 hover:text-white"
                >
                  {copiedKey === "hook" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copiat
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1 text-sm font-semibold text-white">
                „{activeConcept.hook_overlay}”
              </p>
            </div>

            {/* Shooting Script */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <MessageSquareText className="h-3.5 w-3.5 text-slate-300" />
                  <span>Scenariu Regizoral (15s)</span>
                </span>
                <button
                  type="button"
                  onClick={() => copyText("script", activeConcept.script)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
                >
                  {copiedKey === "script" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copiat
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                {activeConcept.script}
              </p>
            </div>

            {/* Caption + Hashtags */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Hash className="h-3.5 w-3.5" /> Caption &amp; Hashtags
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "caption",
                      `${activeConcept.caption}\n\n${activeConcept.hashtags.join(" ")}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
                >
                  {copiedKey === "caption" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copiat
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-200">
                {activeConcept.caption}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeConcept.hashtags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-cyan-500/20 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Cinematic 16:9 Director Storyboard */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Storyboard Regizoral (3 Cadre · Click pt. Zoom)
                </p>
              </div>
              <div className="space-y-3">
                {activeConcept.storyboard_frames.map((frame) => (
                  <div
                    key={frame.frame}
                    onClick={() => setLightboxFrame(frame)}
                    className="group cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-black/50 transition hover:border-violet-400/50"
                  >
                    <div className="relative aspect-video w-full overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={frame.image_url}
                        alt={`Frame ${frame.frame}: ${frame.description}`}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35" />

                      {/* Top pills */}
                      <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
                        <span className="rounded-full border border-white/20 bg-black/65 px-2.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300 backdrop-blur-md">
                          SHOT 0{frame.frame}
                          {frame.timestamp_cue ? ` · ${frame.timestamp_cue}` : ""}
                        </span>
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/80 opacity-0 backdrop-blur-md transition group-hover:opacity-100">
                          <Maximize2 className="h-3 w-3" />
                        </span>
                      </div>

                      {/* Bottom shot specs overlay */}
                      <div className="absolute inset-x-2.5 bottom-2.5 space-y-1">
                        <div className="flex flex-wrap gap-1.5">
                          {frame.camera_move && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-violet-200 backdrop-blur-md">
                              <Camera className="h-2.5 w-2.5 text-violet-400" />
                              {frame.camera_move}
                            </span>
                          )}
                          {frame.lighting && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 backdrop-blur-md">
                              <Sun className="h-2.5 w-2.5 text-amber-400" />
                              {frame.lighting}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium leading-snug text-slate-100 drop-shadow">
                          {frame.description}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
            Selectează o micro-comunitate din graf pentru a genera concepte.
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox for Pitch / Projector */}
      {lightboxFrame && (
        <div
          onClick={() => setLightboxFrame(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#0d111b] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxFrame(null)}
              className="absolute right-3 top-3 z-10 rounded-full border border-white/20 bg-black/70 p-1.5 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxFrame.image_url}
              alt={lightboxFrame.description}
              className="aspect-video w-full object-cover"
            />
            <div className="space-y-1.5 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold text-cyan-300">
                  SHOT 0{lightboxFrame.frame} {lightboxFrame.timestamp_cue ? `· ${lightboxFrame.timestamp_cue}` : ""}
                </span>
                {lightboxFrame.camera_move && (
                  <span className="rounded-md bg-violet-500/20 px-2 py-0.5 text-violet-200">
                    🎥 {lightboxFrame.camera_move}
                  </span>
                )}
                {lightboxFrame.lighting && (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-200">
                    💡 {lightboxFrame.lighting}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-200">{lightboxFrame.description}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
