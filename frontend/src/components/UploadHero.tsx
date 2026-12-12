"use client";

import React, { useRef, useState } from "react";
import { Upload, Sparkles, Music2, Loader2, FileAudio } from "lucide-react";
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
    const file = e.dataTransfer.files?.[0];
    handleFilePick(file);
  };

  if (compact) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0d111b]/95 px-3 py-2.5 backdrop-blur-md sm:px-4 sm:py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="sm:hidden">Upload</span>
              <span className="hidden sm:inline">Upload MP3 / MP4 Video</span>
            </button>

            <span className="h-4 w-px shrink-0 bg-white/15" />

            <div className="flex shrink-0 items-center gap-1.5">
              {!useMock && backendDemos.length > 0
                ? backendDemos.map((demo) => {
                    const isActive = activeTrackId === demo.id;
                    return (
                      <button
                        key={demo.id}
                        type="button"
                        disabled={isLoading}
                        onClick={() =>
                          onAnalyze({ demoId: demo.id, title: demo.title })
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50",
                          isActive
                            ? "border-emerald-400/60 bg-emerald-500/20 text-white"
                            : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white"
                        )}
                      >
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        <span>{demo.title}</span>
                        {demo.bpm && (
                          <span className="hidden font-mono text-[10px] text-slate-400 xl:inline">
                            {demo.bpm} BPM
                          </span>
                        )}
                      </button>
                    );
                  })
                : DEMO_PRESETS.map((preset) => {
                    const isActive = activeTrackId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isLoading}
                        onClick={() =>
                          onAnalyze({ demoId: preset.id, title: preset.title })
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50",
                          isActive
                            ? "border-violet-400/60 bg-violet-500/25 text-white"
                            : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white"
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: preset.accent }}
                        />
                        <span>{preset.title}</span>
                        <span className="hidden text-[10px] text-slate-400 xl:inline">
                          ({preset.genre.split("/")[0].trim()})
                        </span>
                      </button>
                    );
                  })}
            </div>
          </div>

          {isLoading && (
            <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{loadingStage}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl rounded-3xl border border-white/10 bg-gradient-to-b from-[#111829]/95 to-[#0b0f1a]/95 p-6 shadow-2xl shadow-violet-950/25 backdrop-blur-xl sm:p-8">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-200">
          <Sparkles className="h-3.5 w-3.5" />
          Sonic DNA Hook Engine · Obsidian Graph + Director Studio
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
          Mapează ADN-ul piesei pe micro-comunități virale
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
          Încarcă orice MP3/WAV (analizat real în browser pe energie, BPM &amp; drop-uri) sau testează
          unul dintre cele 4 genuri muzicale de mai jos pentru a vedea graful Obsidian, hook-urile de 15s
          și storyboard-urile regizorale.
        </p>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
          isDragging
            ? "border-violet-400 bg-violet-500/10"
            : "border-white/15 bg-white/[0.02] hover:border-violet-400/50 hover:bg-white/[0.04]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.webm,.mov"
          className="hidden"
          onChange={(e) => handleFilePick(e.target.files?.[0])}
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
          {selectedFile ? <FileAudio className="h-6 w-6" /> : <Music2 className="h-6 w-6" />}
        </div>
        {selectedFile ? (
          <div className="mt-3">
            <p className="text-sm font-semibold text-white">{selectedFile.name}</p>
            <p className="text-xs text-slate-400">
              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Click pentru a schimba
            </p>
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-sm font-semibold text-slate-200">
              Trage o piesă (MP3 / WAV) sau un videoclip muzical (MP4 / WebM)
            </p>
            <p className="mt-1 text-xs text-slate-500">
              La videoclipuri MP4 tăiem automat secvența video de 15s și o redăm direct în Preview 9:16
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titlu piesă (opțional)"
          className="rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShowLyrics((v) => !v)}
          className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left text-xs font-medium text-slate-300 transition hover:bg-white/[0.06]"
        >
          {showLyrics
            ? "− Ascunde versurile (text / LRC)"
            : "+ Adaugă versuri sau LRC cu timestamp-uri"}
        </button>
      </div>

      {showLyrics && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Suportă text simplu (cu diacritice RO) sau versuri LRC cu timestamp-uri
            </span>
            <button
              type="button"
              onClick={() =>
                setLyrics(
                  "[00:24] Lumini pe bulevard, orașul doarme încet\n[00:48] Ne pierdem în noapte, același refren pe repeat\n[01:14] Ridică volumul, simte basul cum vibrează"
                )
              }
              className="font-semibold text-cyan-300 hover:text-cyan-200"
            >
              + Exemplu LRC
            </button>
          </div>
          <textarea
            rows={3}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            placeholder="[00:48] Lipește versurile sau timestamp-uri LRC pentru aliniere emoțională..."
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none"
          />
        </div>
      )}

      {selectedFile && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onAnalyze({ file: selectedFile, title, lyrics })}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110 disabled:opacity-40"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{loadingStage}</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              <span>Analizează piesa încărcată</span>
            </>
          )}
        </button>
      )}

      {/* 4 Diverse Genre Presets */}
      <div className="mt-6 border-t border-white/10 pt-5">
        <p className="mb-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-400">
          Sau testează instant pe 4 genuri muzicale diferite
        </p>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={isLoading}
              onClick={() => onAnalyze({ demoId: preset.id, title: preset.title })}
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-left transition hover:border-violet-400/50 hover:bg-violet-500/10 disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <span
                  className="h-2.5 w-2.5 rounded-full shadow-sm"
                  style={{ backgroundColor: preset.accent }}
                />
                <span className="font-mono text-[10px] font-semibold text-slate-400">
                  {preset.bpm} BPM
                </span>
              </div>
              <p className="mt-2 text-sm font-bold text-white group-hover:text-violet-200">
                {preset.title}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-cyan-300">
                {preset.genre}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
