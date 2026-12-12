"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  LayoutGrid,
  Network,
  Smartphone,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeft,
  Activity,
  AudioLines,
  Upload,
  Loader2,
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
import { cn } from "@/lib/utils";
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
  "Mapăm micro-comunitățile & decupăm hook-urile de 15s...",
];

export default function HomePage() {
  const [useMock, setUseMock] = useState<boolean>(DEFAULT_USE_MOCK);
  const [backendDemos, setBackendDemos] = useState<DemoItem[]>([]);
  const headerFileInputRef = useRef<HTMLInputElement | null>(null);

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
      if (online) {
        setUseMock(false);
        fetchBackendDemos().then(setBackendDemos);
      }
    });
  }, []);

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
          effectiveMock = true;
          setUseMock(true);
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

  const selectedHook = analysis?.hooks_by_community[selectedId];

  return (
    <div className="analog-grain min-h-screen bg-[#0c0b0a] text-[#f4efe6]">
      {/* Minimalist Editorial Studio Header */}
      <header className="sticky top-0 z-30 border-b border-[#f4efe6]/[0.08] bg-[#0c0b0a]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              title="Înapoi la pagina de start"
              className="group flex items-center gap-2.5 text-left transition"
            >
              {/* Tactile Vinyl Spindle Mark */}
              <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#f4efe6]/20 bg-[#141311] transition group-hover:border-[#ff4d2e]/70">
                <span className="h-2 w-2 rounded-full bg-[#ff4d2e]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-serif text-xl tracking-tight text-[#f4efe6]">
                  Sonic DNA
                </span>
                <span className="hidden font-mono text-[10px] uppercase tracking-[0.18em] text-[#756e64] sm:inline">
                  Atelier
                </span>
              </div>
            </button>

            {/* Desktop Workspace View Switcher */}
            {analysis && (
              <div className="hidden items-center rounded-lg border border-[#f4efe6]/10 bg-[#141311] p-0.5 md:flex">
                {(
                  [
                    ["studio", "Atelier", LayoutGrid],
                    ["graph", "Hartă", Network],
                    ["creator", "Regie 9:16", Smartphone],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setWorkspaceView(mode)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition",
                      workspaceView === mode
                        ? "bg-[#f4efe6] text-[#0c0b0a]"
                        : "text-[#9b9387] hover:text-[#f4efe6]"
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
                className="hidden items-center gap-1.5 rounded-lg border border-[#f4efe6]/10 bg-[#141311] px-2.5 py-1.5 text-xs font-medium text-[#9b9387] transition hover:border-[#f4efe6]/25 hover:text-[#f4efe6] lg:inline-flex"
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

            {analysis && (
              <>
                <input
                  ref={headerFileInputRef}
                  type="file"
                  accept="audio/*,video/mp4,video/quicktime,.mp3,.wav,.m4a,.mp4"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) {
                      handleAnalyze({ file: picked });
                      e.target.value = "";
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => headerFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f4efe6] px-3.5 py-1.5 text-xs font-semibold text-[#0c0b0a] transition hover:bg-white disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Încarcă piesă</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main
        className={cn(
          "mx-auto max-w-[1680px] px-3 py-4 sm:px-6 sm:py-6",
          analysis && "pb-24 md:pb-8"
        )}
      >
        {tiktokNotice && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#4ade80]/30 bg-[#141311] px-4 py-2.5 text-xs text-[#d6cfc3]">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#4ade80]" />
              {tiktokNotice}
            </span>
            <button
              type="button"
              onClick={() => setTiktokNotice(null)}
              className="font-mono text-[#9b9387] hover:text-[#f4efe6]"
            >
              ✕
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#ff4d2e]/35 bg-[#ff4d2e]/10 px-4 py-2.5 text-xs text-[#ffb4a6]">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#ff4d2e]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!analysis ? (
          <div className="py-2 sm:py-8">
            <UploadHero
              isLoading={isAnalyzing}
              loadingStage={LOADING_STEPS[loadingStepIdx]}
              backendDemos={backendDemos}
              useMock={useMock}
              onAnalyze={handleAnalyze}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {/* MOBILE SINGLE-FOCUS TABBED VIEW (< 768px) */}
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
              {/* VIEW 1: ATELIER */}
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

              {/* VIEW 2: FULLSCREEN RESONANCE MAP */}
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
                    <div className="studio-card flex flex-col gap-2 rounded-2xl p-4 lg:col-span-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9b9387]">
                        Pasul următor
                      </p>
                      <p className="font-serif text-xl leading-tight text-[#f4efe6]">
                        {selectedNode?.label}
                      </p>
                      <p className="text-xs leading-relaxed text-[#9b9387]">
                        Deschide regia 9:16 pentru scenariu, monitorul vertical și exportul MP4.
                      </p>
                      <button
                        type="button"
                        onClick={() => setWorkspaceView("creator")}
                        className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ff4d2e] px-3.5 py-2 text-xs font-semibold text-[#0c0b0a] transition hover:bg-[#ff6247]"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Deschide Regie 9:16
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* VIEW 3: DIRECTOR 9:16 FOCUS */}
              {workspaceView === "creator" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setWorkspaceView("studio")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#f4efe6]/12 bg-[#141311] px-3 py-1.5 text-xs font-medium text-[#d6cfc3] transition hover:border-[#f4efe6]/30 hover:text-[#f4efe6]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Înapoi la Atelier
                    </button>
                    <span className="font-mono text-[11px] text-[#756e64]">
                      Editează textul în stânga · monitor 9:16 live în dreapta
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
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#f4efe6]/10 bg-[#0e0d0b]/95 px-2 py-2 backdrop-blur-xl md:hidden">
          <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
            {(
              [
                ["map", "Hartă", Network],
                ["dna", "ADN", Activity],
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
                    "relative flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition",
                    active
                      ? "bg-[#1b1916] text-[#f4efe6]"
                      : "text-[#756e64] active:bg-[#141311]"
                  )}
                >
                  {active && (
                    <span className="absolute inset-x-5 top-0 h-[2px] rounded-full bg-[#ff4d2e]" />
                  )}
                  <Icon className={cn("h-4 w-4", active && "text-[#ff4d2e]")} />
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
