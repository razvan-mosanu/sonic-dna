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
} from "lucide-react";
import type { HookWindow, ViralConcept } from "@/types/sonic";
import { formatSeconds } from "@/lib/utils";

interface TikTokPreviewPlayerProps {
  concept: ViralConcept;
  trackTitle: string;
  audioUrl: string;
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
  hook,
  communityLabel,
}: TikTokPreviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0); // 0..15s inside the reel
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);

  const hookStart = hook?.start_sec ?? 0;
  const hookDuration = Math.max(
    6,
    Math.min(15, hook ? hook.end_sec - hook.start_sec : 15)
  );

  // Determine active storyboard frame (0, 1, or 2) from elapsed seconds
  const activeFrameIdx =
    elapsed < SEGMENT_BOUNDS[0].end
      ? 0
      : elapsed < SEGMENT_BOUNDS[1].end
      ? 1
      : 2;

  const frames = concept.storyboard_frames;
  const activeFrame = frames[activeFrameIdx] ?? frames[0];

  // Reset when concept or audio changes
  useEffect(() => {
    setIsPlaying(false);
    setElapsed(0);
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = hookStart;
    }
  }, [concept.id, audioUrl, hookStart]);

  // Cleanup audio on unmount
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audio) {
        audio.pause();
      }
    };
  }, []);

  // Synced 60fps animation loop driven by audio (or fallback wall-clock)
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTickRef.current = performance.now();

    const step = (now: number) => {
      const audio = audioRef.current;
      if (audio && !audio.paused && Number.isFinite(audio.currentTime)) {
        const rel = audio.currentTime - hookStart;
        if (rel >= hookDuration || rel < -0.5) {
          audio.currentTime = hookStart;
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
  }, [isPlaying, hookStart, hookDuration]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (isPlaying) {
      audio?.pause();
      setIsPlaying(false);
      return;
    }
    if (audio) {
      audio.muted = isMuted;
      const targetTime = hookStart + (elapsed >= hookDuration - 0.2 ? 0 : elapsed);
      try {
        audio.currentTime = targetTime;
      } catch {
        // Ignore if metadata hasn't loaded yet
      }
      audio.play().catch(() => {
        // Fallback visual playback continues even if browser blocks audio
      });
    }
    setIsPlaying(true);
  };

  const jumpToSegment = (segIdx: number) => {
    const targetRel = SEGMENT_BOUNDS[segIdx]?.start ?? 0;
    setElapsed(targetRel);
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.currentTime = hookStart + targetRel;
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
      return next;
    });
  };

  return (
    <div className="flex flex-col items-center py-2">
      <audio ref={audioRef} src={audioUrl} preload="metadata" />

      {/* 9:16 Vertical Phone Bezel */}
      <div className="relative aspect-[9/16] w-full max-w-[295px] overflow-hidden rounded-[2rem] border-[5px] border-slate-800 bg-black shadow-2xl shadow-violet-950/50 ring-1 ring-white/15">
        {/* Background Storyboard Visual with subtle Ken Burns zoom */}
        {activeFrame && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={activeFrame.frame}
            src={activeFrame.image_url}
            alt={activeFrame.description}
            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-[4500ms] ease-out ${
              isPlaying ? "scale-110" : "scale-100"
            }`}
          />
        )}

        {/* Cinematic vignette gradients */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/15 to-black/90" />

        {/* Top 3-Segment TikTok/Reels Progress Bar */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1">
          {SEGMENT_BOUNDS.map((seg, idx) => {
            const segLen = seg.end - seg.start;
            const fillPct =
              elapsed >= seg.end
                ? 100
                : elapsed <= seg.start
                ? 0
                : ((elapsed - seg.start) / segLen) * 100;
            return (
              <button
                key={seg.label}
                type="button"
                onClick={() => jumpToSegment(idx)}
                title={`Sari la ${seg.label}`}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
              >
                <div
                  className="h-full rounded-full bg-white transition-all duration-75"
                  style={{ width: `${fillPct}%` }}
                />
              </button>
            );
          })}
        </div>

        {/* Top Live Status Row */}
        <div className="absolute inset-x-3 top-6 z-20 flex items-center justify-between text-[10px]">
          <span className="rounded-full border border-white/20 bg-black/55 px-2 py-0.5 font-mono font-bold text-cyan-300 backdrop-blur-md">
            {SEGMENT_BOUNDS[activeFrameIdx].label}
          </span>
          <span className="rounded-full bg-black/55 px-2 py-0.5 font-mono text-white/90 backdrop-blur-md">
            {elapsed.toFixed(1)}s / {hookDuration}s
          </span>
        </div>

        {/* Center Interactive Play Overlay + Dynamic TikTok Text Overlays */}
        <div
          onClick={togglePlay}
          className="absolute inset-0 z-10 flex cursor-pointer flex-col items-center justify-center px-5 text-center"
        >
          {/* Animated Phase-Specific Overlay */}
          {activeFrameIdx === 0 && (
            <div className="rounded-xl bg-black/65 px-3.5 py-2.5 shadow-lg ring-1 ring-white/20 backdrop-blur-md">
              <p className="text-sm font-extrabold leading-snug text-white drop-shadow">
                {concept.hook_overlay}
              </p>
            </div>
          )}

          {activeFrameIdx === 1 && (
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-violet-500/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                BEAT DROP SYNC
              </span>
              <div className="rounded-xl bg-black/60 px-3 py-2 backdrop-blur-md ring-1 ring-violet-400/40">
                <p className="text-xs font-semibold leading-snug text-violet-100">
                  {activeFrame?.description}
                </p>
              </div>
            </div>
          )}

          {activeFrameIdx === 2 && (
            <div className="rounded-2xl border border-cyan-400/50 bg-black/75 px-4 py-3 backdrop-blur-md">
              <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                OUT NOW · {communityLabel}
              </p>
              <p className="mt-1 text-base font-extrabold text-white">
                {trackTitle}
              </p>
              <span className="mt-2 inline-block rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-3 py-1 text-[10px] font-bold text-slate-950">
                Save Sound 🎵
              </span>
            </div>
          )}

          {!isPlaying && (
            <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-black/55 text-white shadow-xl backdrop-blur-md transition hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-white" />
            </div>
          )}
        </div>

        {/* TikTok Right-Side Action Rail */}
        <div className="absolute bottom-20 right-2.5 z-20 flex flex-col items-center gap-3 text-white">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            className="flex flex-col items-center gap-0.5"
          >
            <Heart
              className={`h-6 w-6 drop-shadow ${
                liked ? "fill-rose-500 text-rose-500" : "text-white"
              }`}
            />
            <span className="text-[10px] font-semibold">
              {liked ? "48.3K" : "48.2K"}
            </span>
          </button>

          <div className="flex flex-col items-center gap-0.5">
            <MessageCircle className="h-6 w-6 drop-shadow" />
            <span className="text-[10px] font-semibold">1,240</span>
          </div>

          <button
            type="button"
            onClick={() => setSaved((v) => !v)}
            className="flex flex-col items-center gap-0.5"
          >
            <Bookmark
              className={`h-6 w-6 drop-shadow ${
                saved ? "fill-amber-400 text-amber-400" : "text-white"
              }`}
            />
            <span className="text-[10px] font-semibold">
              {saved ? "9.5K" : "9.4K"}
            </span>
          </button>

          <div className="flex flex-col items-center gap-0.5">
            <Share2 className="h-5 w-5 drop-shadow" />
            <span className="text-[10px] font-semibold">3.1K</span>
          </div>

          {/* Spinning Vinyl */}
          <div
            className={`mt-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-slate-500 bg-gradient-to-tr from-violet-600 to-cyan-400 ${
              isPlaying ? "animate-spin" : ""
            }`}
            style={{ animationDuration: "4s" }}
          >
            <div className="h-2.5 w-2.5 rounded-full bg-black" />
          </div>
        </div>

        {/* Bottom Caption & Audio Bar */}
        <div className="absolute inset-x-3 bottom-3 z-20 pr-10 text-left">
          <p className="text-xs font-bold text-white drop-shadow">
            @artist.official
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-100 drop-shadow">
            {concept.caption}
          </p>
          <p className="mt-1 truncate text-[10px] font-semibold text-cyan-200">
            {concept.hashtags.slice(0, 4).join(" ")}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-white/90">
            <Music2 className="h-3 w-3 shrink-0 text-cyan-300" />
            <span className="truncate">
              {trackTitle} · Hook {formatSeconds(hookStart)}–{formatSeconds(hookStart + hookDuration)}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Controls below Phone */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md transition hover:brightness-110"
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" /> Pauză
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" /> Redă Preview 15s
            </>
          )}
        </button>

        <button
          type="button"
          onClick={restart}
          title="Restart 15s hook"
          className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleMute}
          title={isMuted ? "Unmute" : "Mute"}
          className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          {isMuted ? (
            <VolumeX className="h-3.5 w-3.5 text-rose-400" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
