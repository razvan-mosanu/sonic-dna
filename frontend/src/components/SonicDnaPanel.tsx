"use client";

import React, { useMemo, useState } from "react";
import { Activity, Disc3, Users, Award } from "lucide-react";
import type { AnalyzeResponse, GraphNode } from "@/types/sonic";
import { cn, formatSeconds, getNodeColor } from "@/lib/utils";

interface SonicDnaPanelProps {
  data: AnalyzeResponse;
  selectedId: string;
  onSelectCommunity: (nodeId: string) => void;
}

const DNA_LABELS: Record<string, { label: string; color: string }> = {
  energy: { label: "Energie", color: "from-cyan-400 to-blue-500" },
  euphoria: { label: "Euforie", color: "from-amber-400 to-orange-500" },
  nostalgia: { label: "Nostalgie", color: "from-violet-400 to-purple-500" },
  aggression: { label: "Agresivitate", color: "from-rose-400 to-red-500" },
  melancholy: { label: "Melancolie", color: "from-sky-400 to-indigo-500" },
};

export function SonicDnaPanel({
  data,
  selectedId,
  onSelectCommunity,
}: SonicDnaPanelProps) {
  const [filter, setFilter] = useState<"all" | "community" | "jury">("all");

  const rankedNodes = useMemo(() => {
    return data.graph_nodes
      .filter((n) => n.type !== "track")
      .filter((n) => (filter === "all" ? true : n.type === filter))
      .sort((a, b) => b.score - a.score);
  }, [data.graph_nodes, filter]);

  const dnaEntries = Object.entries(data.sonic_dna);

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Track summary + Sonic DNA */}
      <div className="rounded-2xl border border-white/10 bg-[#0d111b]/90 p-4 backdrop-blur-md">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
              <Disc3 className="h-3.5 w-3.5 animate-spin" style={{ animationDuration: "6s" }} />
              <span>PIESA ANALIZATĂ</span>
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-white">
              {data.track.title}
            </h2>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs font-semibold text-cyan-300">
              {data.track.bpm} BPM
            </span>
            <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs font-medium text-slate-300">
              {formatSeconds(data.track.duration_sec)}
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Activity className="h-3.5 w-3.5 text-cyan-400" />
            <span>Amprentă Sonic DNA</span>
          </div>
          {dnaEntries.map(([key, value]) => {
            const meta = DNA_LABELS[key] ?? {
              label: key,
              color: "from-cyan-400 to-violet-500",
            };
            const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
            return (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="capitalize text-slate-300">{meta.label}</span>
                  <span className="font-mono font-semibold text-white">{pct}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${meta.color} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Micro-communities + Jury matches */}
      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-[#0d111b]/90 p-4 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Users className="h-3.5 w-3.5 text-violet-400" />
            <span>Clustere Compatibile</span>
          </h3>
          <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5 text-[11px]">
            {(
              [
                ["all", "Toate"],
                ["community", "Nișe"],
                ["jury", "Juriu"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={cn(
                  "rounded-md px-2 py-0.5 font-medium transition",
                  filter === val
                    ? "bg-white/15 text-white"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {rankedNodes.map((node: GraphNode) => {
            const isSelected = node.id === selectedId;
            const pct = Math.round(node.score * 100);
            const hook = data.hooks_by_community[node.id];
            const dotColor = getNodeColor(node.id, node.type);

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectCommunity(node.id)}
                className={cn(
                  "w-full rounded-xl border p-2.5 text-left transition",
                  isSelected
                    ? "border-cyan-400/60 bg-cyan-500/15 shadow-sm shadow-cyan-500/10"
                    : "border-white/5 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="truncate text-sm font-semibold text-white">
                      {node.label}
                    </span>
                    {node.type === "jury" && (
                      <Award className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-1.5 py-0.5 font-mono text-xs font-bold",
                      pct >= 85
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/10 text-slate-300"
                    )}
                  >
                    {pct}%
                  </span>
                </div>
                {hook && (
                  <p className="mt-1 truncate text-[11px] text-slate-400">
                    Hook {formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)} · {hook.reason}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
