"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SlidersHorizontal,
  Search,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Box,
  Network,
  UserPlus,
  X,
} from "lucide-react";
import type { GraphLink, GraphNode } from "@/types/sonic";
import { cn, getNodeColor } from "@/lib/utils";
import { SonicGraph3D } from "@/components/SonicGraph3D";

interface ObsidianGraphProps {
  nodes: GraphNode[];
  links: GraphLink[];
  selectedId: string;
  onSelectNode: (nodeId: string) => void;
  onOpenAddJury?: () => void;
  tall?: boolean;
}

interface SimNode extends GraphNode {
  px: number;
  py: number;
  vx: number;
  vy: number;
  radius: number;
}

interface SimLink {
  source: SimNode;
  target: SimNode;
  weight: number;
  kind: "primary" | "affinity" | "tag";
}

export function ObsidianGraph({
  nodes,
  links,
  selectedId,
  onSelectNode,
  onOpenAddJury,
  tall = false,
}: ObsidianGraphProps) {
  const [viewMode, setViewMode] = useState<"obsidian" | "3d">("obsidian");
  const [showSettings, setShowSettings] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showTags, setShowTags] = useState(true);
  const [showJury, setShowJury] = useState(true);
  const [showAffinity, setShowAffinity] = useState(true);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [repelForce, setRepelForce] = useState(520);
  const [linkDist, setLinkDist] = useState(105);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simNodesRef = useRef<SimNode[]>([]);
  const simLinksRef = useRef<SimLink[]>([]);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1.05 });
  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string>(selectedId);
  const searchRef = useRef<string>(searchQuery);
  const settingsRef = useRef({ repelForce, linkDist, showAllLabels });

  selectedIdRef.current = selectedId;
  searchRef.current = searchQuery;
  settingsRef.current = { repelForce, linkDist, showAllLabels };

  const [hoveredInfo, setHoveredInfo] = useState<{
    label: string;
    score: number;
    type: GraphNode["type"];
  } | null>(null);

  // Filter nodes & links based on Obsidian toggles
  const filteredGraph = useMemo(() => {
    const allowedNodes = nodes.filter((n) => {
      if (n.type === "tag" && !showTags) return false;
      if (n.type === "jury" && !showJury) return false;
      return true;
    });
    const nodeIds = new Set(allowedNodes.map((n) => n.id));
    const allowedLinks = links.filter((l) => {
      if (!nodeIds.has(l.source) || !nodeIds.has(l.target)) return false;
      if (l.kind === "affinity" && !showAffinity) return false;
      if (l.kind === "tag" && !showTags) return false;
      return true;
    });
    return { nodes: allowedNodes, links: allowedLinks };
  }, [nodes, links, showTags, showJury, showAffinity]);

  // Build simulation nodes/links whenever filtered graph changes
  useEffect(() => {
    const prevMap = new Map(simNodesRef.current.map((n) => [n.id, n]));
    const simNodes: SimNode[] = filteredGraph.nodes.map((n) => {
      const prev = prevMap.get(n.id);
      const radius =
        n.type === "track"
          ? 12
          : n.type === "tag"
          ? 5.2
          : n.type === "jury"
          ? 7.5
          : 5.5 + n.score * 4.5;
      return {
        ...n,
        px: prev ? prev.px : n.x * 4.2,
        py: prev ? prev.py : n.y * 4.2,
        vx: prev ? prev.vx * 0.2 : 0,
        vy: prev ? prev.vy * 0.2 : 0,
        radius,
      };
    });

    const nodeMap = new Map(simNodes.map((n) => [n.id, n]));
    const simLinks: SimLink[] = [];
    for (const l of filteredGraph.links) {
      const s = nodeMap.get(l.source);
      const t = nodeMap.get(l.target);
      if (s && t) {
        simLinks.push({
          source: s,
          target: t,
          weight: l.weight,
          kind: l.kind ?? "primary",
        });
      }
    }

    simNodesRef.current = simNodes;
    simLinksRef.current = simLinks;
  }, [filteredGraph]);

  // Reset camera helper
  const resetView = () => {
    cameraRef.current = { x: 0, y: 0, zoom: 1.02 };
  };

  const adjustZoom = (factor: number) => {
    const cam = cameraRef.current;
    cam.zoom = Math.max(0.45, Math.min(2.6, cam.zoom * factor));
  };

  // Main Canvas physics & Obsidian rendering loop
  useEffect(() => {
    if (viewMode !== "obsidian") return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = container.clientWidth || 600;
    let height = container.clientHeight || 420;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = container.clientWidth || 600;
      height = container.clientHeight || 420;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Coordinate transforms
    const screenToWorld = (sx: number, sy: number) => {
      const cam = cameraRef.current;
      return {
        x: (sx - width / 2) / cam.zoom - cam.x,
        y: (sy - height / 2) / cam.zoom - cam.y,
      };
    };

    const findNodeAt = (sx: number, sy: number): SimNode | null => {
      const { x, y } = screenToWorld(sx, sy);
      const list = simNodesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const n = list[i];
        const dx = x - n.px;
        const dy = y - n.py;
        const hitR = n.radius + 7 / cameraRef.current.zoom;
        if (dx * dx + dy * dy <= hitR * hitR) {
          return n;
        }
      }
      return null;
    };

    // Pointer interaction state
    let draggedNode: SimNode | null = null;
    let isPanning = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPanPos = { x: 0, y: 0 };
    let didMove = false;

    const getLocalCoords = (e: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onPointerDown = (e: PointerEvent) => {
      const pt = getLocalCoords(e);
      pointerDownPos = pt;
      lastPanPos = pt;
      didMove = false;
      const hit = findNodeAt(pt.x, pt.y);
      if (hit) {
        draggedNode = hit;
        canvas.setPointerCapture(e.pointerId);
      } else {
        isPanning = true;
        canvas.setPointerCapture(e.pointerId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const pt = getLocalCoords(e);
      if (Math.hypot(pt.x - pointerDownPos.x, pt.y - pointerDownPos.y) > 4) {
        didMove = true;
      }

      if (draggedNode) {
        const w = screenToWorld(pt.x, pt.y);
        draggedNode.px = w.x;
        draggedNode.py = w.y;
        draggedNode.vx = 0;
        draggedNode.vy = 0;
        canvas.style.cursor = "grabbing";
        return;
      }

      if (isPanning) {
        const cam = cameraRef.current;
        cam.x += (pt.x - lastPanPos.x) / cam.zoom;
        cam.y += (pt.y - lastPanPos.y) / cam.zoom;
        lastPanPos = pt;
        canvas.style.cursor = "grabbing";
        return;
      }

      const hit = findNodeAt(pt.x, pt.y);
      hoveredIdRef.current = hit ? hit.id : null;
      canvas.style.cursor = hit ? "pointer" : "grab";
      if (hit) {
        setHoveredInfo({ label: hit.label, score: hit.score, type: hit.type });
      } else {
        setHoveredInfo(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const pt = getLocalCoords(e);
      if (!didMove) {
        const hit = findNodeAt(pt.x, pt.y);
        if (hit && hit.type !== "track") {
          onSelectNode(hit.id);
        }
      }
      draggedNode = null;
      isPanning = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      canvas.style.cursor = hoveredIdRef.current ? "pointer" : "grab";
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const pt = getLocalCoords(e);
      const cam = cameraRef.current;
      const before = screenToWorld(pt.x, pt.y);
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      cam.zoom = Math.max(0.42, Math.min(2.8, cam.zoom * factor));
      const after = screenToWorld(pt.x, pt.y);
      cam.x += after.x - before.x;
      cam.y += after.y - before.y;
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    let animId = 0;
    let tick = 0;

    const render = () => {
      tick += 0.016;
      const sNodes = simNodesRef.current;
      const sLinks = simLinksRef.current;
      const { repelForce: repel, linkDist: targetDist, showAllLabels: allLabels } =
        settingsRef.current;

      // 1. Obsidian-like soft force-directed physics step
      for (let i = 0; i < sNodes.length; i++) {
        const a = sNodes[i];
        // Gentle center gravity
        const gravity = a.type === "track" ? 0.045 : 0.008;
        a.vx += -a.px * gravity;
        a.vy += -a.py * gravity;

        // Node repulsion
        for (let j = i + 1; j < sNodes.length; j++) {
          const b = sNodes[j];
          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const distSq = dx * dx + dy * dy + 24;
          const dist = Math.sqrt(distSq);
          const force = repel / distSq;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      // Spring links
      for (const l of sLinks) {
        const dx = l.target.px - l.source.px;
        const dy = l.target.py - l.source.py;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const desired =
          l.kind === "primary"
            ? targetDist * (1.28 - l.weight * 0.55)
            : l.kind === "affinity"
            ? targetDist * 0.82
            : targetDist * 0.92;
        const k = l.kind === "primary" ? 0.022 : 0.014;
        const f = (dist - desired) * k;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        l.source.vx += fx;
        l.source.vy += fy;
        l.target.vx -= fx;
        l.target.vy -= fy;
      }

      // Integrate velocities with smooth damping
      for (const n of sNodes) {
        if (n === draggedNode) continue;
        n.vx *= 0.84;
        n.vy *= 0.84;
        n.px += n.vx;
        n.py += n.vy;
      }

      // 2. Focus / Neighborhood resolution (signature Obsidian dimming)
      const activeFocusId = hoveredIdRef.current || selectedIdRef.current;
      const query = searchRef.current.trim().toLowerCase();
      const neighbors = new Set<string>();
      if (activeFocusId) {
        neighbors.add(activeFocusId);
        for (const l of sLinks) {
          if (l.source.id === activeFocusId) neighbors.add(l.target.id);
          if (l.target.id === activeFocusId) neighbors.add(l.source.id);
        }
      }

      // 3. Draw background
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = "#0b0d14";
      ctx.fillRect(0, 0, width, height);

      // Subtle Obsidian radial glow in center
      const bgGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        10,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.65
      );
      bgGrad.addColorStop(0, "rgba(139, 92, 246, 0.08)");
      bgGrad.addColorStop(0.55, "rgba(14, 165, 233, 0.03)");
      bgGrad.addColorStop(1, "rgba(11, 13, 20, 0)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle Obsidian dot matrix background
      const cam = cameraRef.current;
      const gridSpacing = 28 * cam.zoom;
      if (gridSpacing >= 12) {
        ctx.fillStyle = "rgba(148, 163, 184, 0.08)";
        const offsetX = ((width / 2 + cam.x * cam.zoom) % gridSpacing + gridSpacing) % gridSpacing;
        const offsetY = ((height / 2 + cam.y * cam.zoom) % gridSpacing + gridSpacing) % gridSpacing;
        for (let gx = offsetX; gx < width; gx += gridSpacing) {
          for (let gy = offsetY; gy < height; gy += gridSpacing) {
            ctx.fillRect(gx, gy, 1, 1);
          }
        }
      }

      // Apply camera transform
      ctx.translate(width / 2, height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(cam.x, cam.y);

      // 4. Draw links
      for (const l of sLinks) {
        const isDirect =
          activeFocusId &&
          (l.source.id === activeFocusId || l.target.id === activeFocusId);
        const matchesSearch =
          !query ||
          l.source.label.toLowerCase().includes(query) ||
          l.target.label.toLowerCase().includes(query);

        ctx.beginPath();
        ctx.moveTo(l.source.px, l.source.py);
        ctx.lineTo(l.target.px, l.target.py);

        if (isDirect) {
          const edgeColor =
            l.kind === "tag"
              ? "rgba(167, 139, 250, 0.65)"
              : "rgba(168, 85, 247, 0.85)";
          ctx.strokeStyle = edgeColor;
          ctx.lineWidth = (l.kind === "primary" ? 1.8 : 1.3) / Math.sqrt(cam.zoom);
        } else if (activeFocusId) {
          ctx.strokeStyle = "rgba(148, 163, 184, 0.07)";
          ctx.lineWidth = 0.7 / Math.sqrt(cam.zoom);
        } else {
          ctx.strokeStyle = matchesSearch
            ? l.kind === "primary"
              ? "rgba(148, 163, 184, 0.24)"
              : "rgba(148, 163, 184, 0.14)"
            : "rgba(148, 163, 184, 0.05)";
          ctx.lineWidth = 0.9 / Math.sqrt(cam.zoom);
        }
        ctx.stroke();

        // Subtle traveling energy pulse along active highlighted edges
        if (isDirect) {
          const pulseT = (tick * 0.55 + (l.weight * 3.1)) % 1;
          const px = l.source.px + (l.target.px - l.source.px) * pulseT;
          const py = l.source.py + (l.target.py - l.source.py) * pulseT;
          ctx.beginPath();
          ctx.arc(px, py, 2.2 / Math.sqrt(cam.zoom), 0, Math.PI * 2);
          ctx.fillStyle = "#38bdf8";
          ctx.fill();
        }
      }

      // 5. Draw nodes & Obsidian labels
      for (const n of sNodes) {
        const isSelected = n.id === selectedIdRef.current;
        const isHovered = n.id === hoveredIdRef.current;
        const isNeighbor = !activeFocusId || neighbors.has(n.id);
        const searchHit = !query || n.label.toLowerCase().includes(query);
        const emphasized = isSelected || isHovered;
        const alpha =
          emphasized || (isNeighbor && searchHit)
            ? 1
            : query && searchHit
            ? 0.9
            : 0.16;

        const baseColor = getNodeColor(n.id, n.type);
        const r = emphasized ? n.radius * 1.28 : n.radius;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Outer soft glow for track / selected / hovered
        if (emphasized || n.type === "track") {
          const glowR = r * (n.type === "track" ? 3.2 : 2.8);
          const halo = ctx.createRadialGradient(n.px, n.py, r * 0.4, n.px, n.py, glowR);
          halo.addColorStop(0, n.type === "track" ? "rgba(168, 85, 247, 0.5)" : "rgba(56, 189, 248, 0.45)");
          halo.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(n.px, n.py, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Node circle
        ctx.beginPath();
        ctx.arc(n.px, n.py, r, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "#e9d5ff" : baseColor;
        ctx.fill();

        // Crisp Obsidian border ring on selected/hovered/track
        if (emphasized || n.type === "track") {
          ctx.lineWidth = 2 / Math.sqrt(cam.zoom);
          ctx.strokeStyle = isSelected ? "#a855f7" : "#ffffff";
          ctx.stroke();
        }

        // Floating Obsidian label directly below node
        const showLabel =
          allLabels ||
          emphasized ||
          n.type === "track" ||
          (isNeighbor && (n.score >= 0.65 || cam.zoom >= 0.95)) ||
          (query.length > 0 && searchHit);

        if (showLabel) {
          const fontSize = Math.max(
            9,
            (emphasized || n.type === "track" ? 12 : n.type === "tag" ? 10 : 10.8) /
              Math.pow(cam.zoom, 0.35)
          );
          ctx.font = `${emphasized || n.type === "track" ? "600" : "500"} ${fontSize}px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";

          const labelText =
            emphasized && n.type !== "track" && n.type !== "tag"
              ? `${n.label} (${Math.round(n.score * 100)}%)`
              : n.label;

          // Subtle dark text halo for crisp readability over edges
          ctx.lineWidth = 3 / Math.sqrt(cam.zoom);
          ctx.strokeStyle = "rgba(11, 13, 20, 0.9)";
          ctx.strokeText(labelText, n.px, n.py + r + 5);

          ctx.fillStyle = emphasized
            ? "#ffffff"
            : n.type === "tag"
            ? "#94a3b8"
            : "#cbd5e1";
          ctx.fillText(labelText, n.px, n.py + r + 5);
        }

        ctx.restore();
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [viewMode, onSelectNode]);

  if (viewMode === "3d") {
    return (
      <div className="relative">
        <div className="absolute right-32 top-3 z-20 flex rounded-full border border-white/10 bg-[#0d111b]/90 p-0.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setViewMode("obsidian")}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            <Network className="h-3 w-3" /> Obsidian 2D
          </button>
          <button
            type="button"
            onClick={() => setViewMode("3d")}
            className="inline-flex items-center gap-1 rounded-full bg-violet-500/30 px-2.5 py-1 text-[11px] font-semibold text-violet-100"
          >
            <Box className="h-3 w-3" /> 3D
          </button>
        </div>
        <SonicGraph3D
          nodes={filteredGraph.nodes}
          links={filteredGraph.links}
          selectedId={selectedId}
          onSelectNode={onSelectNode}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d14] shadow-inner shadow-black/60 transition-all",
        tall ? "h-[520px] sm:h-[600px]" : "h-[430px] sm:h-[500px]"
      )}
    >
      {/* Top Floating Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#121521]/90 px-3 py-1.5 backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-violet-400 shadow-[0_0_8px_#a855f7]" />
          <span className="text-xs font-semibold text-white">
            Sonic DNA Graph
          </span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            · Trage noduri, scroll zoom, click pentru hook
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {onOpenAddJury && (
            <button
              type="button"
              onClick={onOpenAddJury}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-md transition hover:bg-amber-500/25 hover:text-amber-100"
            >
              <UserPlus className="h-3 w-3" />
              <span>+ Jurat</span>
            </button>
          )}

          {/* 2D Obsidian / 3D Switch */}
          <div className="flex rounded-full border border-white/10 bg-[#121521]/90 p-0.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewMode("obsidian")}
              className="inline-flex items-center gap-1 rounded-full bg-violet-500/30 px-2.5 py-1 text-[11px] font-semibold text-violet-100"
            >
              <Network className="h-3 w-3" /> Obsidian
            </button>
            <button
              type="button"
              onClick={() => setViewMode("3d")}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-400 hover:text-white"
            >
              <Box className="h-3 w-3" /> 3D
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            title="Graph Settings (Obsidian)"
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-full border backdrop-blur-md transition",
              showSettings
                ? "border-violet-400/60 bg-violet-500/25 text-violet-100"
                : "border-white/10 bg-[#121521]/90 text-slate-300 hover:text-white"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Obsidian-style Floating Graph Settings Panel */}
      {showSettings && (
        <div className="absolute right-3 top-12 z-20 w-64 rounded-2xl border border-white/15 bg-[#121521]/95 p-3.5 text-xs shadow-2xl backdrop-blur-xl">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-semibold text-white">Graph Settings</span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrează noduri / #tags..."
              className="w-full rounded-lg border border-white/10 bg-black/40 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none"
            />
          </div>

          <div className="space-y-2 border-b border-white/10 pb-3">
            {[
              ["Afișează #Tag Hubs", showTags, setShowTags],
              ["Afișează Profiluri Juriu", showJury, setShowJury],
              ["Conexiuni între nișe", showAffinity, setShowAffinity],
              ["Toate etichetele vizibile", showAllLabels, setShowAllLabels],
            ].map(([label, val, setter]) => (
              <label
                key={label as string}
                className="flex cursor-pointer items-center justify-between text-slate-300"
              >
                <span>{label as string}</span>
                <input
                  type="checkbox"
                  checked={val as boolean}
                  onChange={(e) =>
                    (setter as React.Dispatch<React.SetStateAction<boolean>>)(
                      e.target.checked
                    )
                  }
                  className="accent-violet-500"
                />
              </label>
            ))}
          </div>

          <div className="mt-3 space-y-2.5">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Repel force</span>
                <span className="font-mono text-slate-200">{repelForce}</span>
              </div>
              <input
                type="range"
                min={200}
                max={1000}
                step={20}
                value={repelForce}
                onChange={(e) => setRepelForce(Number(e.target.value))}
                className="mt-1 w-full accent-violet-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Link distance</span>
                <span className="font-mono text-slate-200">{linkDist}px</span>
              </div>
              <input
                type="range"
                min={65}
                max={175}
                step={5}
                value={linkDist}
                onChange={(e) => setLinkDist(Number(e.target.value))}
                className="mt-1 w-full accent-violet-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* Bottom Legend + Zoom Controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-full border border-white/10 bg-[#121521]/85 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-md">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-purple-500" /> Piesa
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> Nișe
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Juriu
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-500" /> #Tags
          </span>
          {hoveredInfo && (
            <span className="hidden border-l border-white/15 pl-2.5 font-medium text-cyan-200 md:inline">
              {hoveredInfo.label}
              {hoveredInfo.type !== "track" && hoveredInfo.type !== "tag"
                ? ` · ${Math.round(hoveredInfo.score * 100)}%`
                : ""}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-[#121521]/90 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => adjustZoom(1.18)}
            title="Zoom in"
            className="rounded-full p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(0.84)}
            title="Zoom out"
            className="rounded-full p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            title="Reset view"
            className="rounded-full p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="h-full w-full">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      </div>
    </div>
  );
}
