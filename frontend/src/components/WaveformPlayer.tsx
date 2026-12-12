"use client";

import React, { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin, { type Region } from "wavesurfer.js/dist/plugins/regions.esm.js";
import { Play, Pause, Zap, Volume2, RotateCcw, Sliders, RefreshCw } from "lucide-react";
import type { HookWindow } from "@/types/sonic";
import { cn, formatSeconds } from "@/lib/utils";

interface WaveformPlayerProps {
  audioUrl: string;
  communityLabel: string;
  hook?: HookWindow;
  originalHook?: HookWindow;
  autoPlaySignal: number;
  isRegenerating?: boolean;
  onHookChange?: (updated: HookWindow) => void;
  onRegenerateForHook?: () => void;
}

const HOOK_LENGTHS = [10, 15, 30] as const;

export function WaveformPlayer({
  audioUrl,
  communityLabel,
  hook,
  originalHook,
  autoPlaySignal,
  isRegenerating = false,
  onHookChange,
  onRegenerateForHook,
}: WaveformPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<RegionsPlugin | null>(null);
  const activeRegionRef = useRef<Region | null>(null);
  const hookRef = useRef<HookWindow | undefined>(hook);
  const onHookChangeRef = useRef(onHookChange);
  const hookModeRef = useRef<boolean>(false);
  const lastAutoPlayRef = useRef<number>(autoPlaySignal);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoopingHook, setIsLoopingHook] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);

  hookRef.current = hook;
  onHookChangeRef.current = onHookChange;

  const syncRegion = (regions: RegionsPlugin, targetHook: HookWindow) => {
    regions.clearRegions();
    const reg = regions.addRegion({
      start: targetHook.start_sec,
      end: targetHook.end_sec,
      color: "rgba(255, 77, 46, 0.24)",
      drag: true,
      resize: true,
    });
    activeRegionRef.current = reg;
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setIsReady(false);
    setIsPlaying(false);
    setIsLoopingHook(false);
    setCurrentTime(0);

    let isCancelled = false;
    const fetchController = new AbortController();

    const regions = RegionsPlugin.create();
    regionsRef.current = regions;

    const ws = WaveSurfer.create({
      container,
      waveColor: "rgba(244, 239, 230, 0.22)",
      progressColor: "#f4efe6",
      cursorColor: "#ff4d2e",
      cursorWidth: 2,
      barWidth: 2.2,
      barGap: 2,
      barRadius: 3,
      height: 76,
      normalize: true,
      plugins: [regions],
    });

    wsRef.current = ws;

    ws.on("error", (err) => {
      if ((err as unknown as Error)?.name === "AbortError") return;
      console.error("WaveSurfer error:", err);
    });

    regions.on("region-updated", (region) => {
      const current = hookRef.current;
      if (!current || !onHookChangeRef.current) return;
      const start = Math.max(0, Math.round(region.start));
      const end = Math.max(start + 3, Math.round(region.end));
      if (start !== current.start_sec || end !== current.end_sec) {
        onHookChangeRef.current({
          ...current,
          start_sec: start,
          end_sec: end,
          section_label: "Custom Hook",
        });
      }
    });

    ws.on("ready", () => {
      if (isCancelled) return;
      setIsReady(true);
      ws.setVolume(volume);
      setDuration(ws.getDuration());
      const activeHook = hookRef.current;
      if (activeHook) {
        syncRegion(regions, activeHook);
      }
    });

    ws.on("play", () => {
      setIsPlaying(true);
      window.dispatchEvent(
        new CustomEvent("sonic-dna:audio-active", { detail: "waveform" })
      );
    });
    ws.on("pause", () => {
      setIsPlaying(false);
      setIsLoopingHook(false);
      hookModeRef.current = false;
    });
    ws.on("finish", () => {
      setIsPlaying(false);
      setIsLoopingHook(false);
      hookModeRef.current = false;
    });

    ws.on("timeupdate", (t) => {
      setCurrentTime(t);
      const activeHook = hookRef.current;
      if (hookModeRef.current && activeHook && t >= activeHook.end_sec) {
        ws.setTime(activeHook.start_sec);
      }
    });

    (async () => {
      try {
        const res = await fetch(audioUrl, { signal: fetchController.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (isCancelled) return;
        await ws.loadBlob(blob);
      } catch (err) {
        if ((err as Error)?.name === "AbortError" || isCancelled) return;
        console.error("Failed to load audio:", err);
      }
    })();

    const onOtherAudioActive = (e: Event) => {
      const source = (e as CustomEvent<string>).detail;
      if (source !== "waveform" && wsRef.current?.isPlaying()) {
        wsRef.current.pause();
      }
    };
    window.addEventListener("sonic-dna:audio-active", onOtherAudioActive);

    return () => {
      isCancelled = true;
      fetchController.abort();
      window.removeEventListener("sonic-dna:audio-active", onOtherAudioActive);
      try {
        ws.destroy();
      } catch {
        // Ignore cleanup abort errors
      }
      wsRef.current = null;
      regionsRef.current = null;
      activeRegionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl]);

  // Sync volume
  useEffect(() => {
    if (wsRef.current && isReady) {
      wsRef.current.setVolume(volume);
    }
  }, [volume, isReady]);

  // Update highlighted region whenever hook changes externally
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !isReady || !hook) return;
    const existing = activeRegionRef.current;
    if (
      existing &&
      Math.round(existing.start) === hook.start_sec &&
      Math.round(existing.end) === hook.end_sec
    ) {
      return;
    }
    syncRegion(regions, hook);
  }, [hook, isReady]);

  // Auto-jump to hook ONLY when autoPlaySignal increments (not when dragging region)
  useEffect(() => {
    if (autoPlaySignal === 0 || autoPlaySignal === lastAutoPlayRef.current) return;
    const ws = wsRef.current;
    const activeHook = hookRef.current;
    if (!ws || !isReady || !activeHook) return;
    lastAutoPlayRef.current = autoPlaySignal;
    hookModeRef.current = true;
    setIsLoopingHook(true);
    ws.setTime(activeHook.start_sec);
    ws.play().catch(() => {
      hookModeRef.current = false;
      setIsLoopingHook(false);
    });
  }, [autoPlaySignal, isReady]);

  // Practical keyboard shortcuts: Space = Play/Pause, H = Loop Hook
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const ws = wsRef.current;
      if (!ws || !isReady) return;

      if (e.code === "Space") {
        e.preventDefault();
        hookModeRef.current = false;
        setIsLoopingHook(false);
        ws.playPause();
      } else if (e.key.toLowerCase() === "h" && hookRef.current) {
        e.preventDefault();
        if (ws.isPlaying() && hookModeRef.current) {
          ws.pause();
          return;
        }
        hookModeRef.current = true;
        setIsLoopingHook(true);
        ws.setTime(hookRef.current.start_sec);
        ws.play().catch(() => {
          hookModeRef.current = false;
          setIsLoopingHook(false);
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isReady]);

  const togglePlay = () => {
    const ws = wsRef.current;
    if (!ws || !isReady) return;
    if (ws.isPlaying()) {
      ws.pause();
      return;
    }
    hookModeRef.current = false;
    setIsLoopingHook(false);
    ws.play().catch(() => {});
  };

  const toggleHookWindow = () => {
    const ws = wsRef.current;
    if (!ws || !isReady || !hook) return;
    if (ws.isPlaying() && hookModeRef.current) {
      ws.pause();
      return;
    }
    hookModeRef.current = true;
    setIsLoopingHook(true);
    ws.setTime(hook.start_sec);
    ws.play().catch(() => {
      hookModeRef.current = false;
      setIsLoopingHook(false);
    });
  };

  const setHookDuration = (len: number) => {
    if (!hook || !onHookChange) return;
    const maxDur = duration || 195;
    const newEnd = Math.min(Math.floor(maxDur), hook.start_sec + len);
    const newStart = Math.max(0, newEnd - len);
    onHookChange({
      ...hook,
      start_sec: newStart,
      end_sec: newEnd,
      section_label: `Hook ${len}s`,
    });
  };

  const nudgeHook = (delta: number) => {
    if (!hook || !onHookChange) return;
    const len = hook.end_sec - hook.start_sec;
    const maxDur = Math.floor(duration || 195);
    const newStart = Math.max(0, Math.min(maxDur - len, hook.start_sec + delta));
    onHookChange({
      ...hook,
      start_sec: newStart,
      end_sec: Math.min(maxDur, newStart + len),
      section_label: "Custom Hook",
    });
  };

  const isCustomized =
    hook &&
    originalHook &&
    (hook.start_sec !== originalHook.start_sec || hook.end_sec !== originalHook.end_sec);

  const currentLen = hook ? Math.max(1, hook.end_sec - hook.start_sec) : 15;

  return (
    <div className="studio-card rounded-2xl p-4 sm:p-5">
      {/* Top row: Tape Transport header + hardware duration pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#9b9387]">
            <Sliders className="h-3.5 w-3.5 text-[#ff4d2e]" />
            <span>Hook Transport</span>
          </span>
          {hook && (
            <span className="rounded-full border border-[#ff4d2e]/35 bg-[#ff4d2e]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#f4efe6]">
              {formatSeconds(hook.start_sec)} — {formatSeconds(hook.end_sec)} · {currentLen}s
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hook && onHookChange && (
            <div className="flex items-center gap-0.5 rounded-full border border-[#f4efe6]/10 bg-[#0c0b0a] p-0.5">
              {HOOK_LENGTHS.map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => setHookDuration(len)}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold transition",
                    currentLen === len
                      ? "bg-[#f4efe6] text-[#0c0b0a]"
                      : "text-[#9b9387] hover:text-[#f4efe6]"
                  )}
                >
                  {len}s
                </button>
              ))}
            </div>
          )}

          {isCustomized && onRegenerateForHook && hook && (
            <button
              type="button"
              disabled={isRegenerating}
              onClick={onRegenerateForHook}
              title="Regenerează conceptele și cadrele pentru noul interval ales"
              className="inline-flex items-center gap-1 rounded-full border border-[#ff4d2e]/45 bg-[#ff4d2e]/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#f4efe6] transition hover:bg-[#ff4d2e] hover:text-[#0c0b0a] disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3 w-3", isRegenerating && "animate-spin")} />
              <span>
                Regenerează ({formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)})
              </span>
            </button>
          )}

          {isCustomized && originalHook && onHookChange && (
            <button
              type="button"
              onClick={() => onHookChange(originalHook)}
              title="Revino la hook-ul recomandat de AI"
              className="inline-flex items-center gap-1 rounded-full border border-[#f4efe6]/12 px-2.5 py-1 text-[10px] font-medium text-[#9b9387] hover:text-[#f4efe6]"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Interactive Analog Waveform */}
      <div className="mt-3.5 rounded-xl border border-[#f4efe6]/8 bg-[#0c0b0a] px-3 py-2.5">
        <div ref={containerRef} className="w-full cursor-pointer" />
      </div>

      {/* Controls row */}
      <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isReady}
            onClick={togglePlay}
            title="Shortcut: Space"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#f4efe6]/15 bg-[#1b1916] px-4 py-2 text-xs font-semibold text-[#f4efe6] transition hover:border-[#f4efe6]/35 hover:bg-[#24211d] disabled:opacity-40 sm:flex-none"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" /> Pauză
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Play
              </>
            )}
          </button>

          {hook && (
            <button
              type="button"
              disabled={!isReady}
              onClick={toggleHookWindow}
              title="Shortcut: H"
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-40 sm:flex-none",
                isLoopingHook && isPlaying
                  ? "bg-[#f4efe6] text-[#0c0b0a] hover:bg-white"
                  : "bg-[#ff4d2e] text-[#0c0b0a] hover:bg-[#ff6246]"
              )}
            >
              {isLoopingHook && isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Stop Hook ({currentLen}s)
                </>
              ) : (
                <>
                  <Zap className="h-3.5 w-3.5" />
                  Ascultă Hook ({currentLen}s)
                </>
              )}
            </button>
          )}

          {hook && onHookChange && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => nudgeHook(-5)}
                className="rounded-full border border-[#f4efe6]/10 bg-[#0c0b0a] px-2.5 py-1.5 font-mono text-[11px] text-[#9b9387] hover:border-[#f4efe6]/25 hover:text-[#f4efe6]"
              >
                −5s
              </button>
              <button
                type="button"
                onClick={() => nudgeHook(5)}
                className="rounded-full border border-[#f4efe6]/10 bg-[#0c0b0a] px-2.5 py-1.5 font-mono text-[11px] text-[#9b9387] hover:border-[#f4efe6]/25 hover:text-[#f4efe6]"
              >
                +5s
              </button>
            </div>
          )}
        </div>

        {/* Time + Volume */}
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <div className="hidden items-center gap-1.5 sm:flex">
            <Volume2 className="h-3.5 w-3.5 text-[#9b9387]" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volum"
              className="w-16"
            />
          </div>
          <span className="font-mono text-xs text-[#9b9387]">
            {formatSeconds(currentTime)}{" "}
            <span className="text-[#6f685f]">/</span> {formatSeconds(duration)}
          </span>
        </div>
      </div>

      {hook && (
        <p className="mt-3 border-t border-[#f4efe6]/8 pt-2.5 text-xs leading-relaxed text-[#9b9387]">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#f4efe6]">
            {communityLabel} ·{" "}
          </span>
          {hook.reason}
        </p>
      )}
    </div>
  );
}
