"use client";

import React, { useState } from "react";
import {
  Clapperboard,
  Copy,
  Check,
  Sparkles,
  Loader2,
  Hash,
  MessageSquareText,
} from "lucide-react";
import type { HookWindow, ViralConcept } from "@/types/sonic";
import { cn, formatSeconds } from "@/lib/utils";

interface ConceptsPanelProps {
  communityLabel: string;
  communityScore?: number;
  hook?: HookWindow;
  concepts: ViralConcept[];
  isLoading: boolean;
}

export function ConceptsPanel({
  communityLabel,
  communityScore,
  hook,
  concepts,
  isLoading,
}: ConceptsPanelProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeConcept = concepts[activeIndex] ?? concepts[0];

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be restricted in non-HTTPS contexts
    }
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#0d111b]/90 p-4 backdrop-blur-md">
      <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <Clapperboard className="h-3.5 w-3.5" />
            <span>TikTok & Reels Studio</span>
          </div>
          <h2 className="mt-1 truncate text-base font-bold text-white">
            {communityLabel}
          </h2>
          {hook && (
            <p className="mt-0.5 text-xs text-slate-400">
              Hook dedicat:{" "}
              <span className="font-mono font-semibold text-cyan-300">
                {formatSeconds(hook.start_sec)} – {formatSeconds(hook.end_sec)}
              </span>
              {typeof communityScore === "number" && (
                <span className="ml-2 text-emerald-400">
                  · {Math.round(communityScore * 100)}% match
                </span>
              )}
            </p>
          )}
        </div>
      </div>

      {/* Concept Switcher Tabs */}
      {concepts.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black/30 p-1">
          {concepts.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={cn(
                "rounded-lg px-2 py-1.5 text-xs font-semibold transition",
                idx === activeIndex
                  ? "bg-gradient-to-r from-cyan-500/30 to-violet-500/30 text-white ring-1 ring-cyan-400/40"
                  : "text-slate-400 hover:text-white"
              )}
            >
              Concept #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          <p className="text-sm font-medium text-slate-300">
            Generăm concepte virale și storyboard pentru {communityLabel}...
          </p>
        </div>
      ) : activeConcept ? (
        <div className="mt-3 flex-1 space-y-3.5 overflow-y-auto pr-1">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
              <Sparkles className="h-3 w-3" />
              {activeConcept.trend_angle}
            </span>
            <h3 className="mt-2 text-base font-bold leading-snug text-white">
              {activeConcept.title}
            </h3>
          </div>

          {/* Hook overlay */}
          <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Text pe ecran (primele 3s)
              </span>
              <button
                type="button"
                onClick={() => copyText("hook", activeConcept.hook_overlay)}
                className="inline-flex items-center gap-1 text-[11px] text-cyan-200 hover:text-white"
              >
                {copiedKey === "hook" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" /> Copiat
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 text-sm font-semibold text-white">
              „{activeConcept.hook_overlay}”
            </p>
          </div>

          {/* 15s Script */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <MessageSquareText className="h-3.5 w-3.5 text-slate-300" />
              <span>Scenariu 15 secunde</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {activeConcept.script}
            </p>
          </div>

          {/* Caption + Hashtags */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Hash className="h-3.5 w-3.5" /> Caption & Hashtags
              </span>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    "caption",
                    `${activeConcept.caption}\n\n${activeConcept.hashtags.join(" ")}`
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
              >
                {copiedKey === "caption" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" /> Copiat
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-200">{activeConcept.caption}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeConcept.hashtags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-medium text-cyan-200"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Visual Storyboard */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Storyboard Vizual (3 Cadre)
            </p>
            <div className="grid gap-2.5">
              {activeConcept.storyboard_frames.map((frame) => (
                <div
                  key={frame.frame}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/40"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={frame.image_url}
                    alt={`Frame ${frame.frame}: ${frame.description}`}
                    className="h-28 w-full object-cover"
                  />
                  <div className="px-3 py-2">
                    <p className="text-[11px] font-medium text-slate-300">
                      <span className="mr-1.5 font-bold text-cyan-300">
                        #{frame.frame}
                      </span>
                      {frame.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
          Selectează o micro-comunitate pentru a genera concepte.
        </div>
      )}
    </div>
  );
}
