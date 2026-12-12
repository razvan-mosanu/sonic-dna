"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  Smartphone,
  LayoutList,
  Pencil,
  FileDown,
  Wand2,
  X,
} from "lucide-react";
import type { HookWindow, StoryboardFrame, ViralConcept } from "@/types/sonic";
import { cn, formatSeconds } from "@/lib/utils";
import { TikTokPreviewPlayer } from "@/components/TikTokPreviewPlayer";

type ToneRemix = "original" | "hype" | "emotional" | "english";

interface ConceptsPanelProps {
  trackTitle: string;
  trackBpm?: number;
  audioUrl: string;
  videoUrl?: string;
  communityLabel: string;
  communityScore?: number;
  hook?: HookWindow;
  concepts: ViralConcept[];
  conceptsSource?: "live" | "mock" | "local-fallback";
  isLoading: boolean;
  sideBySide?: boolean;
  forcedTab?: "director" | "preview";
}

function applyToneRemix(
  concept: ViralConcept,
  tone: ToneRemix,
  trackTitle: string,
  communityLabel: string,
  hook?: HookWindow
): ViralConcept {
  if (tone === "original") return concept;
  const start = formatSeconds(hook?.start_sec ?? 0);

  if (tone === "hype") {
    return {
      ...concept,
      hook_overlay: `STOP SCROLLING. Secunda ${start} din „${trackTitle}” tocmai a rupt 🔥`,
      caption: `Nu da skip înainte de secunda 3 👀🔊 Salvează sunetul pentru ${communityLabel}!`,
      hashtags: Array.from(new Set(["#viral", "#drop", ...concept.hashtags])).slice(0, 5),
    };
  }

  if (tone === "emotional") {
    return {
      ...concept,
      hook_overlay: `Unele piese nu cer volum mare. Doar liniște și secunda ${start} din „${trackTitle}”.`,
      caption: `Trimite-i asta persoanei la care te-ai gândit în primele 3 secunde. 🌙✨`,
      hashtags: Array.from(new Set(["#pov", "#feels", ...concept.hashtags])).slice(0, 5),
    };
  }

  // English international version
  return {
    ...concept,
    title: `${communityLabel}: POV when ${start} hits`,
    hook_overlay: `Wait for ${start} on "${trackTitle}" — instant ${communityLabel} energy.`,
    script: `0–3s: Atmospheric opening frame before the beat enters (${communityLabel} mood). 3–11s: Hard visual cut right on the ${start} hook with clean lyric overlay and dynamic movement. 11–15s: Wide closing shot + "${trackTitle}" track card & Save Sound CTA.`,
    caption: `Who else has "${trackTitle}" on repeat right now? 🎧✨`,
    hashtags: ["#newmusic", "#viralsound", "#fyp", "#musicdiscovery", "#tiktokmusic"],
  };
}

export function ConceptsPanel({
  trackTitle,
  trackBpm,
  audioUrl,
  videoUrl,
  communityLabel,
  communityScore,
  hook,
  concepts,
  conceptsSource,
  isLoading,
  sideBySide = false,
  forcedTab,
}: ConceptsPanelProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [panelTab, setPanelTab] = useState<"director" | "preview">(
    forcedTab ?? (videoUrl ? "preview" : "director")
  );
  const effectiveTab = forcedTab ?? panelTab;
  const [tone, setTone] = useState<ToneRemix>("original");
  const [isEditing, setIsEditing] = useState(false);
  const [edits, setEdits] = useState<
    Record<string, { hook_overlay?: string; script?: string; caption?: string }>
  >({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lightboxFrame, setLightboxFrame] = useState<StoryboardFrame | null>(null);

  useEffect(() => {
    setActiveIndex(0);
    setTone("original");
    setIsEditing(false);
  }, [communityLabel, concepts]);

  useEffect(() => {
    if (videoUrl) {
      setPanelTab("preview");
    }
  }, [videoUrl]);

  const rawConcept = concepts[activeIndex] ?? concepts[0];

  const activeConcept = useMemo(() => {
    if (!rawConcept) return undefined;
    const remixed = applyToneRemix(
      rawConcept,
      tone,
      trackTitle,
      communityLabel,
      hook
    );
    const custom = edits[`${rawConcept.id}:${tone}`];
    if (!custom) return remixed;
    return {
      ...remixed,
      hook_overlay: custom.hook_overlay ?? remixed.hook_overlay,
      script: custom.script ?? remixed.script,
      caption: custom.caption ?? remixed.caption,
    };
  }, [rawConcept, tone, trackTitle, communityLabel, hook, edits]);

  const updateField = (field: "hook_overlay" | "script" | "caption", value: string) => {
    if (!rawConcept) return;
    const key = `${rawConcept.id}:${tone}`;
    setEdits((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value,
      },
    }));
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be restricted
    }
  };

  const exportFullBrief = () => {
    if (!activeConcept) return;
    const hookRange = hook
      ? `${formatSeconds(hook.start_sec)} – ${formatSeconds(hook.end_sec)}`
      : "0:00 – 0:15";
    const shots = activeConcept.storyboard_frames
      .map(
        (f) =>
          `  - Shot ${f.frame} (${f.timestamp_cue ?? ""}): ${f.description} [Cam: ${f.camera_move ?? "Free"} | Light: ${f.lighting ?? "Ambient"}]`
      )
      .join("\n");

    const brief = [
      `🎵 SONIC DNA — CREATIVE BRIEF`,
      `Piesă: ${trackTitle}${trackBpm ? ` (${trackBpm} BPM)` : ""}`,
      `Micro-comunitate: ${communityLabel}${typeof communityScore === "number" ? ` (${Math.round(communityScore * 100)}% match)` : ""}`,
      `Hook ales: ${hookRange}`,
      ``,
      `🎬 CONCEPT: ${activeConcept.title}`,
      `Format: ${activeConcept.format_type ?? activeConcept.trend_angle}`,
      `Text pe ecran (0–3s): "${activeConcept.hook_overlay}"`,
      ``,
      `📝 SCENARIU:`,
      activeConcept.script,
      ``,
      `📱 CAPTION:`,
      `${activeConcept.caption}`,
      activeConcept.hashtags.join(" "),
      ``,
      `🎥 STORYBOARD:`,
      shots,
    ].join("\n");

    copyText("brief", brief);
  };

  const renderDirectorBody = () => {
    if (!activeConcept) return null;

    return (
      <div className="space-y-4">
        {/* Tone / Remix Quick Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Wand2 className="h-3 w-3 text-violet-400" /> Ton:
            </span>
            {(
              [
                ["original", "Original"],
                ["hype", "🔥 Hype"],
                ["emotional", "🌙 Emoțional"],
                ["english", "🇬🇧 EN"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTone(val)}
                className={cn(
                  "rounded-lg px-2 py-0.5 text-[11px] font-semibold transition",
                  tone === val
                    ? "bg-violet-500/30 text-white ring-1 ring-violet-400/50"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                )}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsEditing((e) => !e)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition",
              isEditing
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            <Pencil className="h-3 w-3" />
            {isEditing ? "Salvează" : "Editează text"}
          </button>
        </div>

        {/* Title & compact metadata */}
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {activeConcept.format_type && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
                <Sparkles className="h-3 w-3" />
                {activeConcept.format_type}
              </span>
            )}
            {activeConcept.retention_score && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <Gauge className="h-3 w-3" />
                {activeConcept.retention_score}% retenție
              </span>
            )}
            {activeConcept.difficulty && (
              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                {activeConcept.difficulty}
              </span>
            )}
          </div>

          <h3 className="mt-2.5 text-base font-bold leading-snug text-white">
            {activeConcept.title}
          </h3>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[11px]">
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

        {/* Hook Overlay (Editable) */}
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Text pe ecran (0–3s)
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
          {isEditing ? (
            <textarea
              rows={2}
              value={activeConcept.hook_overlay}
              onChange={(e) => updateField("hook_overlay", e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-cyan-400/40 bg-black/50 p-2 text-sm font-semibold text-white focus:outline-none"
            />
          ) : (
            <p className="mt-1.5 text-sm font-semibold text-white">
              „{activeConcept.hook_overlay}”
            </p>
          )}
        </div>

        {/* Shooting Script (Editable) */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <MessageSquareText className="h-3.5 w-3.5 text-slate-300" />
              <span>Scenariu Regizoral</span>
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
          {isEditing ? (
            <textarea
              rows={4}
              value={activeConcept.script}
              onChange={(e) => updateField("script", e.target.value)}
              className="mt-2 w-full rounded-lg border border-white/20 bg-black/50 p-2 text-xs leading-relaxed text-slate-100 focus:outline-none"
            />
          ) : (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {activeConcept.script}
            </p>
          )}
        </div>

        {/* Caption + Hashtags (Editable) */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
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
          {isEditing ? (
            <textarea
              rows={2}
              value={activeConcept.caption}
              onChange={(e) => updateField("caption", e.target.value)}
              className="mt-2 w-full rounded-lg border border-white/20 bg-black/50 p-2 text-xs text-slate-100 focus:outline-none"
            />
          ) : (
            <p className="mt-1.5 text-xs text-slate-200">{activeConcept.caption}</p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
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
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Storyboard Vizual (Click pentru Zoom)
          </p>
          <div className={cn("grid gap-3", sideBySide ? "sm:grid-cols-3" : "grid-cols-1")}>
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

                  <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
                    <span className="rounded-full border border-white/20 bg-black/65 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300 backdrop-blur-md">
                      SHOT 0{frame.frame}
                      {frame.timestamp_cue ? ` · ${frame.timestamp_cue}` : ""}
                    </span>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/80 opacity-0 backdrop-blur-md transition group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" />
                    </span>
                  </div>

                  <div className="absolute inset-x-2.5 bottom-2.5 space-y-1">
                    <div className="flex flex-wrap gap-1">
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
                    <p className="line-clamp-2 text-xs font-medium leading-snug text-slate-100 drop-shadow">
                      {frame.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#0d111b]/95 p-3.5 backdrop-blur-md sm:p-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
              <Clapperboard className="h-3.5 w-3.5" />
              <span>Director &amp; Viral Studio</span>
              {conceptsSource === "local-fallback" && (
                <span
                  title="Endpoint-ul /api/generate-concepts nu răspunde încă, folosim engine-ul local"
                  className="rounded-md border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold normal-case text-amber-200"
                >
                  Local fallback
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-white">
              {communityLabel}
            </h2>
            {hook && (
              <p className="mt-0.5 text-xs text-slate-400">
                Hook{" "}
                <span className="font-mono font-semibold text-cyan-300">
                  {formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)}
                </span>
                {typeof communityScore === "number" && (
                  <span className="ml-1.5 font-semibold text-emerald-400">
                    · {Math.round(communityScore * 100)}% compatibilitate
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-Click Export Creative Brief */}
            <button
              type="button"
              disabled={!activeConcept}
              onClick={exportFullBrief}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              {copiedKey === "brief" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Brief copiat!
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5 text-cyan-400" />
                  Copiază Brief
                </>
              )}
            </button>

            {/* Toggle only when not already side-by-side or controlled by mobile bottom bar */}
            {!sideBySide && !forcedTab && (
              <div className="flex shrink-0 rounded-xl border border-white/10 bg-black/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPanelTab("director")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition",
                    panelTab === "director"
                      ? "bg-white/15 text-white"
                      : "text-slate-400 hover:text-white"
                  )}
                >
                  <LayoutList className="h-3 w-3" />
                  Regie
                </button>
                <button
                  type="button"
                  onClick={() => setPanelTab("preview")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition",
                    panelTab === "preview"
                      ? "bg-gradient-to-r from-violet-500/40 to-cyan-500/40 text-white ring-1 ring-cyan-400/40"
                      : "text-slate-400 hover:text-white"
                  )}
                >
                  <Smartphone className="h-3 w-3" />
                  Preview 9:16
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Concept Tabs */}
        {concepts.length > 0 && (
          <div className="mt-3.5 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black/35 p-1">
            {concepts.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setIsEditing(false);
                }}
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
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
            <p className="text-sm font-medium text-slate-300">
              Construim regia &amp; storyboard-ul pentru {communityLabel}...
            </p>
          </div>
        ) : activeConcept && sideBySide ? (
          <div className="mt-4 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">{renderDirectorBody()}</div>
            <div className="flex flex-col items-center lg:col-span-4">
              <div className="sticky top-20 w-full">
                <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  Live Preview 9:16 · Actualizare instantă
                </p>
                <TikTokPreviewPlayer
                  concept={activeConcept}
                  trackTitle={trackTitle}
                  audioUrl={audioUrl}
                  videoUrl={videoUrl}
                  hook={hook}
                  communityLabel={communityLabel}
                />
              </div>
            </div>
          </div>
        ) : activeConcept && effectiveTab === "preview" ? (
          <div className="mt-4 flex-1">
            <TikTokPreviewPlayer
              concept={activeConcept}
              trackTitle={trackTitle}
              audioUrl={audioUrl}
              videoUrl={videoUrl}
              hook={hook}
              communityLabel={communityLabel}
            />
          </div>
        ) : activeConcept ? (
          <div className="mt-4 flex-1">{renderDirectorBody()}</div>
        ) : (
          <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-500">
            Selectează o micro-comunitate din graf pentru a genera concepte.
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox */}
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
                  SHOT 0{lightboxFrame.frame}{" "}
                  {lightboxFrame.timestamp_cue ? `· ${lightboxFrame.timestamp_cue}` : ""}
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
