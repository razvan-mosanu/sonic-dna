"use client";

import React, { useState } from "react";
import { Award, X } from "lucide-react";
import type { SonicDNA } from "@/types/sonic";

interface AddJuryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (jury: { name: string; role: string; dna: SonicDNA; focusNote?: string }) => void;
}

const ARCHETYPES: Array<{ label: string; role: string; dna: SonicDNA; note: string }> = [
  {
    label: "Trap & Bass",
    role: "Urban / Trap A&R",
    dna: { energy: 0.94, euphoria: 0.62, nostalgia: 0.18, aggression: 0.90, melancholy: 0.14 },
    note: "Caută 808 agresiv, drop rapid și retenție mare pe Street & Car Bass",
  },
  {
    label: "Club / Festival",
    role: "Festival Promoter",
    dna: { energy: 0.95, euphoria: 0.94, nostalgia: 0.34, aggression: 0.62, melancholy: 0.18 },
    note: "Focus pe mainstage build-up, crowd-jump și energie live",
  },
  {
    label: "TikTok Viral",
    role: "TikTok Strategist",
    dna: { energy: 0.82, euphoria: 0.80, nostalgia: 0.56, aggression: 0.44, melancholy: 0.28 },
    note: "Hook clar în primele 3 secunde și potențial mare de trend UGC",
  },
  {
    label: "Indie / Intim",
    role: "Music Curator",
    dna: { energy: 0.42, euphoria: 0.32, nostalgia: 0.88, aggression: 0.12, melancholy: 0.90 },
    note: "Vibe intim, storytelling puternic și rezonanță pe Heartbreak / 35mm POV",
  },
  {
    label: "Mainstream Pop",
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0b0a]/85 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#e5a93c]/25 bg-[#141311] p-5 shadow-2xl shadow-black/70"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#e5a93c]">
              <Award className="h-3 w-3" />
              Live Stage · Juriu
            </span>
            <h3 className="mt-1.5 font-serif text-2xl leading-tight text-[#f4efe6]">
              Adaugă Jurat pe Hartă
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#9b9387]">
              Plasează live un membru al juriului pe harta de rezonanță și vezi
              imediat potrivirea cu piesa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9b9387] transition hover:bg-[#1b1916] hover:text-[#f4efe6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="font-mono text-[10px] uppercase tracking-wider text-[#9b9387]">
                Nume Jurat *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Andrei / Mara"
                className="mt-1 w-full rounded-lg border border-[#f4efe6]/12 bg-[#0c0b0a] px-3 py-2 text-xs text-[#f4efe6] placeholder:text-[#756e64] focus:border-[#e5a93c] focus:outline-none"
              />
            </div>
            <div>
              <label className="font-mono text-[10px] uppercase tracking-wider text-[#9b9387]">
                Rol / Etichetă
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="ex. Label A&R"
                className="mt-1 w-full rounded-lg border border-[#f4efe6]/12 bg-[#0c0b0a] px-3 py-2 text-xs text-[#f4efe6] placeholder:text-[#756e64] focus:border-[#e5a93c] focus:outline-none"
              />
            </div>
          </div>

          {/* 1-Click Taste Presets */}
          <div>
            <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#756e64]">
              Preset gust muzical
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ARCHETYPES.map((arch) => (
                <button
                  key={arch.label}
                  type="button"
                  onClick={() => applyArchetype(arch)}
                  className="rounded-md border border-[#f4efe6]/10 bg-[#1b1916] px-2.5 py-1 text-[11px] font-medium text-[#d6cfc3] transition hover:border-[#e5a93c]/60 hover:text-[#f4efe6]"
                >
                  {arch.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5 DNA Sliders */}
          <div className="space-y-2.5 rounded-xl border border-[#f4efe6]/[0.08] bg-[#0e0d0b] p-3.5">
            {SLIDER_KEYS.map(({ key, label }) => {
              const pct = Math.round((dna[key] ?? 0.5) * 100);
              return (
                <div key={String(key)} className="flex items-center gap-3 text-xs">
                  <span className="w-20 shrink-0 text-[#b8b0a4]">{label}</span>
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
                    className="flex-1 accent-[#e5a93c]"
                  />
                  <span className="w-9 text-right font-mono text-[11px] text-[#e5a93c]">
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
              className="rounded-lg border border-[#f4efe6]/12 px-4 py-2 text-xs font-medium text-[#9b9387] transition hover:border-[#f4efe6]/25 hover:text-[#f4efe6]"
            >
              Anulează
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e5a93c] px-4 py-2 text-xs font-semibold text-[#0c0b0a] transition hover:bg-[#efc05c] disabled:opacity-40"
            >
              Plasează pe Hartă
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
