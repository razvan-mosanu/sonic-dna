"use client";

import React, { useMemo, useState } from "react";
import { Award } from "lucide-react";
import type { AnalyzeResponse, GraphNode, SonicDNA } from "@/types/sonic";
import { cn, formatSeconds, getNodeColor } from "@/lib/utils";

interface SonicDnaPanelProps {
  data: AnalyzeResponse;
  selectedId: string;
  onSelectCommunity: (nodeId: string) => void;
}

const DNA_AXES: Array<{ key: keyof SonicDNA; label: string }> = [
  { key: "energy", label: "Energie" },
  { key: "euphoria", label: "Euforie" },
  { key: "nostalgia", label: "Nostalgie" },
  { key: "aggression", label: "Agresiv." },
  { key: "melancholy", label: "Melancolie" },
];

function AcousticRadar({ dna }: { dna: SonicDNA }) {
  const cx = 100;
  const cy = 94;
  const maxR = 60;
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

  const polygonStr = dataPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  return (
    <svg viewBox="0 0 200 188" className="mx-auto h-40 w-full max-w-[215px]">
      {[0.33, 0.66, 1].map((ring) => {
        const ringPts = DNA_AXES.map((_, i) => getPoint(i, ring))
          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(" ");
        return (
          <polygon
            key={ring}
            points={ringPts}
            fill="none"
            stroke="rgba(244, 239, 230, 0.11)"
            strokeWidth="0.85"
          />
        );
      })}

      {DNA_AXES.map((axis, i) => {
        const edge = getPoint(i, 1);
        const lbl = getPoint(i, 1.25);
        return (
          <g key={String(axis.key)}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke="rgba(244, 239, 230, 0.10)"
              strokeWidth="0.85"
            />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#9b9387"
              fontSize="8.8"
              fontWeight="500"
            >
              {axis.label}
            </text>
          </g>
        );
      })}

      <polygon
        points={polygonStr}
        fill="rgba(255, 77, 46, 0.22)"
        stroke="#ff4d2e"
        strokeWidth="1.6"
      />
      {dataPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="2.8"
          fill="#f4efe6"
          stroke="#ff4d2e"
          strokeWidth="1.3"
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
      {/* Album Liner Notes Card */}
      <div className="studio-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#9b9387]">
          <span className="truncate text-[#ff4d2e]">
            {data.track.genre || "SONIC DNA"}
          </span>
          <span className="shrink-0">
            {data.track.bpm} BPM · {formatSeconds(data.track.duration_sec)}
          </span>
        </div>

        <h2 className="mt-2 truncate font-serif text-3xl leading-tight text-[#f4efe6]">
          {data.track.title}
        </h2>

        {data.track.mood_summary && (
          <p className="mt-2 text-xs leading-relaxed text-[#9b9387]">
            {data.track.mood_summary}
          </p>
        )}

        <div className="my-3 border-y border-[#f4efe6]/8 py-2">
          <AcousticRadar dna={data.sonic_dna} />
        </div>

        {/* Calm Hairline Analog Meters */}
        <div className="space-y-2">
          {DNA_AXES.map((axis) => {
            const val = Number(data.sonic_dna[axis.key] ?? 0);
            const pct = Math.round(Math.min(1, Math.max(0, val)) * 100);
            const isDominant = pct >= 70;
            return (
              <div
                key={String(axis.key)}
                className="flex items-center gap-3 text-[11px]"
              >
                <span className="w-16 shrink-0 text-[#9b9387]">
                  {axis.label}
                </span>
                <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#f4efe6]/10">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      isDominant ? "bg-[#ff4d2e]" : "bg-[#f4efe6]/65"
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right font-mono text-[11px] text-[#f4efe6]">
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Editorial Audience Index */}
      <div className="studio-card flex min-h-0 flex-1 flex-col rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#f4efe6]/8 pb-3">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9b9387]">
            Audiențe ({rankedNodes.length})
          </h3>
          <div className="flex gap-1 text-[11px]">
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
                  "rounded-full px-2.5 py-0.5 font-medium transition",
                  filter === val
                    ? "bg-[#f4efe6] text-[#0c0b0a]"
                    : "text-[#9b9387] hover:text-[#f4efe6]"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
          {rankedNodes.map((node: GraphNode, idx: number) => {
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
                  "w-full rounded-xl border px-3 py-2.5 text-left transition",
                  isSelected
                    ? "border-[#ff4d2e]/50 bg-[#ff4d2e]/[0.08]"
                    : "border-transparent bg-transparent hover:border-[#f4efe6]/10 hover:bg-[#f4efe6]/[0.03]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-[10px] text-[#6f685f]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="truncate text-sm font-medium text-[#f4efe6]">
                      {node.label}
                    </span>
                    {node.type === "jury" && (
                      <Award className="h-3.5 w-3.5 shrink-0 text-[#e5a93c]" />
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-xs font-semibold",
                      isSelected
                        ? "text-[#ff4d2e]"
                        : pct >= 85
                        ? "text-[#f4efe6]"
                        : "text-[#9b9387]"
                    )}
                  >
                    {pct}%
                  </span>
                </div>
                {hook && (
                  <p className="mt-1 pl-6 truncate font-mono text-[10px] text-[#8a8277]">
                    {formatSeconds(hook.start_sec)}–{formatSeconds(hook.end_sec)} ·{" "}
                    <span className="font-sans">{hook.reason}</span>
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
