"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Radio,
  AlertCircle,
  LayoutGrid,
  Network,
  Smartphone,
  PanelLeftClose,
  PanelLeftOpen,
  Award,
  ArrowLeft,
  Activity,
  AudioLines,
} from "lucide-react";
import type {
  AnalyzeResponse,
  DemoItem,
  HookWindow,
  SonicDNA,
  ViralConcept,
} from "@/types/sonic";
import {
  DEFAULT_USE_MOCK,
  analyzeTrack,
  checkBackendHealth,
  fetchBackendDemos,
  generateConcepts,
} from "@/lib/api";
import { addCustomJuryToAnalysis } from "@/lib/audioAnalyzer";
import { cn, getNodeColor } from "@/lib/utils";
import { UploadHero } from "@/components/UploadHero";
import { SonicDnaPanel } from "@/components/SonicDnaPanel";
import { ObsidianGraph } from "@/components/ObsidianGraph";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { ConceptsPanel } from "@/components/ConceptsPanel";
import { AddJuryModal } from "@/components/AddJuryModal";

type WorkspaceView = "studio" | "graph" | "creator";
type MobileTab = "map" | "dna" | "studio" | "preview";

const LOADING_STEPS = [
  "Extragem caracteristicile acustice (BPM, energie, drop-uri)...",
  "Construim vectorul emoțional Sonic DNA...",
  "Generăm graful Obsidian cu micro-comunități & hook-uri de 15s...",
];

export default function HomePage() {
  const [useMock, setUseMock] = useState<boolean>(DEFAULT_USE_MOCK);
  const [userChoseMode, setUserChoseMode] = useState<boolean>(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [backendDemos, setBackendDemos] = useState<DemoItem[]>([]);

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [originalHooks, setOriginalHooks] = useState<Record<string, HookWindow>>({});
  const [selectedId, setSelectedId] = useState<string>("");
  const [concepts, setConcepts] = useState<ViralConcept[]>([]);
  const [conceptsSource, setConceptsSource] = useState<
    "live" | "mock" | "local-fallback" | undefined
  >(undefined);

  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>("studio");
  const [mobileTab, setMobileTab] = useState<MobileTab>("map");
  const [showDnaSidebar, setShowDnaSidebar] = useState<boolean>(true);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [isLoadingConcepts, setIsLoadingConcepts] = useState(false);
  const [autoPlaySignal, setAutoPlaySignal] = useState(0);
  const [isAddJuryOpen, setIsAddJuryOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tiktokNotice, setTiktokNotice] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tt = params.get("tiktok");
    if (tt === "connected") {
      setTiktokNotice("Contul tău TikTok a fost conectat! De acum poți trimite clipuri 9:16 direct în TikTok Drafts cu 1 click.");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (tt === "error") {
      setErrorMsg(`Conectarea TikTok a eșuat (${params.get("reason") || "eroare"}).`);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    checkBackendHealth().then((online) => {
      setBackendOnline(online);
      if (online) {
        if (!userChoseMode) {
          setUseMock(false);
        }
        fetchBackendDemos().then(setBackendDemos);
      }
    });
  }, [userChoseMode]);

  useEffect(() => {
    if (!isAnalyzing) return;
    setLoadingStepIdx(0);
    const interval = setInterval(() => {
      setLoadingStepIdx((prev) => (prev + 1) % LOADING_STEPS.length);
    }, 950);
    return () => clearInterval(interval);
  }, [isAnalyzing]);

  const fetchConceptsForNode = useCallback(
    async (data: AnalyzeResponse, nodeId: string, mockMode: boolean) => {
      const node = data.graph_nodes.find((n) => n.id === nodeId);
      const hook = data.hooks_by_community[nodeId];
      if (!node || !hook) return;

      setIsLoadingConcepts(true);
      setErrorMsg(null);
      try {
        const res = await generateConcepts(
          {
            track_title: data.track.title,
            track_genre: data.track.genre,
            track_bpm: data.track.bpm,
            is_video: data.track.media_type === "video",
            video_url: data.track.video_url,
            visual_mood: data.track.visual_mood,
            sonic_dna: data.sonic_dna,
            community_id: node.id,
            community_label: node.label,
            hook,
          },
          mockMode
        );
        setConcepts(res.concepts);
        setConceptsSource(res.source);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Eroare la generarea conceptelor"
        );
      } finally {
        setIsLoadingConcepts(false);
      }
    },
    []
  );

  const handleAnalyze = async (params: {
    file?: File | null;
    title?: string;
    lyrics?: string;
    demoId?: string;
  }) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    let effectiveMock = useMock;
    try {
      let data: AnalyzeResponse;
      try {
        data = await analyzeTrack({ ...params, useMock: effectiveMock });
      } catch (primaryErr) {
        if (!effectiveMock) {
          // Backend :8000 is offline/unreachable -> gracefully fall back to browser preview!
          effectiveMock = true;
          setUseMock(true);
          setBackendOnline(false);
          setErrorMsg(
            "Backend-ul Python (:8000) este Offline — am analizat automat local în browser. Pornește serverul FastAPI pe :8000 pentru rezultatele din Python."
          );
          data = await analyzeTrack({ ...params, useMock: true });
        } else {
          throw primaryErr;
        }
      }

      setAnalysis(data);
      setOriginalHooks(structuredClone(data.hooks_by_community));

      const topNode = data.graph_nodes
        .filter((n) => n.type === "community")
        .sort((a, b) => b.score - a.score)[0];

      if (topNode) {
        setSelectedId(topNode.id);
        await fetchConceptsForNode(data, topNode.id, effectiveMock);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Eroare la analiza piesei"
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectCommunity = useCallback(
    (nodeId: string) => {
      if (!analysis) return;
      const clicked = analysis.graph_nodes.find((n) => n.id === nodeId);
      if (!clicked || clicked.type === "track") return;

      if (clicked.type === "tag") {
        const connectedIds = analysis.graph_links
          .filter((l) => l.source === nodeId || l.target === nodeId)
          .map((l) => (l.source === nodeId ? l.target : l.source));
        const bestNeighbor = analysis.graph_nodes
          .filter((n) => n.type === "community" && connectedIds.includes(n.id))
          .sort((a, b) => b.score - a.score)[0];
        if (bestNeighbor) {
          setSelectedId(bestNeighbor.id);
          setAutoPlaySignal((s) => s + 1);
          fetchConceptsForNode(analysis, bestNeighbor.id, useMock);
        }
        return;
      }

      setSelectedId(nodeId);
      setAutoPlaySignal((s) => s + 1);
      fetchConceptsForNode(analysis, nodeId, useMock);
    },
    [analysis, fetchConceptsForNode, useMock]
  );

  const handleHookChange = useCallback(
    (updatedHook: HookWindow) => {
      setAnalysis((prev) => {
        if (!prev || !selectedId) return prev;
        return {
          ...prev,
          hooks_by_community: {
            ...prev.hooks_by_community,
            [selectedId]: updatedHook,
          },
        };
      });
    },
    [selectedId]
  );

  const handleRegenerateForHook = useCallback(() => {
    if (!analysis || !selectedId) return;
    fetchConceptsForNode(analysis, selectedId, useMock);
  }, [analysis, selectedId, useMock, fetchConceptsForNode]);

  const handleAddLiveJury = (jury: {
    name: string;
    role: string;
    dna: SonicDNA;
    focusNote?: string;
  }) => {
    if (!analysis) return;
    const { updated, newNodeId } = addCustomJuryToAnalysis(analysis, jury);
    setAnalysis(updated);
    setOriginalHooks((prev) => ({
      ...prev,
      [newNodeId]: updated.hooks_by_community[newNodeId],
    }));
    setSelectedId(newNodeId);
    setAutoPlaySignal((s) => s + 1);
    fetchConceptsForNode(updated, newNodeId, useMock);
  };

  const selectedNode = useMemo(
    () => analysis?.graph_nodes.find((n) => n.id === selectedId),
    [analysis, selectedId]
  );

  const topQuickChips = useMemo(() => {
    if (!analysis) return [];
    return analysis.graph_nodes
      .filter((n) => n.type === "community" || n.type === "jury")
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [analysis]);

  const selectedHook = analysis?.hooks_by_community[selectedId];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-950/30 via-[#07090f] to-[#07090f]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07090f]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              title="Înapoi la pagina de upload"
              className="flex items-center gap-2 text-left transition hover:opacity-90 sm:gap-2.5"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 shadow-md shadow-violet-500/25 sm:h-9 sm:w-9">
                <Radio className="h-4 w-4 text-white sm:h-5 sm:w-5" />
              </div>
              <div>
                <span className="text-sm font-bold tracking-tight text-white">
                  Sonic DNA
                </span>
                <span className="ml-1.5 hidden rounded-md border border-violet-400/25 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-200 sm:inline">
                  Studio
                </span>
              </div>
            </button>

            {/* Desktop Workspace Mode Switcher */}
            {analysis && (
              <div className="ml-2 hidden items-center rounded-xl border border-white/10 bg-black/40 p-1 md:flex">
                {(
                  [
                    ["studio", "Studio", LayoutGrid],
                    ["graph", "Hartă Mare", Network],
                    ["creator", "Focus 9:16", Smartphone],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setWorkspaceView(mode)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition",
                      workspaceView === mode
                        ? "bg-gradient-to-r from-violet-500/35 to-cyan-500/35 text-white ring-1 ring-violet-400/40"
                        : "text-slate-400 hover:text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {analysis && workspaceView === "studio" && (
              <button
                type="button"
                onClick={() => setShowDnaSidebar((s) => !s)}
                className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white lg:inline-flex"
              >
                {showDnaSidebar ? (
                  <>
                    <PanelLeftClose className="h-3.5 w-3.5" />
                    <span>Ascunde ADN</span>
                  </>
                ) : (
                  <>
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                    <span>Arată ADN</span>
                  </>
                )}
              </button>
            )}

            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline
                    ? "bg-emerald-400"
                    : backendOnline === false
                    ? "bg-amber-400"
                    : "bg-slate-500"
                }`}
              />
              <span className="hidden md:inline">
                {backendOnline ? "API :8000" : "Offline"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setUserChoseMode(true);
                setUseMock((m) => !m);
              }}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                useMock
                  ? "border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25"
                  : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              }`}
            >
              <span className="sm:hidden">{useMock ? "Offline" : "Live"}</span>
              <span className="hidden sm:inline">
                {useMock ? "Browser Preview (Offline)" : "Live Backend (:8000)"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        className={cn(
          "mx-auto max-w-[1680px] px-3 py-4 sm:px-6 sm:py-5",
          analysis && "pb-24 md:pb-6"
        )}
      >
        {tiktokNotice && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
            <span>✓ {tiktokNotice}</span>
            <button
              type="button"
              onClick={() => setTiktokNotice(null)}
              className="text-emerald-300 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!analysis ? (
          <div className="py-2 sm:py-10">
            <UploadHero
              isLoading={isAnalyzing}
              loadingStage={LOADING_STEPS[loadingStepIdx]}
              backendDemos={backendDemos}
              useMock={useMock}
              onAnalyze={handleAnalyze}
            />
          </div>
        ) : (
          <div className="space-y-3.5 sm:space-y-4">
            {/* Compact Track Bar */}
            <UploadHero
              compact
              activeTrackId={analysis.track.id}
              backendDemos={backendDemos}
              useMock={useMock}
              isLoading={isAnalyzing}
              loadingStage={LOADING_STEPS[loadingStepIdx]}
              onAnalyze={handleAnalyze}
            />

            {/* Quick Top Niches Horizontal Swipe Strip */}
            <div className="rounded-2xl border border-white/10 bg-[#0d111b]/80 px-3 py-2 sm:px-3.5 sm:py-2.5">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[11px]">
                  Top:
                </span>
                {topQuickChips.map((node) => {
                  const active = node.id === selectedId;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => handleSelectCommunity(node.id)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition",
                        active
                          ? "border-violet-400/60 bg-violet-500/25 text-white"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white"
                      )}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: getNodeColor(node.id, node.type) }}
                      />
                      <span>{node.label}</span>
                      {node.type === "jury" && (
                        <Award className="h-3 w-3 text-amber-400" />
                      )}
                      <span className="font-mono text-[10px] text-emerald-300">
                        {Math.round(node.score * 100)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* MOBILE-OPTIMIZED SINGLE-FOCUS TABBED VIEW (< 768px) */}
            <div className="space-y-4 md:hidden">
              {mobileTab === "map" && (
                <>
                  <ObsidianGraph
                    nodes={analysis.graph_nodes}
                    links={analysis.graph_links}
                    selectedId={selectedId}
                    onSelectNode={handleSelectCommunity}
                    onOpenAddJury={() => setIsAddJuryOpen(true)}
                  />
                  <WaveformPlayer
                    audioUrl={analysis.track.audio_url}
                    communityLabel={selectedNode?.label ?? "Selectează nișă"}
                    hook={selectedHook}
                    originalHook={originalHooks[selectedId]}
                    autoPlaySignal={autoPlaySignal}
                    isRegenerating={isLoadingConcepts}
                    onHookChange={handleHookChange}
                    onRegenerateForHook={handleRegenerateForHook}
                  />
                </>
              )}

              {mobileTab === "dna" && (
                <SonicDnaPanel
                  data={analysis}
                  selectedId={selectedId}
                  onSelectCommunity={(id) => {
                    handleSelectCommunity(id);
                    setMobileTab("map");
                  }}
                />
              )}

              {mobileTab === "studio" && (
                <>
                  <WaveformPlayer
                    audioUrl={analysis.track.audio_url}
                    communityLabel={selectedNode?.label ?? "Selectează nișă"}
                    hook={selectedHook}
                    originalHook={originalHooks[selectedId]}
                    autoPlaySignal={autoPlaySignal}
                    isRegenerating={isLoadingConcepts}
                    onHookChange={handleHookChange}
                    onRegenerateForHook={handleRegenerateForHook}
                  />
                  <ConceptsPanel
                    trackTitle={analysis.track.title}
                    trackBpm={analysis.track.bpm}
                    audioUrl={analysis.track.audio_url}
                    videoUrl={analysis.track.video_url}
                    communityLabel={selectedNode?.label ?? "Micro-comunitate"}
                    communityScore={selectedNode?.score}
                    hook={selectedHook}
                    concepts={concepts}
                    conceptsSource={conceptsSource}
                    isLoading={isLoadingConcepts}
                    forcedTab="director"
                  />
                </>
              )}

              {mobileTab === "preview" && (
                <ConceptsPanel
                  trackTitle={analysis.track.title}
                  trackBpm={analysis.track.bpm}
                  audioUrl={analysis.track.audio_url}
                  videoUrl={analysis.track.video_url}
                  communityLabel={selectedNode?.label ?? "Micro-comunitate"}
                  communityScore={selectedNode?.score}
                  hook={selectedHook}
                  concepts={concepts}
                  conceptsSource={conceptsSource}
                  isLoading={isLoadingConcepts}
                  forcedTab="preview"
                />
              )}
            </div>

            {/* DESKTOP / TABLET VIEWS (>= 768px) */}
            <div className="hidden md:block">
              {/* VIEW 1: STUDIO */}
              {workspaceView === "studio" && (
                <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
                  {showDnaSidebar && (
                    <section className="lg:col-span-3">
                      <SonicDnaPanel
                        data={analysis}
                        selectedId={selectedId}
                        onSelectCommunity={handleSelectCommunity}
                      />
                    </section>
                  )}

                  <section
                    className={cn(
                      "flex flex-col gap-5",
                      showDnaSidebar ? "lg:col-span-5" : "lg:col-span-7"
                    )}
                  >
                    <ObsidianGraph
                      nodes={analysis.graph_nodes}
                      links={analysis.graph_links}
                      selectedId={selectedId}
                      onSelectNode={handleSelectCommunity}
                      onOpenAddJury={() => setIsAddJuryOpen(true)}
                    />

                    <WaveformPlayer
                      audioUrl={analysis.track.audio_url}
                      communityLabel={selectedNode?.label ?? "Selectează nișă"}
                      hook={selectedHook}
                      originalHook={originalHooks[selectedId]}
                      autoPlaySignal={autoPlaySignal}
                      isRegenerating={isLoadingConcepts}
                      onHookChange={handleHookChange}
                      onRegenerateForHook={handleRegenerateForHook}
                    />
                  </section>

                  <section
                    className={cn(
                      showDnaSidebar ? "lg:col-span-4" : "lg:col-span-5"
                    )}
                  >
                    <ConceptsPanel
                      trackTitle={analysis.track.title}
                      trackBpm={analysis.track.bpm}
                      audioUrl={analysis.track.audio_url}
                      videoUrl={analysis.track.video_url}
                      communityLabel={selectedNode?.label ?? "Micro-comunitate"}
                      communityScore={selectedNode?.score}
                      hook={selectedHook}
                      concepts={concepts}
                      conceptsSource={conceptsSource}
                      isLoading={isLoadingConcepts}
                    />
                  </section>
                </div>
              )}

              {/* VIEW 2: FULLSCREEN OBSIDIAN GRAPH MODE */}
              {workspaceView === "graph" && (
                <div className="space-y-4">
                  <ObsidianGraph
                    tall
                    nodes={analysis.graph_nodes}
                    links={analysis.graph_links}
                    selectedId={selectedId}
                    onSelectNode={handleSelectCommunity}
                    onOpenAddJury={() => setIsAddJuryOpen(true)}
                  />

                  <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
                    <div className="lg:col-span-9">
                      <WaveformPlayer
                        audioUrl={analysis.track.audio_url}
                        communityLabel={selectedNode?.label ?? "Selectează nișă"}
                        hook={selectedHook}
                        originalHook={originalHooks[selectedId]}
                        autoPlaySignal={autoPlaySignal}
                        isRegenerating={isLoadingConcepts}
                        onHookChange={handleHookChange}
                        onRegenerateForHook={handleRegenerateForHook}
                      />
                    </div>
                    <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0d111b]/95 p-4 lg:col-span-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                        Pasul următor
                      </p>
                      <p className="text-sm font-bold text-white">
                        {selectedNode?.label}
                      </p>
                      <p className="text-xs text-slate-400">
                        Deschide studioul 9:16 ca să editezi scriptul și să vezi preview-ul TikTok.
                      </p>
                      <button
                        type="button"
                        onClick={() => setWorkspaceView("creator")}
                        className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Deschide Focus 9:16
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* VIEW 3: CREATOR FOCUS */}
              {workspaceView === "creator" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setWorkspaceView("studio")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Înapoi la Studio
                    </button>
                    <span className="text-xs text-slate-400">
                      Editează textul în stânga și privește actualizarea live în telefonul 9:16
                    </span>
                  </div>

                  <WaveformPlayer
                    audioUrl={analysis.track.audio_url}
                    communityLabel={selectedNode?.label ?? "Selectează nișă"}
                    hook={selectedHook}
                    originalHook={originalHooks[selectedId]}
                    autoPlaySignal={autoPlaySignal}
                    isRegenerating={isLoadingConcepts}
                    onHookChange={handleHookChange}
                    onRegenerateForHook={handleRegenerateForHook}
                  />

                  <ConceptsPanel
                    sideBySide
                    trackTitle={analysis.track.title}
                    trackBpm={analysis.track.bpm}
                    audioUrl={analysis.track.audio_url}
                    videoUrl={analysis.track.video_url}
                    communityLabel={selectedNode?.label ?? "Micro-comunitate"}
                    communityScore={selectedNode?.score}
                    hook={selectedHook}
                    concepts={concepts}
                    conceptsSource={conceptsSource}
                    isLoading={isLoadingConcepts}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Native-Style Sticky Bottom Navigation Bar */}
      {analysis && (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0b0e17]/95 px-2 py-2 backdrop-blur-xl md:hidden">
          <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
            {(
              [
                ["map", "Hartă & Hook", Network],
                ["dna", "ADN & Nișe", Activity],
                ["studio", "Regie", AudioLines],
                ["preview", "9:16", Smartphone],
              ] as const
            ).map(([tab, label, Icon]) => {
              const active = mobileTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMobileTab(tab)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition",
                    active
                      ? "bg-gradient-to-t from-violet-500/30 to-cyan-500/20 text-white ring-1 ring-violet-400/40"
                      : "text-slate-400 active:bg-white/5"
                  )}
                >
                  <Icon className={cn("h-4 w-4", active && "text-cyan-300")} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <AddJuryModal
        isOpen={isAddJuryOpen}
        onClose={() => setIsAddJuryOpen(false)}
        onAdd={handleAddLiveJury}
      />
    </div>
  );
}
