"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Music2,
  RotateCcw,
  Film,
  Image as ImageIcon,
} from "lucide-react";
import type { HookWindow, ViralConcept } from "@/types/sonic";
import { cn, formatSeconds } from "@/lib/utils";
import { TikTokPublishBar } from "@/components/TikTokPublishBar";

interface TikTokPreviewPlayerProps {
  concept: ViralConcept;
  trackTitle: string;
  audioUrl: string;
  videoUrl?: string;
  hook?: HookWindow;
  communityLabel: string;
}

const SEGMENT_BOUNDS = [
  { start: 0, end: 3.5, label: "HOOK · 0–3.5s" },
  { start: 3.5, end: 11.0, label: "DROP · 3.5–11s" },
  { start: 11.0, end: 15.0, label: "CTA · 11–15s" },
];

export function TikTokPreviewPlayer({
  concept,
  trackTitle,
  audioUrl,
  videoUrl,
  hook,
  communityLabel,
}: TikTokPreviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const [visualMode, setVisualMode] = useState<"video" | "storyboard">(
    videoUrl ? "video" : "storyboard"
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);

  const useRealVideo = Boolean(videoUrl) && visualMode === "video";
  const hookStart = hook?.start_sec ?? 0;
  const hookDuration = Math.max(
    4,
    Math.min(30, hook ? hook.end_sec - hook.start_sec : 15)
  );

  useEffect(() => {
    setVisualMode(videoUrl ? "video" : "storyboard");
  }, [videoUrl]);

  const seg1End = Math.min(3.5, hookDuration * 0.25);
  const seg2End = Math.min(hookDuration - 2.5, hookDuration * 0.75);
  const activeFrameIdx =
    elapsed < seg1End ? 0 : elapsed < seg2End ? 1 : 2;

  const frames = concept.storyboard_frames;
  const activeFrame = frames[activeFrameIdx] ?? frames[0];

  const getActiveMediaEl = (): HTMLMediaElement | null =>
    useRealVideo ? videoRef.current : audioRef.current;

  useEffect(() => {
    setIsPlaying(false);
    setElapsed(0);

    if (audioRef.current) {
      audioRef.current.pause();
      try {
        audioRef.current.currentTime = hookStart;
      } catch {
        // ignore until metadata loads
      }
    }
    if (videoRef.current) {
      videoRef.current.pause();
      try {
        videoRef.current.currentTime = hookStart;
      } catch {
        // ignore until metadata loads
      }
    }
  }, [concept.id, audioUrl, videoUrl, hookStart, useRealVideo]);

  useEffect(() => {
    const onOtherAudioActive = (e: Event) => {
      const source = (e as CustomEvent<string>).detail;
      if (source !== "preview") {
        audioRef.current?.pause();
        videoRef.current?.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener("sonic-dna:audio-active", onOtherAudioActive);

    const audio = audioRef.current;
    const video = videoRef.current;
    return () => {
      window.removeEventListener("sonic-dna:audio-active", onOtherAudioActive);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audio?.pause();
      video?.pause();
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTickRef.current = performance.now();

    const step = (now: number) => {
      const media = getActiveMediaEl();
      if (media && !media.paused && Number.isFinite(media.currentTime)) {
        const rel = media.currentTime - hookStart;
        if (rel >= hookDuration || rel < -0.5) {
          media.currentTime = hookStart;
          setElapsed(0);
        } else {
          setElapsed(Math.max(0, rel));
        }
      } else {
        const dt = (now - lastTickRef.current) / 1000;
        lastTickRef.current = now;
        setElapsed((prev) => (prev + dt >= hookDuration ? 0 : prev + dt));
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, hookStart, hookDuration, useRealVideo]);

  const togglePlay = () => {
    const media = getActiveMediaEl();
    if (isPlaying) {
      audioRef.current?.pause();
      videoRef.current?.pause();
      setIsPlaying(false);
      return;
    }

    window.dispatchEvent(
      new CustomEvent("sonic-dna:audio-active", { detail: "preview" })
    );

    if (useRealVideo) {
      audioRef.current?.pause();
    } else {
      videoRef.current?.pause();
    }

    if (media) {
      media.muted = isMuted;
      const targetTime =
        hookStart + (elapsed >= hookDuration - 0.2 ? 0 : elapsed);
      try {
        media.currentTime = targetTime;
      } catch {
        // ignore
      }
      media.play().catch(() => {});
    }
    setIsPlaying(true);
  };

  const jumpToSegment = (segIdx: number) => {
    const targetRel =
      segIdx === 0 ? 0 : segIdx === 1 ? seg1End : seg2End;
    setElapsed(targetRel);
    const media = getActiveMediaEl();
    if (media) {
      try {
        media.currentTime = hookStart + targetRel;
      } catch {
        // ignore
      }
    }
  };

  const restart = () => {
    jumpToSegment(0);
    if (!isPlaying) {
      togglePlay();
    }
  };

  const toggleMute = () => {
    setIsMuted((m) => {
      const next = !m;
      if (audioRef.current) audioRef.current.muted = next;
      if (videoRef.current) videoRef.current.muted = next;
      return next;
    });
  };

  const dynamicBounds = [
    { start: 0, end: seg1End, label: `HOOK · 0–${seg1End.toFixed(0)}s` },
    { start: seg1End, end: seg2End, label: `DROP · ${seg1End.toFixed(0)}–${seg2End.toFixed(0)}s` },
    { start: seg2End, end: hookDuration, label: `CTA · ${seg2End.toFixed(0)}–${hookDuration}s` },
  ];

  return (
    <div className="flex flex-col items-center py-1">
      {!useRealVideo && <audio ref={audioRef} src={audioUrl} preload="metadata" />}

      {/* Toggle Real Video Clip vs Storyboard */}
      {videoUrl && (
        <div className="mb-3 flex rounded-lg border border-[#f4efe6]/10 bg-[#0e0d0b] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setVisualMode("video")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition",
              visualMode === "video"
                ? "bg-[#f4efe6] text-[#0c0b0a]"
                : "text-[#9b9387] hover:text-[#f4efe6]"
            )}
          >
            <Film className="h-3.5 w-3.5" />
            Clip Real ({hookDuration}s)
          </button>
          <button
            type="button"
            onClick={() => setVisualMode("storyboard")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition",
              visualMode === "storyboard"
                ? "bg-[#f4efe6] text-[#0c0b0a]"
                : "text-[#9b9387] hover:text-[#f4efe6]"
            )}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Storyboard
          </button>
        </div>
      )}

      {/* 9:16 Vertical Matte Anodized Phone Bezel */}
      <div className="relative aspect-[9/16] w-full max-w-[295px] overflow-hidden rounded-[2rem] border-[5px] border-[#25221e] bg-[#0a0908] shadow-2xl shadow-black/75 ring-1 ring-[#f4efe6]/12">
        {useRealVideo ? (
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              try {
                e.currentTarget.currentTime = hookStart;
              } catch {
                // ignore
              }
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : activeFrame ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={activeFrame.frame}
            src={activeFrame.image_url}
            alt={activeFrame.description}
            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-[4500ms] ease-out ${
              isPlaying ? "scale-105" : "scale-100"
            }`}
          />
        ) : null}

        {/* Subtle Top/Bottom Cinema Vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/85" />

        {/* Top 3-Segment Progress Bar */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1">
          {dynamicBounds.map((seg, idx) => {
            const segLen = Math.max(0.1, seg.end - seg.start);
            const fillPct =
              elapsed >= seg.end
                ? 100
                : elapsed <= seg.start
                ? 0
                : ((elapsed - seg.start) / segLen) * 100;
            return (
              <button
                key={SEGMENT_BOUNDS[idx].label}
                type="button"
                onClick={() => jumpToSegment(idx)}
                title={`Sari la ${seg.label}`}
                className="h-1 flex-1 overflow-hidden rounded-full bg-[#f4efe6]/25"
              >
                <div
                  className="h-full rounded-full bg-[#f4efe6] transition-all duration-75"
                  style={{ width: `${fillPct}%` }}
                />
              </button>
            );
          })}
        </div>

        {/* Top Status Row */}
        <div className="absolute inset-x-3 top-6 z-20 flex items-center justify-between text-[10px]">
          <span className="rounded-md border border-[#f4efe6]/15 bg-[#0c0b0a]/70 px-2 py-0.5 font-mono text-[#f4efe6] backdrop-blur-sm">
            {useRealVideo
              ? `CLIP ${formatSeconds(hookStart)}–${formatSeconds(hookStart + hookDuration)}`
              : dynamicBounds[activeFrameIdx].label}
          </span>
          <span className="rounded-md bg-[#0c0b0a]/70 px-2 py-0.5 font-mono text-[#d6cfc3] backdrop-blur-sm">
            {elapsed.toFixed(1)}s / {hookDuration}s
          </span>
        </div>

        {/* Center Interactive Play & Phase Overlays */}
        <div
          onClick={togglePlay}
          className="absolute inset-0 z-10 flex cursor-pointer flex-col items-center justify-center px-5 text-center"
        >
          {activeFrameIdx === 0 && (
            <div className="rounded-xl bg-[#0c0b0a]/70 px-3.5 py-2.5 ring-1 ring-[#f4efe6]/20 backdrop-blur-md">
              <p className="text-sm font-semibold leading-snug text-[#f4efe6]">
                {concept.hook_overlay}
              </p>
            </div>
          )}

          {activeFrameIdx === 1 && !useRealVideo && (
            <div className="space-y-2">
              <span className="inline-block rounded-md bg-[#ff4d2e] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0c0b0a]">
                BEAT DROP SYNC
              </span>
              <div className="rounded-xl bg-[#0c0b0a]/70 px-3 py-2 ring-1 ring-[#f4efe6]/15 backdrop-blur-md">
                <p className="text-xs leading-snug text-[#f4efe6]">
                  {activeFrame?.description}
                </p>
              </div>
            </div>
          )}

          {activeFrameIdx === 2 && (
            <div className="rounded-xl border border-[#f4efe6]/25 bg-[#0c0b0a]/80 px-4 py-3 backdrop-blur-md">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#9b9387]">
                OUT NOW · {communityLabel}
              </p>
              <p className="mt-1 font-serif text-xl text-[#f4efe6]">
                {trackTitle}
              </p>
              <span className="mt-2 inline-block rounded-full bg-[#f4efe6] px-3 py-0.5 font-mono text-[10px] font-semibold text-[#0c0b0a]">
                Save Sound
              </span>
            </div>
          )}

          {!isPlaying && (
            <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#f4efe6]/30 bg-[#0c0b0a]/70 text-[#f4efe6] shadow-xl backdrop-blur-sm transition hover:scale-105 hover:border-[#ff4d2e]">
              <Play className="ml-0.5 h-5 w-5 fill-[#f4efe6]" />
            </div>
          )}
        </div>

        {/* Right-Side Action Rail */}
        <div className="absolute bottom-20 right-2.5 z-20 flex flex-col items-center gap-3 text-[#f4efe6]">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            className="flex flex-col items-center gap-0.5"
          >
            <Heart
              className={`h-6 w-6 drop-shadow ${
                liked ? "fill-[#ff4d2e] text-[#ff4d2e]" : "text-[#f4efe6]"
              }`}
            />
            <span className="font-mono text-[10px]">
              {liked ? "48.3K" : "48.2K"}
            </span>
          </button>

          <div className="flex flex-col items-center gap-0.5">
            <MessageCircle className="h-6 w-6 drop-shadow" />
            <span className="font-mono text-[10px]">1,240</span>
          </div>

          <button
            type="button"
            onClick={() => setSaved((v) => !v)}
            className="flex flex-col items-center gap-0.5"
          >
            <Bookmark
              className={`h-6 w-6 drop-shadow ${
                saved ? "fill-[#e5a93c] text-[#e5a93c]" : "text-[#f4efe6]"
              }`}
            />
            <span className="font-mono text-[10px]">
              {saved ? "9.5K" : "9.4K"}
            </span>
          </button>

          <div className="flex flex-col items-center gap-0.5">
            <Share2 className="h-5 w-5 drop-shadow" />
            <span className="font-mono text-[10px]">3.1K</span>
          </div>

          {/* Analog Vinyl Disc Icon */}
          <div
            className={`mt-1 flex h-8 w-8 items-center justify-center rounded-full border border-[#f4efe6]/25 bg-[#161412] ${
              isPlaying ? "animate-spin" : ""
            }`}
            style={{ animationDuration: "4s" }}
          >
            <div className="h-2.5 w-2.5 rounded-full bg-[#ff4d2e]" />
          </div>
        </div>

        {/* Bottom Caption & Audio Bar */}
        <div className="absolute inset-x-3 bottom-3 z-20 pr-10 text-left">
          <p className="text-xs font-semibold text-[#f4efe6] drop-shadow">
            @artist.official
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#e8e2d7] drop-shadow">
            {concept.caption}
          </p>
          <p className="mt-1 truncate font-mono text-[10px] text-[#d6cfc3]">
            {concept.hashtags.slice(0, 4).join(" ")}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] text-[#f4efe6]/90">
            <Music2 className="h-3 w-3 shrink-0 text-[#ff4d2e]" />
            <span className="truncate">
              {trackTitle} · {formatSeconds(hookStart)}–{formatSeconds(hookStart + hookDuration)}
            </span>
          </div>
        </div>
      </div>

      {/* Hardware Transport Controls Below Monitor */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition",
            isPlaying
              ? "bg-[#f4efe6] text-[#0c0b0a] hover:bg-white"
              : "bg-[#ff4d2e] text-[#0c0b0a] hover:bg-[#ff6247]"
          )}
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5 fill-current" /> Pauză
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              {useRealVideo ? `Redă Clip (${hookDuration}s)` : `Redă Preview (${hookDuration}s)`}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={restart}
          title="Restart clip"
          className="rounded-lg border border-[#f4efe6]/12 bg-[#1b1916] p-2 text-[#9b9387] transition hover:border-[#f4efe6]/30 hover:text-[#f4efe6]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleMute}
          title={isMuted ? "Unmute" : "Mute"}
          className="rounded-lg border border-[#f4efe6]/12 bg-[#1b1916] p-2 text-[#9b9387] transition hover:border-[#f4efe6]/30 hover:text-[#f4efe6]"
        >
          {isMuted ? (
            <VolumeX className="h-3.5 w-3.5 text-[#ff4d2e]" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Real 9:16 MP4 Export & TikTok Direct Drafts Push */}
      <TikTokPublishBar
        concept={concept}
        trackTitle={trackTitle}
        audioUrl={audioUrl}
        videoUrl={videoUrl}
        hook={hook}
      />
    </div>
  );
}
