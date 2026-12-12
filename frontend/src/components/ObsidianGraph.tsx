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
  Sparkles,
  CircleDot,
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
  const [layoutMode, setLayoutMode] = useState<"force" | "rings">("force");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simNodesRef = useRef<SimNode[]>([]);
  const simLinksRef = useRef<SimLink[]>([]);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1.0 });
  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string>(selectedId);
  const thresholdRef = useRef<number>(threshold);
  const layoutModeRef = useRef<"force" | "rings">(layoutMode);

  selectedIdRef.current = selectedId;
  thresholdRef.current = threshold;
  layoutModeRef.current = layoutMode;

  const totalCommunities = useMemo(
    () => nodes.filter((n) => n.type === "community").length,
    [nodes]
  );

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
    const sixth = scores[Math.min(5, scores.length - 1)] ?? 70;
    const ideal = Math.max(55, Math.min(82, Math.floor(sixth / 2) * 2));
    setThreshold(ideal);
    cameraRef.current = { x: 0, y: 0, zoom: 1.0 };
  }, [trackNodeLabel, nodes.length]);

  const filtered = useMemo(() => {
    const keptMain = nodes.filter((n) => {
      if (n.type === "track") return true;
      if (n.type === "tag") return false;
      if (n.type === "jury" && !showJury) return false;
      if (n.id === selectedId) return true;
      return Math.round(n.score * 100) >= threshold;
    });

    const keptIds = new Set(keptMain.map((n) => n.id));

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

  useEffect(() => {
    const prevMap = new Map(simNodesRef.current.map((n) => [n.id, n]));

    const track = filtered.nodes.find((n) => n.type === "track");
    const nonTrack = filtered.nodes
      .filter((n) => n.type === "community" || n.type === "jury")
      .sort((a, b) => b.score - a.score);
    const tags = filtered.nodes.filter((n) => n.type === "tag");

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
        const ty = Math.sin(angle) * ringRadius * 0.86;
        const prev = prevMap.get(n.id);
        const radius = n.type === "jury" ? 8.5 : 6.5 + n.score * 4.2;

        simNodes.push({
          ...n,
          px: prev ? prev.px : tx * 0.42 + Math.cos(angle * 3.1) * 18,
          py: prev ? prev.py : ty * 0.42 + Math.sin(angle * 2.7) * 18,
          vx: prev ? prev.vx * 0.3 : Math.cos(angle) * 2.2,
          vy: prev ? prev.vy * 0.3 : Math.sin(angle) * 2.2,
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

  const untangleGraph = () => {
    setLayoutMode("force");
    cameraRef.current = { x: 0, y: 0, zoom: 1.0 };
    const list = simNodesRef.current;
    list.forEach((n, idx) => {
      if (n.type === "track") {
        n.px = 0;
        n.py = 0;
        n.vx = 0;
        n.vy = 0;
        return;
      }
      const angle = (idx / Math.max(1, list.length)) * Math.PI * 2 + Math.random() * 0.6;
      const dist = 48 + Math.random() * 65;
      n.px = Math.cos(angle) * dist;
      n.py = Math.sin(angle) * dist;
      n.vx = Math.cos(angle) * 3.5;
      n.vy = Math.sin(angle) * 3.5;
    });
  };

  const adjustZoom = (factor: number) => {
    const cam = cameraRef.current;
    cam.zoom = Math.max(0.55, Math.min(2.2, cam.zoom * factor));
  };

  // High-DPI Acoustic Polar & Spring-Electrical Canvas Loop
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

    const getAutoScale = () => Math.min(width / 500, height / 430, 1.15);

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
        const hitR = n.radius + 18;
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
      if (hit && (layoutModeRef.current === "force" || hit.type !== "track")) {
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
      canvas.style.cursor =
        hit && (hit.type !== "track" || layoutModeRef.current === "force")
          ? "pointer"
          : "grab";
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
      const isForceMode = layoutModeRef.current === "force";

      if (isForceMode) {
        // CS Academy-style spring-electrical force simulation:
        // 1. All-pairs Coulomb repulsion + soft label clearance barrier
        for (let i = 0; i < sNodes.length; i++) {
          const a = sNodes[i];
          for (let j = i + 1; j < sNodes.length; j++) {
            const b = sNodes[j];
            let dx = b.px - a.px;
            let dy = b.py - a.py;
            let distSq = dx * dx + dy * dy;
            if (distSq < 1) {
              dx = Math.cos(i * 2.1 + j) * 1.5;
              dy = Math.sin(i * 2.1 + j) * 1.5;
              distSq = dx * dx + dy * dy;
            }
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;

            const repelK = a.type === "tag" || b.type === "tag" ? 2800 : 6200;
            let force = Math.min(8.5, repelK / Math.max(distSq, 140));

            const minGap = a.type === "tag" || b.type === "tag" ? 62 : 84;
            if (dist < minGap) {
              force += (minGap - dist) * 0.045;
            }

            if (a !== draggedNode) {
              const massA = a.type === "track" ? 0.35 : 1.0;
              a.vx -= nx * force * massA;
              a.vy -= ny * force * massA;
            }
            if (b !== draggedNode) {
              const massB = b.type === "track" ? 0.35 : 1.0;
              b.vx += nx * force * massB;
              b.vy += ny * force * massB;
            }
          }
        }

        // 2. Hooke's Law weighted spring edges
        for (const l of sLinks) {
          const a = l.source;
          const b = l.target;
          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = dx / dist;
          const ny = dy / dist;

          const w = Math.max(0.3, Math.min(0.99, l.weight));
          let restLen = 140;
          let stiffness = 0.018;

          if (l.kind === "primary") {
            restLen = 90 + (1 - w) * 265;
            stiffness = 0.012 + w * w * 0.042;
          } else if (l.kind === "affinity") {
            restLen = 110 + (1 - w) * 90;
            stiffness = 0.008 + w * 0.016;
          } else {
            restLen = 138;
            stiffness = 0.012;
          }

          const displacement = dist - restLen;
          const springForce = Math.max(-7.5, Math.min(7.5, displacement * stiffness));

          if (a !== draggedNode) {
            const pullA = a.type === "track" ? 0.22 : 1.0;
            a.vx += nx * springForce * pullA;
            a.vy += ny * springForce * pullA;
          }
          if (b !== draggedNode) {
            const pullB = b.type === "track" ? 0.22 : 1.0;
            b.vx -= nx * springForce * pullB;
            b.vy -= ny * springForce * pullB;
          }
        }

        // 3. Gentle centering gravity + smooth damping + velocity cap
        for (const n of sNodes) {
          if (n === draggedNode) continue;
          const gravity = n.type === "track" ? 0.032 : 0.0028;
          n.vx += -n.px * gravity;
          n.vy += -n.py * gravity;

          n.vx *= 0.84;
          n.vy *= 0.84;

          const speed = Math.hypot(n.vx, n.vy);
          if (speed > 15) {
            n.vx = (n.vx / speed) * 15;
            n.vy = (n.vy / speed) * 15;
          }
          n.px += n.vx;
          n.py += n.vy;
        }
      } else {
        // Concentric Resonance Rings mode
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
            const minGap = 72;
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
      }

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

      // Warm matte vinyl-obsidian canvas
      ctx.fillStyle = "#0e0d0b";
      ctx.fillRect(0, 0, width, height);

      const bgGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        8,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.62
      );
      bgGrad.addColorStop(0, "rgba(255, 77, 46, 0.07)");
      bgGrad.addColorStop(0.55, "rgba(229, 169, 60, 0.025)");
      bgGrad.addColorStop(1, "rgba(14, 13, 11, 0)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const cam = cameraRef.current;
      const scale = cam.zoom * getAutoScale();
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(cam.x, cam.y);

      // Subtle architectural crosshairs
      ctx.save();
      ctx.strokeStyle = "rgba(244, 239, 230, 0.045)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-270, 0);
      ctx.lineTo(270, 0);
      ctx.moveTo(0, -230);
      ctx.lineTo(0, 230);
      ctx.stroke();
      ctx.restore();

      // Concentric Resonance Rings (full in Rings mode, subtle guide in Force mode)
      const ringAlpha = isForceMode ? 0.45 : 1.0;
      const rings: Array<{ r: number; label: string; stroke: string }> = [
        {
          r: 108,
          label: "≥ 85% HERO MATCH",
          stroke: `rgba(255, 77, 46, ${0.24 * ringAlpha})`,
        },
        {
          r: 182,
          label: "≥ 70% STRONG FIT",
          stroke: `rgba(244, 239, 230, ${0.12 * ringAlpha})`,
        },
      ];
      if (thresholdRef.current < 70) {
        rings.push({
          r: 248,
          label: "< 70% EXPLORE",
          stroke: `rgba(244, 239, 230, ${0.07 * ringAlpha})`,
        });
      }

      for (const ring of rings) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          ring.r,
          isForceMode ? ring.r : ring.r * 0.86,
          0,
          0,
          Math.PI * 2
        );
        ctx.setLineDash([3, 6]);
        ctx.strokeStyle = ring.stroke;
        ctx.lineWidth = 0.9;
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = "500 8px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = `rgba(155, 147, 135, ${0.52 * ringAlpha})`;
        ctx.fillText(
          ring.label,
          0,
          -(isForceMode ? ring.r : ring.r * 0.86) - 6
        );
        ctx.restore();
      }

      // Draw weighted hairline links
      for (const l of sLinks) {
        const w = Math.max(0.3, Math.min(0.99, l.weight));
        const isPrimaryFocus =
          focusId && (l.source.id === focusId || l.target.id === focusId);
        const isDraggedEdge =
          draggedNode &&
          (l.source === draggedNode || l.target === draggedNode);

        const baseWidth =
          l.kind === "primary"
            ? 0.85 + Math.pow(w, 2.2) * 2.2
            : l.kind === "affinity"
            ? 0.65 + w * 0.85
            : 0.7;

        ctx.beginPath();
        ctx.moveTo(l.source.px, l.source.py);
        ctx.lineTo(l.target.px, l.target.py);

        if (isDraggedEdge) {
          ctx.strokeStyle = "rgba(244, 239, 230, 0.85)";
          ctx.lineWidth = baseWidth + 0.8;
        } else if (isPrimaryFocus) {
          ctx.strokeStyle =
            l.kind === "tag"
              ? "rgba(244, 239, 230, 0.35)"
              : w >= 0.85
              ? "rgba(255, 77, 46, 0.92)"
              : "rgba(229, 169, 60, 0.82)";
          ctx.lineWidth = baseWidth + 0.6;
        } else if (focusId) {
          ctx.strokeStyle =
            l.kind === "primary"
              ? `rgba(244, 239, 230, ${0.08 + w * 0.12})`
              : "rgba(244, 239, 230, 0.045)";
          ctx.lineWidth = Math.max(0.7, baseWidth * 0.7);
        } else {
          ctx.strokeStyle =
            l.kind === "primary"
              ? w >= 0.85
                ? "rgba(255, 77, 46, 0.42)"
                : `rgba(244, 239, 230, ${0.14 + w * 0.22})`
              : l.kind === "affinity"
              ? "rgba(229, 169, 60, 0.16)"
              : "rgba(244, 239, 230, 0.09)";
          ctx.lineWidth = baseWidth;
        }
        ctx.stroke();

        // Warm signal pulse + focused weight pill in Force mode
        if ((isPrimaryFocus || isDraggedEdge) && l.kind === "primary") {
          const speed = 0.42 + w * 0.5;
          const p = (tick * speed) % 1;
          const x = l.source.px + (l.target.px - l.source.px) * p;
          const y = l.source.py + (l.target.py - l.source.py) * p;
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = w >= 0.85 ? "#ff4d2e" : "#f4efe6";
          ctx.fill();

          if (isForceMode) {
            const mx = (l.source.px + l.target.px) / 2;
            const my = (l.source.py + l.target.py) / 2;
            const tag = `${Math.round(w * 100)}%`;
            ctx.save();
            ctx.font = "600 8.5px JetBrains Mono, monospace";
            const tw = ctx.measureText(tag).width + 9;
            drawRoundedRect(ctx, mx - tw / 2, my - 7.5, tw, 15, 6);
            ctx.fillStyle = "rgba(14, 13, 11, 0.92)";
            ctx.fill();
            ctx.strokeStyle =
              w >= 0.85
                ? "rgba(255, 77, 46, 0.55)"
                : "rgba(244, 239, 230, 0.25)";
            ctx.lineWidth = 0.8;
            ctx.stroke();
            ctx.fillStyle = w >= 0.85 ? "#ff8973" : "#f4efe6";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(tag, mx, my + 0.5);
            ctx.restore();
          }
        }
      }

      // Draw nodes + matte editorial label pills
      for (const n of sNodes) {
        const isSelected = n.id === selectedIdRef.current;
        const isHovered = n.id === hoveredIdRef.current;
        const emphasized = isSelected || isHovered;
        const isNeighbor = !focusId || neighbors.has(n.id);
        const alpha = emphasized || n.type === "track" || isNeighbor ? 1 : 0.26;
        const color = getNodeColor(n.id, n.type);
        const r = emphasized ? n.radius * 1.22 : n.radius;

        ctx.save();
        ctx.globalAlpha = alpha;

        if (emphasized || n.type === "track") {
          const glowR = r * (n.type === "track" ? 3.3 : 2.6);
          const halo = ctx.createRadialGradient(
            n.px,
            n.py,
            r * 0.3,
            n.px,
            n.py,
            glowR
          );
          halo.addColorStop(
            0,
            n.type === "track"
              ? "rgba(255, 77, 46, 0.45)"
              : n.type === "jury"
              ? "rgba(229, 169, 60, 0.38)"
              : "rgba(244, 239, 230, 0.32)"
          );
          halo.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(n.px, n.py, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.px, n.py, r, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "#f4efe6" : color;
        ctx.fill();

        if (n.type === "track") {
          ctx.beginPath();
          ctx.arc(n.px, n.py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#0e0d0b";
          ctx.fill();
        } else if (emphasized) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = isSelected ? "#ff4d2e" : "#f4efe6";
          ctx.stroke();
        }

        const isTag = n.type === "tag";
        const pctStr =
          n.type !== "track" && !isTag ? ` ${Math.round(n.score * 100)}%` : "";
        const mainText = n.label;

        ctx.font = `${emphasized || n.type === "track" ? "600" : "500"} ${
          n.type === "track" ? 11.2 : isTag ? 9.5 : 10.4
        }px Plus Jakarta Sans, system-ui, sans-serif`;

        const mainW = ctx.measureText(mainText).width;
        const pctW = pctStr ? ctx.measureText(pctStr).width + 4 : 0;
        const padX = isTag ? 6 : 9;
        const pillW = mainW + pctW + padX * 2;
        const pillH = isTag ? 18 : 21;
        const pillX = n.px - pillW / 2;
        const pillY = n.py + r + 7;

        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 10);
        ctx.fillStyle = isSelected
          ? "#f4efe6"
          : n.type === "track"
          ? "#191714"
          : "rgba(20, 19, 17, 0.92)";
        ctx.fill();

        ctx.lineWidth = emphasized ? 1.1 : 0.75;
        ctx.strokeStyle = isSelected
          ? "#ff4d2e"
          : n.type === "jury"
          ? "rgba(229, 169, 60, 0.45)"
          : "rgba(244, 239, 230, 0.14)";
        ctx.stroke();

        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const textY = pillY + pillH / 2 + 0.5;
        ctx.fillStyle = isSelected
          ? "#0c0b0a"
          : emphasized || n.type === "track"
          ? "#f4efe6"
          : isTag
          ? "#9b9387"
          : "#e5dfd5";
        ctx.fillText(mainText, pillX + padX, textY);

        if (pctStr) {
          ctx.fillStyle = isSelected
            ? "#ff4d2e"
            : n.score >= 0.85
            ? "#ff6b4e"
            : "#9b9387";
          ctx.fillText(pctStr, pillX + padX + mainW + 3, textY);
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
    <div className="studio-card flex flex-col overflow-hidden rounded-2xl">
      {/* Editorial Polar Map Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#f4efe6]/10 bg-[#141311] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Network className="h-3.5 w-3.5 text-[#ff4d2e]" />
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#f4efe6]">
              Hartă Rezonanță
            </span>
          </div>

          {/* Threshold Slider */}
          <div className="flex items-center gap-2 rounded-full border border-[#f4efe6]/10 bg-[#0c0b0a] px-3 py-1">
            <SlidersHorizontal className="h-3 w-3 text-[#9b9387]" />
            <span className="font-mono text-[10px] uppercase text-[#9b9387]">
              Prag
            </span>
            <input
              type="range"
              min={40}
              max={92}
              step={2}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              aria-label="Prag compatibilitate"
              className="w-20 sm:w-24"
            />
            <span className="min-w-[34px] font-mono text-[11px] font-semibold text-[#ff4d2e]">
              ≥{threshold}%
            </span>
            <span className="hidden border-l border-[#f4efe6]/12 pl-2 font-mono text-[10px] text-[#9b9387] sm:inline">
              {visibleCommunityCount}/{totalCommunities}
            </span>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === "force" ? "rings" : "force"))}
            title="Comută între Fizică Elastică și Inele Concentrice"
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
              layoutMode === "force"
                ? "border-[#f4efe6]/35 bg-[#f4efe6] text-[#0c0b0a]"
                : "border-[#f4efe6]/10 bg-transparent text-[#9b9387] hover:text-[#f4efe6]"
            )}
          >
            <CircleDot className="h-3 w-3" />
            {layoutMode === "force" ? "Fizică" : "Inele"}
          </button>

          <button
            type="button"
            onClick={untangleGraph}
            title="Descalcă graful automat (simulare cu forțe pe muchii)"
            className="inline-flex items-center gap-1 rounded-full border border-[#f4efe6]/12 bg-[#1b1916] px-2.5 py-1 text-[11px] font-medium text-[#d6cfc3] transition hover:border-[#ff4d2e]/50 hover:text-[#f4efe6]"
          >
            <Sparkles className="h-3 w-3 text-[#ff4d2e]" />
            Descalcă
          </button>

          <button
            type="button"
            onClick={() => setShowTags((v) => !v)}
            title="Afișează sau ascunde nodurile #Tag"
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
              showTags
                ? "border-[#f4efe6]/40 bg-[#f4efe6] text-[#0c0b0a]"
                : "border-[#f4efe6]/10 bg-transparent text-[#9b9387] hover:text-[#f4efe6]"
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
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
              showJury
                ? "border-[#e5a93c]/45 bg-[#e5a93c]/12 text-[#e5a93c]"
                : "border-[#f4efe6]/10 bg-transparent text-[#9b9387] hover:text-[#f4efe6]"
            )}
          >
            <Award className="h-3 w-3" />
            Juriu
          </button>

          {onOpenAddJury && (
            <button
              type="button"
              onClick={onOpenAddJury}
              className="inline-flex items-center gap-1 rounded-full border border-[#e5a93c]/45 bg-[#e5a93c]/15 px-3 py-1 text-[11px] font-semibold text-[#f4efe6] transition hover:bg-[#e5a93c] hover:text-[#0c0b0a]"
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
          tall ? "h-[520px] sm:h-[580px]" : "h-[360px] sm:h-[460px]"
        )}
      >
        <div ref={containerRef} className="h-full w-full">
          <canvas ref={canvasRef} className="block h-full w-full touch-none" />
        </div>

        {/* Minimalist Legend + Zoom Controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-full border border-[#f4efe6]/10 bg-[#141311]/90 px-3.5 py-1 font-mono text-[10px] text-[#9b9387] backdrop-blur-md">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ff4d2e]" /> Piesa
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#d4a373]" /> Audiențe
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#e5a93c]" /> Juriu
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-[#f4efe6]/10 bg-[#141311]/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => adjustZoom(1.16)}
              title="Zoom in"
              className="rounded-full p-1.5 text-[#9b9387] hover:bg-[#f4efe6]/10 hover:text-[#f4efe6]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(0.86)}
              title="Zoom out"
              className="rounded-full p-1.5 text-[#9b9387] hover:bg-[#f4efe6]/10 hover:text-[#f4efe6]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Recentrează"
              className="rounded-full p-1.5 text-[#9b9387] hover:bg-[#f4efe6]/10 hover:text-[#f4efe6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
