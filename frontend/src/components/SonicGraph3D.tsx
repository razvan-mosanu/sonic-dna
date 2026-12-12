"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { RotateCcw, Orbit } from "lucide-react";
import type { GraphLink, GraphNode } from "@/types/sonic";
import { getNodeColor } from "@/lib/utils";

const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-slate-400">
      Inițializare graf 3D Sonic DNA...
    </div>
  ),
});

interface SonicGraph3DProps {
  nodes: GraphNode[];
  links: GraphLink[];
  selectedId: string;
  onSelectNode: (nodeId: string) => void;
}

interface ForceNode extends GraphNode {
  fx?: number;
  fy?: number;
  fz?: number;
}

export function SonicGraph3D({
  nodes,
  links,
  selectedId,
  onSelectNode,
}: SonicGraph3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fgRef = useRef<any>(null);
  const [size, setSize] = useState({ width: 520, height: 340 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const graphData = useMemo(() => {
    const scale = 3.2;
    const preparedNodes: ForceNode[] = nodes.map((n) => ({
      ...n,
      x: n.x * scale,
      y: n.y * scale,
      z: n.z * scale,
      fx: n.x * scale,
      fy: n.y * scale,
      fz: n.z * scale,
    }));
    const preparedLinks = links.map((l) => ({ ...l }));
    return { nodes: preparedNodes, links: preparedLinks };
  }, [nodes, links]);

  const resetCamera = () => {
    fgRef.current?.cameraPosition(
      { x: 0, y: 20, z: 145 },
      { x: 0, y: 0, z: 0 },
      700
    );
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      resetCamera();
    }, 350);
    return () => clearTimeout(timer);
  }, [nodes]);

  return (
    <div className="relative flex h-[410px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d14] sm:h-[460px]">
      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-3">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#0d111b]/85 px-3 py-1 backdrop-blur-md">
          <Orbit className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-xs font-semibold text-white">
            Harta 3D Sonic DNA
          </span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            · Click pe un nod pentru hook
          </span>
        </div>

        <button
          type="button"
          onClick={resetCamera}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0d111b]/85 px-3 py-1 text-[11px] font-medium text-slate-300 backdrop-blur-md transition hover:border-cyan-400/40 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Reset cameră
        </button>
      </div>

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-3 left-4 z-10 flex flex-wrap gap-3 rounded-full border border-white/10 bg-[#0d111b]/85 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-md">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Piesa
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-400" /> Micro-comunități
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Profiluri Juriu
        </span>
      </div>

      <div ref={containerRef} className="h-full w-full">
        <ForceGraph3D
          ref={fgRef}
          width={size.width}
          height={size.height}
          graphData={graphData}
          backgroundColor="#070a14"
          cooldownTicks={0}
          enableNodeDrag={false}
          nodeLabel={(node) => {
            const gNode = node as ForceNode;
            if (gNode.type === "track") return `🎵 ${gNode.label}`;
            return `${gNode.label} · ${Math.round(gNode.score * 100)}% compatibilitate`;
          }}
          nodeVal={(node) => {
            const gNode = node as ForceNode;
            if (gNode.type === "track") return 14;
            if (gNode.id === selectedId) return 11;
            return Math.max(4, gNode.score * 8);
          }}
          nodeColor={(node) => {
            const gNode = node as ForceNode;
            if (gNode.id === selectedId) return "#ffffff";
            return getNodeColor(gNode.id, gNode.type);
          }}
          linkColor={(link) => {
            const target =
              typeof link.target === "object"
                ? (link.target as ForceNode).id
                : String(link.target);
            return target === selectedId
              ? "rgba(56, 189, 248, 0.85)"
              : "rgba(148, 163, 184, 0.22)";
          }}
          linkWidth={(link) => {
            const target =
              typeof link.target === "object"
                ? (link.target as ForceNode).id
                : String(link.target);
            return target === selectedId ? 2.4 : 0.8;
          }}
          linkDirectionalParticles={(link) => {
            const target =
              typeof link.target === "object"
                ? (link.target as ForceNode).id
                : String(link.target);
            return target === selectedId ? 3 : 0;
          }}
          linkDirectionalParticleWidth={2.2}
          linkDirectionalParticleColor={() => "#38bdf8"}
          onNodeClick={(node) => {
            const gNode = node as ForceNode;
            if (gNode.type !== "track") {
              onSelectNode(gNode.id);
            }
          }}
        />
      </div>
    </div>
  );
}
