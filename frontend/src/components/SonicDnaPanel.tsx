"use client";

import React, { useMemo, useState } from "react";
import { Activity, Disc3, Users, Award } from "lucide-react";
import type { AnalyzeResponse, GraphNode, SonicDNA } from "@/types/sonic";
import { cn, formatSeconds, getNodeColor } from "@/lib/utils";

interface SonicDnaPanelProps {
  data: AnalyzeResponse;
  selectedId: string;
  onSelectCommunity: (nodeId: string) => void;
}

const DNA_AXES: Array<{ key: keyof SonicDNA; label: string; color: string }> = [
  { key: "energy", label: "Energie", color: "from-cyan-400 to-blue-500" },
  { key: "euphoria", label: "Euforie", color: "from-amber-400 to-orange-500" },
  { key: "nostalgia", label: "Nostalgie", color: "from-violet-400 to-purple-500" },
  { key: "aggression", label: "Agresiv.", color: "from-rose-400 to-red-500" },
  { key: "melancholy", label: "Melancolie", color: "from-sky-400 to-indigo-500" },
];

function DnaRadarChart({ dna }: { dna: SonicDNA }) {
  const cx = 100;
  const cy = 94;
  const maxR = 62;
  const count = DNA_AXES.length;

  const getPoint = (idx: number, ratio: number) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const dataPoints = DNA_AXES.map((axis, idx) => {
    const val = Math.min(1, Math.max(0.08, Number(dna[axis.key] ?? 0.5)));
    return getPoint(idx, val);
  });

  const polygonStr = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <svg viewBox="0 0 200 188" className="mx-auto h-40 w-full max-w-[210px]">
      <defs>
        <linearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a855f7" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      {[0.33, 0.66, 1].map((ring) => {
        const ringPts = DNA_AXES.map((_, i) => getPoint(i, ring))
          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(" ");
        return (
          <polygon
            key={ring}
            points={ringPts}
            fill="none"
            stroke="rgba(148, 163, 184, 0.16)"
            strokeWidth="1"
          />
        );
      })}

      {DNA_AXES.map((axis, i) => {
        const edge = getPoint(i, 1);
        const lbl = getPoint(i, 1.24);
        return (
          <g key={String(axis.key)}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke="rgba(148, 163, 184, 0.15)"
              strokeWidth="1"
            />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#94a3b8"
              fontSize="9.5"
              fontWeight="600"
            >
              {axis.label}
            </text>
          </g>
        );
      })}

      <polygon
        points={polygonStr}
        fill="url(#radarFill)"
        stroke="#c084fc"
        strokeWidth="2"
      />
      {dataPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="3.2"
          fill="#38bdf8"
          stroke="#0b0d14"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

export function SonicDnaPanel({
  data,
  selectedId,
  onSelectCommunity,
}: SonicDnaPanelProps) {
  const [filter, setFilter] = useState<"all" | "community" | "jury">("all");

  const rankedNodes = useMemo(() => {
    return data.graph_nodes
      .filter((n) => n.type === "community" || n.type === "jury")
      .filter((n) => (filter === "all" ? true : n.type === filter))
      .sort((a, b) => b.score - a.score);
  }, [data.graph_nodes, filter]);

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Track summary + Sonic DNA Radar & Bars */}
      <div className="rounded-2xl border border-white/10 bg-[#0d111b]/95 p-4 backdrop-blur-md">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-violet-300">
              <Disc3 className="h-3.5 w-3.5 animate-spin" style={{ animationDuration: "7s" }} />
              <span>{data.track.genre || "SONIC DNA PROFILE"}</span>
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-white">
              {data.track.title}
            </h2>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <span className="rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2 py-1 font-mono text-xs font-semibold text-cyan-300">
              {data.track.bpm} BPM
            </span>
            <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs font-medium text-slate-300">
              {formatSeconds(data.track.duration_sec)}
            </span>
          </div>
        </div>

        {data.track.mood_summary && (
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            {data.track.mood_summary}
          </p>
        )}

        <div className="mt-2">
          <DnaRadarChart dna={data.sonic_dna} />
        </div>

        <div className="mt-1 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Activity className="h-3 w-3 text-cyan-400" />
            <span>Vector Emoțional</span>
          </div>
          {DNA_AXES.map((axis) => {
            const val = Number(data.sonic_dna[axis.key] ?? 0);
            const pct = Math.round(Math.min(1, Math.max(0, val)) * 100);
            return (
              <div key={String(axis.key)} className="flex items-center gap-2 text-[11px]">
                <span className="w-16 shrink-0 text-slate-400">{axis.label}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${axis.color} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right font-mono font-semibold text-slate-200">
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Micro-communities + Jury matches */}
      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-[#0d111b]/95 p-4 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Users className="h-3.5 w-3.5 text-violet-400" />
            <span>Clustere ({rankedNodes.length})</span>
          </h3>
          <div className="flex rounded-lg border border-white/10 bg-black/40 p-0.5 text-[11px]">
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

        <div className="mt-3 max-h-[400px] space-y-2 overflow-y-auto pr-1">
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
                    ? "border-violet-400/60 bg-violet-500/15 shadow-sm shadow-violet-500/10"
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
                    {formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)} · {hook.reason}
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
