"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Check,
  Loader2,
  Camera,
  Sun,
  Music,
  Maximize2,
  Smartphone,
  LayoutList,
  Pencil,
  FileDown,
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
      hook_overlay: `STOP SCROLLING. Secunda ${start} din „${trackTitle}” tocmai a rupt.`,
      caption: `Nu da skip înainte de secunda 3 — salvează sunetul pentru ${communityLabel}.`,
      hashtags: Array.from(new Set(["#viral", "#drop", ...concept.hashtags])).slice(0, 5),
    };
  }

  if (tone === "emotional") {
    return {
      ...concept,
      hook_overlay: `Unele piese nu cer volum mare. Doar liniște și secunda ${start} din „${trackTitle}”.`,
      caption: `Trimite-i asta persoanei la care te-ai gândit în primele 3 secunde.`,
      hashtags: Array.from(new Set(["#pov", "#feels", ...concept.hashtags])).slice(0, 5),
    };
  }

  return {
    ...concept,
    title: `${communityLabel}: POV when ${start} hits`,
    hook_overlay: `Wait for ${start} on "${trackTitle}" — instant ${communityLabel} energy.`,
    script: `0–3s: Atmospheric opening frame before the beat enters (${communityLabel} mood). 3–11s: Hard visual cut right on the ${start} hook with clean lyric overlay and dynamic movement. 11–15s: Wide closing shot + "${trackTitle}" track card & Save Sound CTA.`,
    caption: `Who else has "${trackTitle}" on repeat right now?`,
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
    setTone("original");
    setIsEditing(false);
  }, [communityLabel, concepts]);

  useEffect(() => {
    if (videoUrl) {
      setPanelTab("preview");
    }
  }, [videoUrl]);

  // Select the single strongest treatment automatically (no 3-tab clutter)
  const rawConcept = useMemo(() => {
    if (!concepts.length) return undefined;
    return concepts.reduce((best, cur) =>
      (cur.retention_score ?? 0) > (best.retention_score ?? 0) ? cur : best
    );
  }, [concepts]);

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
          `  - Shot 0${f.frame} (${f.timestamp_cue ?? ""}): ${f.description} [Cam: ${f.camera_move ?? "Free"} | Light: ${f.lighting ?? "Ambient"}]`
      )
      .join("\n");

    const brief = [
      `SONIC DNA — DIRECTOR TREATMENT BRIEF`,
      `Piesă: ${trackTitle}${trackBpm ? ` (${trackBpm} BPM)` : ""}`,
      `Micro-comunitate: ${communityLabel}${typeof communityScore === "number" ? ` (${Math.round(communityScore * 100)}% match)` : ""}`,
      `Hook ales: ${hookRange}`,
      ``,
      `CONCEPT: ${activeConcept.title}`,
      `Format: ${activeConcept.format_type ?? activeConcept.trend_angle}`,
      `Text pe ecran (0–3s): "${activeConcept.hook_overlay}"`,
      ``,
      `SCENARIU:`,
      activeConcept.script,
      ``,
      `CAPTION:`,
      `${activeConcept.caption}`,
      activeConcept.hashtags.join(" "),
      ``,
      `STORYBOARD:`,
      shots,
    ].join("\n");

    copyText("brief", brief);
  };

  const renderDirectorBody = () => {
    if (!activeConcept) return null;

    return (
      <div className="space-y-4">
        {/* Tone & Edit Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f4efe6]/[0.08] bg-[#0e0d0b] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#756e64]">
              Ton
            </span>
            {(
              [
                ["original", "Original"],
                ["hype", "Intens"],
                ["emotional", "Intim"],
                ["english", "EN"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTone(val)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition",
                  tone === val
                    ? "bg-[#f4efe6] text-[#0c0b0a]"
                    : "text-[#9b9387] hover:bg-[#1b1916] hover:text-[#f4efe6]"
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
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition",
              isEditing
                ? "bg-[#e5a93c] text-[#0c0b0a]"
                : "border border-[#f4efe6]/10 bg-[#1b1916] text-[#d6cfc3] hover:border-[#f4efe6]/25 hover:text-[#f4efe6]"
            )}
          >
            <Pencil className="h-3 w-3" />
            {isEditing ? "Salvează" : "Editează"}
          </button>
        </div>

        {/* Title & Film Metadata */}
        <div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
            {activeConcept.format_type && (
              <span className="rounded-md border border-[#f4efe6]/12 bg-[#1b1916] px-2 py-0.5 text-[#d6cfc3]">
                {activeConcept.format_type}
              </span>
            )}
            {activeConcept.retention_score && (
              <span className="rounded-md border border-[#ff4d2e]/30 bg-[#ff4d2e]/10 px-2 py-0.5 text-[#ff8973]">
                {activeConcept.retention_score}% retenție
              </span>
            )}
            {activeConcept.difficulty && (
              <span className="rounded-md border border-[#f4efe6]/[0.08] px-2 py-0.5 text-[#9b9387]">
                {activeConcept.difficulty}
              </span>
            )}
          </div>

          <h3 className="mt-2.5 font-serif text-[22px] leading-snug text-[#f4efe6]">
            {activeConcept.title}
          </h3>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f4efe6]/[0.08] bg-[#0e0d0b] px-3 py-2 text-[11px]">
            <div className="flex items-center gap-2 text-[#d6cfc3]">
              <Music className="h-3.5 w-3.5 shrink-0 text-[#ff4d2e]" />
              <span>{activeConcept.audio_cue || activeConcept.trend_angle}</span>
            </div>
            {activeConcept.color_palette && (
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#756e64]">
                  LUT
                </span>
                {activeConcept.color_palette.map((hex) => (
                  <span
                    key={hex}
                    title={`Color grade ${hex}`}
                    className="h-3 w-3 rounded-full ring-1 ring-[#f4efe6]/20"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Opening Hook Overlay (Editorial Pull-Quote) */}
        <div className="rounded-r-xl border border-[#f4efe6]/[0.08] border-l-2 border-l-[#ff4d2e] bg-[#1b1916]/75 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#ff8973]">
              Text pe ecran · 0–3s
            </span>
            <button
              type="button"
              onClick={() => copyText("hook", activeConcept.hook_overlay)}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9b9387] transition hover:text-[#f4efe6]"
            >
              {copiedKey === "hook" ? (
                <>
                  <Check className="h-3 w-3 text-[#4ade80]" /> Copiat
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
              className="mt-2 w-full rounded-lg border border-[#f4efe6]/20 bg-[#0c0b0a] p-2 text-sm text-[#f4efe6] focus:border-[#ff4d2e] focus:outline-none"
            />
          ) : (
            <p className="mt-1.5 font-serif text-lg leading-snug text-[#f4efe6]">
              „{activeConcept.hook_overlay}”
            </p>
          )}
        </div>

        {/* Shooting Script */}
        <div className="rounded-xl border border-[#f4efe6]/[0.08] bg-[#0e0d0b]/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9b9387]">
              Scenariu Regizoral
            </span>
            <button
              type="button"
              onClick={() => copyText("script", activeConcept.script)}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9b9387] transition hover:text-[#f4efe6]"
            >
              {copiedKey === "script" ? (
                <>
                  <Check className="h-3 w-3 text-[#4ade80]" /> Copiat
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
              className="mt-2 w-full rounded-lg border border-[#f4efe6]/20 bg-[#0c0b0a] p-2 text-xs leading-relaxed text-[#f4efe6] focus:border-[#ff4d2e] focus:outline-none"
            />
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#d6cfc3]">
              {activeConcept.script}
            </p>
          )}
        </div>

        {/* Caption & Hashtags */}
        <div className="rounded-xl border border-[#f4efe6]/[0.08] bg-[#0e0d0b]/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9b9387]">
              Caption &amp; Tag-uri
            </span>
            <button
              type="button"
              onClick={() =>
                copyText(
                  "caption",
                  `${activeConcept.caption}\n\n${activeConcept.hashtags.join(" ")}`
                )
              }
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9b9387] transition hover:text-[#f4efe6]"
            >
              {copiedKey === "caption" ? (
                <>
                  <Check className="h-3 w-3 text-[#4ade80]" /> Copiat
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
              className="mt-2 w-full rounded-lg border border-[#f4efe6]/20 bg-[#0c0b0a] p-2 text-xs text-[#f4efe6] focus:border-[#ff4d2e] focus:outline-none"
            />
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#d6cfc3]">
              {activeConcept.caption}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {activeConcept.hashtags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-[#f4efe6]/10 bg-[#1b1916] px-2 py-0.5 font-mono text-[10px] text-[#b8b0a4]"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* 35mm Contact Sheet Storyboard — Unobstructed Artwork + Clean Editorial Caption Below */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9b9387]">
              Contact Sheet · 3 Cadre
            </p>
            <span className="font-mono text-[10px] text-[#756e64]">
              Click pentru zoom
            </span>
          </div>
          <div className={cn("grid gap-3", sideBySide ? "sm:grid-cols-3" : "grid-cols-1")}>
            {activeConcept.storyboard_frames.map((frame) => (
              <div
                key={frame.frame}
                onClick={() => setLightboxFrame(frame)}
                className="group cursor-pointer overflow-hidden rounded-xl border border-[#f4efe6]/10 bg-[#0e0d0b] transition hover:border-[#f4efe6]/30"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#0c0b0a]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={frame.image_url}
                    alt={`Frame ${frame.frame}: ${frame.description}`}
                    className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
                  />

                  <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between">
                    <span className="rounded-md bg-[#0c0b0a]/75 px-2 py-0.5 font-mono text-[10px] tracking-wider text-[#f4efe6] backdrop-blur-sm">
                      0{frame.frame}
                      {frame.timestamp_cue ? ` · ${frame.timestamp_cue}` : ""}
                    </span>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#0c0b0a]/75 text-[#f4efe6] opacity-0 backdrop-blur-sm transition group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" />
                    </span>
                  </div>
                </div>

                {/* Editorial Caption Strip Below Photo */}
                <div className="border-t border-[#f4efe6]/[0.07] p-3">
                  <p className="text-xs leading-relaxed text-[#f4efe6]">
                    {frame.description}
                  </p>
                  {(frame.camera_move || frame.lighting) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#9b9387]">
                      {frame.camera_move && (
                        <span className="inline-flex items-center gap-1">
                          <Camera className="h-2.5 w-2.5 text-[#756e64]" />
                          {frame.camera_move}
                        </span>
                      )}
                      {frame.lighting && (
                        <span className="inline-flex items-center gap-1">
                          <Sun className="h-2.5 w-2.5 text-[#756e64]" />
                          {frame.lighting}
                        </span>
                      )}
                    </div>
                  )}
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
      <div className="studio-card flex h-full flex-col rounded-2xl p-4 sm:p-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f4efe6]/[0.08] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#9b9387]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ff4d2e]" />
              <span>Treatment · Regie</span>
              {conceptsSource === "local-fallback" && (
                <span
                  title="Endpoint-ul /api/generate-concepts nu răspunde încă, folosim engine-ul local"
                  className="rounded border border-[#e5a93c]/35 bg-[#e5a93c]/10 px-1.5 py-0.5 text-[9px] tracking-normal text-[#e5a93c]"
                >
                  Local
                </span>
              )}
            </div>
            <h2 className="mt-1.5 truncate font-serif text-2xl leading-tight text-[#f4efe6]">
              {communityLabel}
            </h2>
            {hook && (
              <p className="mt-1 font-mono text-[11px] text-[#9b9387]">
                Hook{" "}
                <span className="text-[#f4efe6]">
                  {formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)}
                </span>
                {typeof communityScore === "number" && (
                  <span className="ml-2 text-[#ff8973]">
                    · {Math.round(communityScore * 100)}% rezonanță
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-Click Export Brief */}
            <button
              type="button"
              disabled={!activeConcept}
              onClick={exportFullBrief}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f4efe6]/12 bg-[#1b1916] px-2.5 py-1.5 text-[11px] font-medium text-[#d6cfc3] transition hover:border-[#f4efe6]/30 hover:text-[#f4efe6] disabled:opacity-40"
            >
              {copiedKey === "brief" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                  Brief copiat
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5 text-[#9b9387]" />
                  Brief
                </>
              )}
            </button>

            {/* Switch Regie / 9:16 */}
            {!sideBySide && !forcedTab && (
              <div className="flex shrink-0 rounded-lg border border-[#f4efe6]/10 bg-[#0e0d0b] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPanelTab("director")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition",
                    panelTab === "director"
                      ? "bg-[#f4efe6] text-[#0c0b0a]"
                      : "text-[#9b9387] hover:text-[#f4efe6]"
                  )}
                >
                  <LayoutList className="h-3 w-3" />
                  Regie
                </button>
                <button
                  type="button"
                  onClick={() => setPanelTab("preview")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition",
                    panelTab === "preview"
                      ? "bg-[#ff4d2e] text-[#0c0b0a]"
                      : "text-[#9b9387] hover:text-[#f4efe6]"
                  )}
                >
                  <Smartphone className="h-3 w-3" />
                  9:16
                </button>
              </div>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#ff4d2e]" />
            <p className="font-serif text-lg text-[#d6cfc3]">
              Pregătim regia pentru {communityLabel}...
            </p>
          </div>
        ) : activeConcept && sideBySide ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">{renderDirectorBody()}</div>
            <div className="flex flex-col items-center lg:col-span-4">
              <div className="sticky top-20 w-full">
                <p className="mb-2.5 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-[#9b9387]">
                  Monitor 9:16 · Live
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
          <div className="flex flex-1 items-center justify-center py-12 text-xs text-[#756e64]">
            Selectează o micro-comunitate din hartă pentru a genera regia.
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxFrame && (
        <div
          onClick={() => setLightboxFrame(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0b0a]/90 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-[#f4efe6]/15 bg-[#141311] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxFrame(null)}
              className="absolute right-3 top-3 z-10 rounded-full border border-[#f4efe6]/20 bg-[#0c0b0a]/80 p-1.5 text-[#f4efe6] transition hover:bg-[#0c0b0a]"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxFrame.image_url}
              alt={lightboxFrame.description}
              className="aspect-video w-full object-cover"
            />
            <div className="space-y-2 border-t border-[#f4efe6]/10 p-5">
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#9b9387]">
                <span className="text-[#ff8973]">
                  SHOT 0{lightboxFrame.frame}
                  {lightboxFrame.timestamp_cue ? ` · ${lightboxFrame.timestamp_cue}` : ""}
                </span>
                {lightboxFrame.camera_move && (
                  <span className="inline-flex items-center gap-1 text-[#d6cfc3]">
                    <Camera className="h-3 w-3 text-[#756e64]" />
                    {lightboxFrame.camera_move}
                  </span>
                )}
                {lightboxFrame.lighting && (
                  <span className="inline-flex items-center gap-1 text-[#d6cfc3]">
                    <Sun className="h-3 w-3 text-[#756e64]" />
                    {lightboxFrame.lighting}
                  </span>
                )}
              </div>
              <p className="font-serif text-lg leading-snug text-[#f4efe6]">
                {lightboxFrame.description}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
