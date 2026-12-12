"use client";

import React, { useRef, useState } from "react";
import { Upload, Disc3, Loader2, FileAudio, ArrowUpRight, Plus, Minus } from "lucide-react";
import { DEMO_PRESETS } from "@/lib/audioAnalyzer";
import type { DemoItem } from "@/types/sonic";
import { cn } from "@/lib/utils";

interface UploadHeroProps {
  isLoading: boolean;
  loadingStage: string;
  activeTrackId?: string;
  backendDemos?: DemoItem[];
  useMock?: boolean;
  onAnalyze: (params: {
    file?: File | null;
    title?: string;
    lyrics?: string;
    demoId?: string;
  }) => void;
  compact?: boolean;
}

export function UploadHero({
  isLoading,
  loadingStage,
  activeTrackId,
  backendDemos = [],
  useMock = true,
  onAnalyze,
  compact = false,
}: UploadHeroProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [showLyrics, setShowLyrics] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, ""));
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFilePick(e.dataTransfer.files?.[0]);
  };

  if (compact) {
    const items =
      !useMock && backendDemos.length > 0
        ? backendDemos.map((d, i) => ({
            id: d.id,
            index: `0${i + 1}`,
            title: d.title,
            meta: d.bpm ? `${d.bpm} BPM` : "",
          }))
        : DEMO_PRESETS.map((p, i) => ({
            id: p.id,
            index: `0${i + 1}`,
            title: p.title,
            meta: `${p.bpm} BPM`,
          }));

    return (
      <div className="flex flex-col gap-2.5 border-b border-[#f4efe6]/10 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.webm,.mov"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleFilePick(file);
                onAnalyze({ file, title: file.name.replace(/\.[^/.]+$/, "") });
              }
            }}
          />
          <button
            type="button"
            disabled={isLoading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#f4efe6] px-4 py-1.5 text-xs font-semibold text-[#0c0b0a] transition hover:bg-white disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Încarcă piesă</span>
          </button>

          <span className="mx-1 h-4 w-px shrink-0 bg-[#f4efe6]/12" />

          <div className="flex shrink-0 items-center gap-1.5">
            {items.map((item) => {
              const isActive = activeTrackId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => onAnalyze({ demoId: item.id, title: item.title })}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition disabled:opacity-50",
                    isActive
                      ? "border-[#ff4d2e]/60 bg-[#ff4d2e]/12 text-[#f4efe6]"
                      : "border-[#f4efe6]/10 bg-transparent text-[#9b9387] hover:border-[#f4efe6]/25 hover:text-[#f4efe6]"
                  )}
                >
                  <span className="font-mono text-[10px] text-[#ff4d2e]">
                    {item.index}
                  </span>
                  <span className="font-medium">{item.title}</span>
                  {item.meta && (
                    <span className="hidden font-mono text-[10px] text-[#9b9387]/80 xl:inline">
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#ff4d2e]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{loadingStage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-10 py-2 sm:py-6">
      {/* Editorial Hero Header */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#9b9387]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff4d2e]" />
            <span>Acoustic Intelligence · Visual Direction</span>
          </div>

          <h1 className="mt-4 font-serif text-4xl leading-[1.04] tracking-tight text-[#f4efe6] sm:text-6xl">
            Găsește cele 15 secunde{" "}
            <span className="italic text-[#ff4d2e]">care aprind publicul.</span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#9b9387] sm:text-base">
            Încarcă o piesă audio sau un videoclip muzical. Extragem amprenta
            acustică și emoțională, cartografiem nișele compatibile și tăiem
            direct secvența 9:16 gata de TikTok &amp; Reels.
          </p>
        </div>

        <div className="hidden border-l border-[#f4efe6]/10 pl-6 lg:col-span-5 lg:block">
          <div className="space-y-3 font-mono text-[11px] text-[#9b9387]">
            <div className="flex justify-between border-b border-[#f4efe6]/8 pb-2">
              <span>01 · ANALIZĂ</span>
              <span className="text-[#f4efe6]">BPM · Groove · Versuri</span>
            </div>
            <div className="flex justify-between border-b border-[#f4efe6]/8 pb-2">
              <span>02 · REZONANȚĂ</span>
              <span className="text-[#f4efe6]">19 Micro-comunități</span>
            </div>
            <div className="flex justify-between">
              <span>03 · PRODUCȚIE</span>
              <span className="text-[#f4efe6]">Hook 15s · MP4 9:16</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tactile Vinyl Deck Dropzone */}
      <div className="studio-card rounded-3xl p-5 sm:p-7">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "group relative cursor-pointer overflow-hidden rounded-2xl border border-dashed px-6 py-9 text-center transition duration-300",
            isDragging
              ? "border-[#ff4d2e] bg-[#ff4d2e]/[0.06]"
              : "border-[#f4efe6]/15 bg-[#0e0d0c] hover:border-[#f4efe6]/35 hover:bg-[#12110f]"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.webm,.mov"
            className="hidden"
            onChange={(e) => handleFilePick(e.target.files?.[0])}
          />

          {/* Minimal Vinyl Record Disc */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#f4efe6]/15 bg-[#171513] transition duration-500 group-hover:scale-105 group-hover:border-[#ff4d2e]/50">
            {selectedFile ? (
              <FileAudio className="h-6 w-6 text-[#ff4d2e]" />
            ) : (
              <Disc3
                className="h-7 w-7 text-[#f4efe6]/80 transition group-hover:text-[#ff4d2e]"
                style={{ animation: "spin 14s linear infinite" }}
              />
            )}
          </div>

          {selectedFile ? (
            <div className="mt-4">
              <p className="font-serif text-2xl text-[#f4efe6]">
                {selectedFile.name}
              </p>
              <p className="mt-1 font-mono text-xs text-[#9b9387]">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Click
                pentru a schimba fișierul
              </p>
            </div>
          ) : (
            <div className="mt-4">
              <p className="font-serif text-2xl text-[#f4efe6] sm:text-3xl">
                Trage piesa sau videoclipul aici
              </p>
              <p className="mt-1.5 font-mono text-[11px] uppercase tracking-wider text-[#9b9387]">
                MP3 · WAV · M4A · MP4 · WEBM — Analiză audio &amp; tăiere 9:16
              </p>
            </div>
          )}
        </div>

        {/* Optional Title & Lyrics Row */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titlul piesei (opțional — pentru auto-fetch versuri)"
            className="rounded-xl border border-[#f4efe6]/10 bg-[#0e0d0c] px-4 py-2.5 text-sm text-[#f4efe6] placeholder:text-[#6f685f] focus:border-[#f4efe6]/35 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowLyrics((v) => !v)}
            className="inline-flex items-center justify-between rounded-xl border border-[#f4efe6]/10 bg-[#0e0d0c] px-4 py-2.5 text-xs font-medium text-[#9b9387] transition hover:border-[#f4efe6]/25 hover:text-[#f4efe6]"
          >
            <span>Versuri sau LRC cu timestamp-uri (opțional)</span>
            {showLyrics ? (
              <Minus className="h-3.5 w-3.5" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {showLyrics && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between font-mono text-[11px] text-[#9b9387]">
              <span>Text simplu (diacritice RO) sau format LRC [mm:ss]</span>
              <button
                type="button"
                onClick={() =>
                  setLyrics(
                    "[00:24] Lumini pe bulevard, orașul doarme încet\n[00:48] Ne pierdem în noapte, același refren pe repeat\n[01:14] Ridică volumul, simte basul cum vibrează"
                  )
                }
                className="text-[#ff4d2e] hover:underline"
              >
                + Inserează exemplu LRC
              </button>
            </div>
            <textarea
              rows={3}
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              placeholder="[00:48] Lipește versurile pentru potrivire semantică precisă..."
              className="w-full rounded-xl border border-[#f4efe6]/10 bg-[#0e0d0c] px-4 py-2.5 text-sm text-[#f4efe6] placeholder:text-[#6f685f] focus:border-[#f4efe6]/35 focus:outline-none"
            />
          </div>
        )}

        {selectedFile && (
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onAnalyze({ file: selectedFile, title, lyrics })}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#ff4d2e] px-6 py-3.5 text-sm font-semibold text-[#0c0b0a] transition hover:bg-[#ff6246] disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{loadingStage}</span>
              </>
            ) : (
              <>
                <span>Analizează piesa în studio</span>
                <ArrowUpRight className="h-4 w-4" />
              </>
            )}
          </button>
        )}
      </div>

      {/* Listening Room — 4 Editorial Vinyl Record Presets */}
      <div>
        <div className="mb-4 flex items-center justify-between border-b border-[#f4efe6]/10 pb-2.5">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9b9387]">
            Listening Room · Testează instant
          </span>
          <span className="font-mono text-[11px] text-[#6f685f]">
            04 piese de referință
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {DEMO_PRESETS.map((preset, idx) => (
            <button
              key={preset.id}
              type="button"
              disabled={isLoading}
              onClick={() => onAnalyze({ demoId: preset.id, title: preset.title })}
              className="group flex flex-col justify-between rounded-2xl border border-[#f4efe6]/10 bg-[#141311] p-4 text-left transition duration-300 hover:-translate-y-0.5 hover:border-[#ff4d2e]/50 hover:bg-[#191714] disabled:opacity-50"
            >
              <div className="flex items-center justify-between font-mono text-[10px] text-[#9b9387]">
                <span className="text-[#ff4d2e]">0{idx + 1}</span>
                <span>{preset.bpm} BPM</span>
              </div>

              <div className="mt-5">
                <p className="font-serif text-xl leading-tight text-[#f4efe6] transition group-hover:italic">
                  {preset.title}
                </p>
                <p className="mt-1 text-[11px] text-[#9b9387]">{preset.genre}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#f4efe6]/8 pt-2.5 text-[11px] text-[#6f685f] group-hover:text-[#f4efe6]">
                <span>Deschide</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
