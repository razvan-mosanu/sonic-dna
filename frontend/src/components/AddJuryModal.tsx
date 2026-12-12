"use client";

import React, { useState } from "react";
import { Award, Sparkles, X } from "lucide-react";
import type { SonicDNA } from "@/types/sonic";

interface AddJuryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (jury: { name: string; role: string; dna: SonicDNA; focusNote?: string }) => void;
}

const ARCHETYPES: Array<{ label: string; role: string; dna: SonicDNA; note: string }> = [
  {
    label: "🔥 Trap & Bass",
    role: "Urban / Trap A&R",
    dna: { energy: 0.94, euphoria: 0.62, nostalgia: 0.18, aggression: 0.90, melancholy: 0.14 },
    note: "Caută 808 agresiv, drop rapid și retenție mare pe Street & Car Bass",
  },
  {
    label: "⚡ Club / Festival",
    role: "Festival Promoter",
    dna: { energy: 0.95, euphoria: 0.94, nostalgia: 0.34, aggression: 0.62, melancholy: 0.18 },
    note: "Focus pe mainstage build-up, crowd-jump și energie live",
  },
  {
    label: "📱 TikTok Viral",
    role: "TikTok Strategist",
    dna: { energy: 0.82, euphoria: 0.80, nostalgia: 0.56, aggression: 0.44, melancholy: 0.28 },
    note: "Hook clar în primele 3 secunde și potențial mare de trend UGC",
  },
  {
    label: "🌙 Indie / Emotional",
    role: "Music Curator",
    dna: { energy: 0.42, euphoria: 0.32, nostalgia: 0.88, aggression: 0.12, melancholy: 0.90 },
    note: "Vibe intim, storytelling puternic și rezonanță pe Heartbreak / 35mm POV",
  },
  {
    label: "✨ Mainstream Pop",
    role: "Radio / Streaming Lead",
    dna: { energy: 0.78, euphoria: 0.86, nostalgia: 0.66, aggression: 0.22, melancholy: 0.30 },
    note: "Refren memorabil, potențial imediat de playlist & Golden Hour Reels",
  },
];

const SLIDER_KEYS: Array<{ key: keyof SonicDNA; label: string }> = [
  { key: "energy", label: "Energie" },
  { key: "euphoria", label: "Euforie" },
  { key: "nostalgia", label: "Nostalgie" },
  { key: "aggression", label: "Agresivitate" },
  { key: "melancholy", label: "Melancolie" },
];

export function AddJuryModal({ isOpen, onClose, onAdd }: AddJuryModalProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("Juriu Hackstage");
  const [focusNote, setFocusNote] = useState("");
  const [dna, setDna] = useState<SonicDNA>({
    energy: 0.82,
    euphoria: 0.78,
    nostalgia: 0.54,
    aggression: 0.46,
    melancholy: 0.26,
  });

  if (!isOpen) return null;

  const applyArchetype = (arch: (typeof ARCHETYPES)[number]) => {
    setRole(arch.role);
    setFocusNote(arch.note);
    setDna({ ...arch.dna });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd({
      name: name.trim(),
      role: role.trim(),
      dna,
      focusNote: focusNote.trim() || undefined,
    });
    setName("");
    setFocusNote("");
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-amber-400/30 bg-[#0d111b] p-5 shadow-2xl shadow-amber-950/30"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              <Award className="h-3 w-3" />
              Live Stage Feature
            </span>
            <h3 className="mt-2 text-lg font-bold text-white">
              Adaugă profil de Jurat pe Graf
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Plasează live un membru al juriului în graful Obsidian și vezi imediat
              compatibilitatea lui cu piesa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-300">
                Nume Jurat *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Andrei / Mara"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-300">
                Rol / Etichetă
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="ex. Label A&R"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>
          </div>

          {/* 1-Click Taste Presets */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-slate-400">
              Profil rapid de gust muzical (1-click):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ARCHETYPES.map((arch) => (
                <button
                  key={arch.label}
                  type="button"
                  onClick={() => applyArchetype(arch)}
                  className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/50 hover:bg-amber-500/15 hover:text-amber-100"
                >
                  {arch.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5 DNA Sliders */}
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3">
            {SLIDER_KEYS.map(({ key, label }) => {
              const pct = Math.round((dna[key] ?? 0.5) * 100);
              return (
                <div key={String(key)} className="flex items-center gap-2.5 text-xs">
                  <span className="w-20 shrink-0 text-slate-300">{label}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={pct}
                    onChange={(e) =>
                      setDna((prev) => ({
                        ...prev,
                        [key]: Number(e.target.value) / 100,
                      }))
                    }
                    className="flex-1 accent-amber-400"
                  />
                  <span className="w-9 text-right font-mono text-[11px] font-semibold text-amber-200">
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              Anulează
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Plasează pe Graf
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
