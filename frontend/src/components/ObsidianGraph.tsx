"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Network,
  UserPlus,
  Award,
  Hash,
  SlidersHorizontal,
} from "lucide-react";
import type { GraphLink, GraphNode } from "@/types/sonic";
import { cn, getNodeColor } from "@/lib/utils";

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
  targetX: number;
  targetY: number;
  radius: number;
}

interface SimLink {
  source: SimNode;
  target: SimNode;
  weight: number;
  kind: "primary" | "affinity" | "tag";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function ObsidianGraph({
  nodes,
  links,
  selectedId,
  onSelectNode,
  onOpenAddJury,
  tall = false,
}: ObsidianGraphProps) {
  const [threshold, setThreshold] = useState<number>(72);
  const [showTags, setShowTags] = useState<boolean>(false);
  const [showJury, setShowJury] = useState<boolean>(true);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simNodesRef = useRef<SimNode[]>([]);
  const simLinksRef = useRef<SimLink[]>([]);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1.0 });
  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string>(selectedId);
  const thresholdRef = useRef<number>(threshold);

  selectedIdRef.current = selectedId;
  thresholdRef.current = threshold;

  const totalCommunities = useMemo(
    () => nodes.filter((n) => n.type === "community").length,
    [nodes]
  );

  // Auto-calibrate initial threshold when a new track loads so we always show a clean 5-7 node constellation
  const trackNodeLabel = useMemo(
    () => nodes.find((n) => n.type === "track")?.label ?? "",
    [nodes]
  );

  useEffect(() => {
    const scores = nodes
      .filter((n) => n.type === "community")
      .map((n) => Math.round(n.score * 100))
      .sort((a, b) => b - a);
    if (scores.length === 0) return;
    // Aim to show ~6 strongest communities cleanly by default
    const sixth = scores[Math.min(5, scores.length - 1)] ?? 70;
    const ideal = Math.max(55, Math.min(82, Math.floor(sixth / 2) * 2));
    setThreshold(ideal);
    cameraRef.current = { x: 0, y: 0, zoom: 1.0 };
  }, [trackNodeLabel, nodes.length]);

  // Filter nodes & links by threshold + toggles
  const filtered = useMemo(() => {
    const keptMain = nodes.filter((n) => {
      if (n.type === "track") return true;
      if (n.type === "tag") return false;
      if (n.type === "jury" && !showJury) return false;
      if (n.id === selectedId) return true;
      return Math.round(n.score * 100) >= threshold;
    });

    const keptIds = new Set(keptMain.map((n) => n.id));

    // Only include #tag hubs if toggled ON and linked to >= 2 currently visible communities
    const keptTags = showTags
      ? nodes.filter((n) => {
          if (n.type !== "tag") return false;
          const connectedCount = links.filter(
            (l) =>
              (l.source === n.id && keptIds.has(l.target)) ||
              (l.target === n.id && keptIds.has(l.source))
          ).length;
          return connectedCount >= 2;
        })
      : [];

    const allNodes = [...keptMain, ...keptTags];
    const allIds = new Set(allNodes.map((n) => n.id));

    const allLinks = links.filter((l) => {
      if (!allIds.has(l.source) || !allIds.has(l.target)) return false;
      if (l.kind === "tag" && !showTags) return false;
      return true;
    });

    return { nodes: allNodes, links: allLinks };
  }, [nodes, links, threshold, showTags, showJury, selectedId]);

  const visibleCommunityCount = useMemo(
    () => filtered.nodes.filter((n) => n.type === "community").length,
    [filtered.nodes]
  );

  // Position nodes cleanly on concentric Obsidian Resonance Rings (zero label overlap!)
  useEffect(() => {
    const prevMap = new Map(simNodesRef.current.map((n) => [n.id, n]));

    const track = filtered.nodes.find((n) => n.type === "track");
    const nonTrack = filtered.nodes
      .filter((n) => n.type === "community" || n.type === "jury")
      .sort((a, b) => b.score - a.score);
    const tags = filtered.nodes.filter((n) => n.type === "tag");

    // Partition into 3 crisp resonance tiers
    const tier1 = nonTrack.filter((n) => n.score >= 0.85);
    const tier2 = nonTrack.filter((n) => n.score >= 0.70 && n.score < 0.85);
    const tier3 = nonTrack.filter((n) => n.score < 0.70);

    const simNodes: SimNode[] = [];

    const placeRing = (
      items: GraphNode[],
      ringRadius: number,
      angleOffset: number
    ) => {
      items.forEach((n, idx) => {
        const angle = (idx / Math.max(1, items.length)) * Math.PI * 2 + angleOffset;
        const tx = Math.cos(angle) * ringRadius;
        const ty = Math.sin(angle) * ringRadius * 0.86; // slight ellipse fits 16:10 canvas beautifully
        const prev = prevMap.get(n.id);
        const radius =
          n.type === "jury" ? 8.5 : 6.5 + n.score * 4.2;

        simNodes.push({
          ...n,
          px: prev ? prev.px : tx * 0.88,
          py: prev ? prev.py : ty * 0.88,
          vx: prev ? prev.vx * 0.25 : 0,
          vy: prev ? prev.vy * 0.25 : 0,
          targetX: tx,
          targetY: ty,
          radius,
        });
      });
    };

    if (track) {
      const prev = prevMap.get(track.id);
      simNodes.push({
        ...track,
        px: prev ? prev.px : 0,
        py: prev ? prev.py : 0,
        vx: 0,
        vy: 0,
        targetX: 0,
        targetY: 0,
        radius: 13.5,
      });
    }

    placeRing(tier1, 108, -Math.PI / 2 + 0.25);
    placeRing(tier2, 182, -Math.PI / 2 + 0.65);
    placeRing(tier3, 248, -Math.PI / 2 + 0.1);

    // Place #tags along the outer perimeter
    tags.forEach((n, idx) => {
      const angle = (idx / Math.max(1, tags.length)) * Math.PI * 2 + 0.4;
      const r = tier3.length > 0 ? 295 : 235;
      const tx = Math.cos(angle) * r;
      const ty = Math.sin(angle) * r * 0.84;
      const prev = prevMap.get(n.id);
      simNodes.push({
        ...n,
        px: prev ? prev.px : tx,
        py: prev ? prev.py : ty,
        vx: 0,
        vy: 0,
        targetX: tx,
        targetY: ty,
        radius: 5,
      });
    });

    const nodeMap = new Map(simNodes.map((n) => [n.id, n]));
    const simLinks: SimLink[] = [];
    for (const l of filtered.links) {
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
  }, [filtered]);

  const resetView = () => {
    cameraRef.current = { x: 0, y: 0, zoom: 1.0 };
  };

  const adjustZoom = (factor: number) => {
    const cam = cameraRef.current;
    cam.zoom = Math.max(0.55, Math.min(2.2, cam.zoom * factor));
  };

  // High-DPI Obsidian Resonance Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = container.clientWidth || 640;
    let height = container.clientHeight || 440;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = container.clientWidth || 640;
      height = container.clientHeight || 440;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const getAutoScale = () => Math.min(width / 560, height / 460, 1.15);

    const screenToWorld = (sx: number, sy: number) => {
      const cam = cameraRef.current;
      const scale = cam.zoom * getAutoScale();
      return {
        x: (sx - width / 2) / scale - cam.x,
        y: (sy - height / 2) / scale - cam.y,
      };
    };

    const findNodeAt = (sx: number, sy: number): SimNode | null => {
      const { x, y } = screenToWorld(sx, sy);
      const list = simNodesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const n = list[i];
        const dx = x - n.px;
        const dy = y - n.py;
        const hitR = n.radius + 14;
        if (dx * dx + dy * dy <= hitR * hitR) return n;
      }
      return null;
    };

    let draggedNode: SimNode | null = null;
    let isPanning = false;
    let downPos = { x: 0, y: 0 };
    let lastPan = { x: 0, y: 0 };
    let didMove = false;

    const getLocal = (e: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onPointerDown = (e: PointerEvent) => {
      const pt = getLocal(e);
      downPos = pt;
      lastPan = pt;
      didMove = false;
      const hit = findNodeAt(pt.x, pt.y);
      if (hit && hit.type !== "track") {
        draggedNode = hit;
        canvas.setPointerCapture(e.pointerId);
      } else {
        isPanning = true;
        canvas.setPointerCapture(e.pointerId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const pt = getLocal(e);
      if (Math.hypot(pt.x - downPos.x, pt.y - downPos.y) > 4) didMove = true;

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
        const scale = cam.zoom * getAutoScale();
        cam.x += (pt.x - lastPan.x) / scale;
        cam.y += (pt.y - lastPan.y) / scale;
        lastPan = pt;
        canvas.style.cursor = "grabbing";
        return;
      }

      const hit = findNodeAt(pt.x, pt.y);
      hoveredIdRef.current = hit ? hit.id : null;
      canvas.style.cursor = hit && hit.type !== "track" ? "pointer" : "grab";
    };

    const onPointerUp = (e: PointerEvent) => {
      const pt = getLocal(e);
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
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = cameraRef.current;
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      cam.zoom = Math.max(0.55, Math.min(2.2, cam.zoom * factor));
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

      // Smooth spring attraction toward clean ring anchors + soft anti-overlap repulsion
      for (let i = 0; i < sNodes.length; i++) {
        const a = sNodes[i];
        if (a === draggedNode) continue;

        const springK = a.type === "track" ? 0.14 : 0.048;
        a.vx += (a.targetX - a.px) * springK;
        a.vy += (a.targetY - a.py) * springK;

        for (let j = i + 1; j < sNodes.length; j++) {
          const b = sNodes[j];
          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const dist = Math.hypot(dx, dy) || 1;
          const minGap = 72; // keeps floating pill labels well separated!
          if (dist < minGap) {
            const push = (minGap - dist) * 0.028;
            const nx = dx / dist;
            const ny = dy / dist;
            if (a.type !== "track" && a !== draggedNode) {
              a.vx -= nx * push;
              a.vy -= ny * push;
            }
            if (b.type !== "track" && b !== draggedNode) {
              b.vx += nx * push;
              b.vy += ny * push;
            }
          }
        }

        a.vx *= 0.8;
        a.vy *= 0.8;
        a.px += a.vx;
        a.py += a.vy;
      }

      // Focus neighborhood (Obsidian highlight/dim)
      const focusId = hoveredIdRef.current || selectedIdRef.current;
      const neighbors = new Set<string>();
      if (focusId) {
        neighbors.add(focusId);
        for (const l of sLinks) {
          if (l.source.id === focusId) neighbors.add(l.target.id);
          if (l.target.id === focusId) neighbors.add(l.source.id);
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep Obsidian studio backdrop
      ctx.fillStyle = "#0a0c12";
      ctx.fillRect(0, 0, width, height);

      const bgGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        8,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.6
      );
      bgGrad.addColorStop(0, "rgba(139, 92, 246, 0.10)");
      bgGrad.addColorStop(0.5, "rgba(14, 165, 233, 0.03)");
      bgGrad.addColorStop(1, "rgba(10, 12, 18, 0)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const cam = cameraRef.current;
      const scale = cam.zoom * getAutoScale();
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(cam.x, cam.y);

      // Draw crisp concentric Obsidian Resonance Rings
      const rings: Array<{ r: number; label: string; stroke: string }> = [
        { r: 108, label: "≥ 85% HERO MATCH", stroke: "rgba(52, 211, 153, 0.20)" },
        { r: 182, label: "≥ 70% STRONG FIT", stroke: "rgba(168, 85, 247, 0.16)" },
      ];
      if (thresholdRef.current < 70) {
        rings.push({
          r: 248,
          label: "< 70% EXPLORE",
          stroke: "rgba(148, 163, 184, 0.12)",
        });
      }

      for (const ring of rings) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, ring.r, ring.r * 0.86, 0, 0, Math.PI * 2);
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = ring.stroke;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = "600 8.5px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(148, 163, 184, 0.42)";
        ctx.fillText(ring.label, 0, -ring.r * 0.86 - 5);
        ctx.restore();
      }

      // Draw clean links
      for (const l of sLinks) {
        const isPrimaryFocus =
          focusId && (l.source.id === focusId || l.target.id === focusId);

        ctx.beginPath();
        ctx.moveTo(l.source.px, l.source.py);
        ctx.lineTo(l.target.px, l.target.py);

        if (isPrimaryFocus) {
          ctx.strokeStyle =
            l.kind === "tag"
              ? "rgba(148, 163, 184, 0.45)"
              : "rgba(168, 85, 247, 0.82)";
          ctx.lineWidth = l.kind === "primary" ? 2.1 : 1.3;
        } else if (focusId) {
          ctx.strokeStyle =
            l.kind === "primary"
              ? "rgba(148, 163, 184, 0.13)"
              : "rgba(148, 163, 184, 0.06)";
          ctx.lineWidth = 0.85;
        } else {
          ctx.strokeStyle =
            l.kind === "primary"
              ? "rgba(148, 163, 184, 0.25)"
              : "rgba(148, 163, 184, 0.11)";
          ctx.lineWidth = l.kind === "primary" ? 1.2 : 0.8;
        }
        ctx.stroke();

        // Smooth light pulse traveling along the focused primary link
        if (isPrimaryFocus && l.kind === "primary") {
          const p = (tick * 0.65) % 1;
          const x = l.source.px + (l.target.px - l.source.px) * p;
          const y = l.source.py + (l.target.py - l.source.py) * p;
          ctx.beginPath();
          ctx.arc(x, y, 2.8, 0, Math.PI * 2);
          ctx.fillStyle = "#38bdf8";
          ctx.fill();
        }
      }

      // Draw nodes + crisp Obsidian pill labels
      for (const n of sNodes) {
        const isSelected = n.id === selectedIdRef.current;
        const isHovered = n.id === hoveredIdRef.current;
        const emphasized = isSelected || isHovered;
        const isNeighbor = !focusId || neighbors.has(n.id);
        const alpha = emphasized || n.type === "track" || isNeighbor ? 1 : 0.28;
        const color = getNodeColor(n.id, n.type);
        const r = emphasized ? n.radius * 1.25 : n.radius;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Soft glowing aura for Track & Selected/Hovered
        if (emphasized || n.type === "track") {
          const glowR = r * (n.type === "track" ? 3.4 : 2.9);
          const halo = ctx.createRadialGradient(n.px, n.py, r * 0.3, n.px, n.py, glowR);
          halo.addColorStop(
            0,
            n.type === "track"
              ? "rgba(168, 85, 247, 0.55)"
              : n.type === "jury"
              ? "rgba(251, 191, 36, 0.45)"
              : "rgba(56, 189, 248, 0.48)"
          );
          halo.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(n.px, n.py, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Core circle
        ctx.beginPath();
        ctx.arc(n.px, n.py, r, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "#ffffff" : color;
        ctx.fill();

        if (emphasized || n.type === "track") {
          ctx.lineWidth = 2;
          ctx.strokeStyle = isSelected ? color : "#ffffff";
          ctx.stroke();
        }

        // Floating pill label below node (zero clutter, crisp readability!)
        const isTag = n.type === "tag";
        const pctStr =
          n.type !== "track" && !isTag ? ` ${Math.round(n.score * 100)}%` : "";
        const mainText = n.label;

        ctx.font = `${emphasized || n.type === "track" ? "700" : "600"} ${
          n.type === "track" ? 11.5 : isTag ? 9.5 : 10.5
        }px Inter, system-ui, sans-serif`;

        const mainW = ctx.measureText(mainText).width;
        const pctW = pctStr ? ctx.measureText(pctStr).width + 3 : 0;
        const padX = isTag ? 6 : 8;
        const pillW = mainW + pctW + padX * 2;
        const pillH = isTag ? 17 : 20;
        const pillX = n.px - pillW / 2;
        const pillY = n.py + r + 6;

        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 9);
        ctx.fillStyle = isSelected
          ? "rgba(88, 28, 135, 0.92)"
          : n.type === "track"
          ? "rgba(20, 24, 38, 0.95)"
          : "rgba(13, 17, 27, 0.88)";
        ctx.fill();

        ctx.lineWidth = emphasized ? 1.2 : 0.8;
        ctx.strokeStyle = isSelected
          ? "rgba(56, 189, 248, 0.85)"
          : n.type === "jury"
          ? "rgba(251, 191, 36, 0.45)"
          : "rgba(255, 255, 255, 0.14)";
        ctx.stroke();

        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const textY = pillY + pillH / 2 + 0.5;
        ctx.fillStyle = emphasized || n.type === "track" ? "#ffffff" : isTag ? "#94a3b8" : "#e2e8f0";
        ctx.fillText(mainText, pillX + padX, textY);

        if (pctStr) {
          ctx.fillStyle = n.score >= 0.85 ? "#34d399" : "#7dd3fc";
          ctx.fillText(pctStr, pillX + padX + mainW + 2, textY);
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
  }, [onSelectNode]);

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d14] shadow-inner shadow-black/50">
      {/* Clean, Practical Control Header (Title + Threshold + Tags/Jury) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#0f1320]/95 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Network className="h-4 w-4 text-violet-400" />
            <span className="text-xs font-bold tracking-tight text-white">
              Hartă Rezonanță
            </span>
          </div>

          {/* Live Threshold Slider */}
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-1">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-[11px] font-medium text-slate-300">Prag:</span>
            <input
              type="range"
              min={40}
              max={92}
              step={2}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              aria-label="Prag compatibilitate"
              className="w-20 accent-cyan-400 sm:w-24"
            />
            <span className="min-w-[34px] font-mono text-[11px] font-bold text-cyan-300">
              ≥{threshold}%
            </span>
            <span className="hidden border-l border-white/15 pl-2 text-[11px] text-slate-400 sm:inline">
              {visibleCommunityCount}/{totalCommunities} nișe
            </span>
          </div>
        </div>

        {/* Right Quick Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTags((v) => !v)}
            title="Afișează sau ascunde nodurile #Tag"
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition",
              showTags
                ? "border-violet-400/50 bg-violet-500/20 text-violet-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
            )}
          >
            <Hash className="h-3 w-3" />
            Tags
          </button>

          <button
            type="button"
            onClick={() => setShowJury((v) => !v)}
            title="Afișează sau ascunde profilurile de Juriu"
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition",
              showJury
                ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
            )}
          >
            <Award className="h-3 w-3" />
            Juriu
          </button>

          {onOpenAddJury && (
            <button
              type="button"
              onClick={onOpenAddJury}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/25 hover:text-white"
            >
              <UserPlus className="h-3 w-3" />
              <span>+ Jurat</span>
            </button>
          )}
        </div>
      </div>

      {/* GRAPH CANVAS */}
      <div
        className={cn(
          "relative w-full transition-all",
          tall ? "h-[520px] sm:h-[580px]" : "h-[410px] sm:h-[460px]"
        )}
      >
        <div ref={containerRef} className="h-full w-full">
          <canvas ref={canvasRef} className="block h-full w-full touch-none" />
        </div>

        {/* Subtle Bottom Legend + Zoom Controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-full border border-white/10 bg-[#121521]/85 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-md">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-purple-500" /> Piesa
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" /> Micro-comunități
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Juriu
            </span>
            <span className="hidden text-slate-500 md:inline">
              · Click pe nod pentru hook, trage pentru rearanjare
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-[#121521]/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => adjustZoom(1.16)}
              title="Zoom in"
              className="rounded-full p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(0.86)}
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
      </div>
    </div>
  );
}
