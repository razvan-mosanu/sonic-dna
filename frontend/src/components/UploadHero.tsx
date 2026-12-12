"use client";

import React, { useRef, useState } from "react";
import { Upload, Sparkles, Music2, Loader2, FileAudio } from "lucide-react";

interface UploadHeroProps {
  isLoading: boolean;
  loadingStage: string;
  onAnalyze: (params: { file?: File | null; title?: string; lyrics?: string; demoId?: string }) => void;
  compact?: boolean;
}

export function UploadHero({
  isLoading,
  loadingStage,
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
      <div className="rounded-2xl border border-white/10 bg-[#0d111b]/90 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <input
              ref={inputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a"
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
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Încarcă altă piesă (MP3/WAV)
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => onAnalyze({ demoId: "demo-noapte-alba", title: "Noapte Albă (Demo Track)" })}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-400/30 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Instant Demo
            </button>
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
    <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-gradient-to-b from-[#111829]/95 to-[#0b0f1a]/95 p-6 shadow-2xl shadow-cyan-950/20 backdrop-blur-xl sm:p-8">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" />
          Sonic DNA Hook Engine · Hackstage
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
          Transformă o piesă în hook-uri virale pe micro-comunități
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
          Încarcă un MP3 sau pornește demo-ul instant. Extragem amprenta emoțională (Sonic DNA),
          mapăm nișele compatibile în 3D și generăm hook-ul de 15s + concepte gata de filmat.
        </p>
      </div>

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
            ? "border-cyan-400 bg-cyan-500/10"
            : "border-white/15 bg-white/[0.02] hover:border-cyan-400/50 hover:bg-white/[0.04]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a"
          className="hidden"
          onChange={(e) => handleFilePick(e.target.files?.[0])}
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300">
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
              Trage piesa MP3/WAV aici sau click pentru upload
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Suportă MP3, WAV, M4A · Analiză acustică + emoțională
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
          className="rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShowLyrics((v) => !v)}
          className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left text-xs font-medium text-slate-300 transition hover:bg-white/[0.06]"
        >
          {showLyrics ? "− Ascunde versurile (opțional)" : "+ Adaugă versuri pentru acuratețe extra"}
        </button>
      </div>

      {showLyrics && (
        <textarea
          rows={3}
          value={lyrics}
          onChange={(e) => setLyrics(e.target.value)}
          placeholder="Lipește refrenul sau versurile piesei..."
          className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
        />
      )}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={isLoading || !selectedFile}
          onClick={() => onAnalyze({ file: selectedFile, title, lyrics })}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{loadingStage}</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              <span>Analizează Sonic DNA</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => onAnalyze({ demoId: "demo-noapte-alba", title: "Noapte Albă (Demo Track)" })}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15 px-5 py-3 text-sm font-semibold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          <span>Pornește Instant Demo</span>
        </button>
      </div>
    </div>
  );
}
