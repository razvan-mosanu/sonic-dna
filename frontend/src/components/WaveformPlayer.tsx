"use client";

import React, { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.esm.js";
import { Play, Pause, Zap, Volume2 } from "lucide-react";
import type { HookWindow } from "@/types/sonic";
import { formatSeconds } from "@/lib/utils";

interface WaveformPlayerProps {
  audioUrl: string;
  communityLabel: string;
  hook?: HookWindow;
  autoPlaySignal: number;
}

export function WaveformPlayer({
  audioUrl,
  communityLabel,
  hook,
  autoPlaySignal,
}: WaveformPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<RegionsPlugin | null>(null);
  const hookRef = useRef<HookWindow | undefined>(hook);
  const hookModeRef = useRef<boolean>(false);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  hookRef.current = hook;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setIsReady(false);
    setIsPlaying(false);
    setCurrentTime(0);

    let isCancelled = false;
    const fetchController = new AbortController();

    const regions = RegionsPlugin.create();
    regionsRef.current = regions;

    const ws = WaveSurfer.create({
      container,
      waveColor: "rgba(148, 163, 184, 0.35)",
      progressColor: "#38bdf8",
      cursorColor: "#c084fc",
      cursorWidth: 2,
      barWidth: 2,
      barGap: 2,
      barRadius: 3,
      height: 82,
      normalize: true,
      plugins: [regions],
    });

    wsRef.current = ws;

    ws.on("error", (err) => {
      if ((err as unknown as Error)?.name === "AbortError") return;
      console.error("WaveSurfer error:", err);
    });

    ws.on("ready", () => {
      if (isCancelled) return;
      setIsReady(true);
      setDuration(ws.getDuration());
      const activeHook = hookRef.current;
      if (activeHook) {
        regions.clearRegions();
        regions.addRegion({
          start: activeHook.start_sec,
          end: activeHook.end_sec,
          color: "rgba(56, 189, 248, 0.24)",
          drag: false,
          resize: false,
        });
      }
    });

    ws.on("play", () => setIsPlaying(true));
    ws.on("pause", () => setIsPlaying(false));
    ws.on("finish", () => {
      setIsPlaying(false);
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

    return () => {
      isCancelled = true;
      fetchController.abort();
      try {
        ws.destroy();
      } catch {
        // Ignore cleanup abort errors during React StrictMode unmount
      }
      wsRef.current = null;
      regionsRef.current = null;
    };
  }, [audioUrl]);

  // Update highlighted 15s region whenever community changes
  useEffect(() => {
    const regions = regionsRef.current;
    const ws = wsRef.current;
    if (!regions || !ws || !isReady || !hook) return;

    regions.clearRegions();
    regions.addRegion({
      start: hook.start_sec,
      end: hook.end_sec,
      color: "rgba(56, 189, 248, 0.26)",
      drag: false,
      resize: false,
    });
  }, [hook, isReady]);

  // Jump to hook when user clicks a community node and autoPlaySignal increments
  useEffect(() => {
    if (autoPlaySignal === 0) return;
    const ws = wsRef.current;
    if (!ws || !isReady || !hook) return;
    hookModeRef.current = true;
    ws.setTime(hook.start_sec);
    ws.play().catch(() => {
      // Browser autoplay restriction fallback
    });
  }, [autoPlaySignal, isReady, hook]);

  const togglePlay = () => {
    const ws = wsRef.current;
    if (!ws || !isReady) return;
    hookModeRef.current = false;
    ws.playPause();
  };

  const playHookWindow = () => {
    const ws = wsRef.current;
    if (!ws || !isReady || !hook) return;
    hookModeRef.current = true;
    ws.setTime(hook.start_sec);
    ws.play();
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0d111b]/90 p-4 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Waveform &amp; Hook 15s
          </span>
          {hook && (
            <span className="rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-200">
              {communityLabel}: {formatSeconds(hook.start_sec)} – {formatSeconds(hook.end_sec)}
            </span>
          )}
        </div>

        <span className="font-mono text-xs text-slate-400">
          {formatSeconds(currentTime)} / {formatSeconds(duration)}
        </span>
      </div>

      <div className="mt-3 rounded-xl border border-white/5 bg-black/40 px-3 py-2">
        <div ref={containerRef} className="w-full" />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!isReady}
            onClick={togglePlay}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-40"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" /> Pauză
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Play piesă
              </>
            )}
          </button>

          {hook && (
            <button
              type="button"
              disabled={!isReady}
              onClick={playHookWindow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" />
              Redă Hook 15s (Loop)
            </button>
          )}
        </div>

        {hook && (
          <p className="max-w-md truncate text-xs text-slate-400" title={hook.reason}>
            💡 {hook.reason}
          </p>
        )}
      </div>
    </div>
  );
}
