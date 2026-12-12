"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Radio, AlertCircle } from "lucide-react";
import type { AnalyzeResponse, ViralConcept } from "@/types/sonic";
import {
  DEFAULT_USE_MOCK,
  analyzeTrack,
  checkBackendHealth,
  generateConcepts,
} from "@/lib/api";
import { UploadHero } from "@/components/UploadHero";
import { SonicDnaPanel } from "@/components/SonicDnaPanel";
import { SonicGraph3D } from "@/components/SonicGraph3D";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { ConceptsPanel } from "@/components/ConceptsPanel";

const LOADING_STEPS = [
  "Extragem caracteristicile acustice (BPM & dinamică)...",
  "Construim vectorul emoțional Sonic DNA...",
  "Mapăm micro-comunitățile și hook-urile de 15 secunde...",
];

export default function HomePage() {
  const [useMock, setUseMock] = useState<boolean>(DEFAULT_USE_MOCK);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [concepts, setConcepts] = useState<ViralConcept[]>([]);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [isLoadingConcepts, setIsLoadingConcepts] = useState(false);
  const [autoPlaySignal, setAutoPlaySignal] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    checkBackendHealth().then(setBackendOnline);
  }, [useMock]);

  useEffect(() => {
    if (!isAnalyzing) return;
    setLoadingStepIdx(0);
    const interval = setInterval(() => {
      setLoadingStepIdx((prev) => (prev + 1) % LOADING_STEPS.length);
    }, 1100);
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
            sonic_dna: data.sonic_dna,
            community_id: node.id,
            community_label: node.label,
            hook,
          },
          mockMode
        );
        setConcepts(res.concepts);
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
    try {
      const data = await analyzeTrack({ ...params, useMock });
      setAnalysis(data);

      const topNode = data.graph_nodes
        .filter((n) => n.type !== "track")
        .sort((a, b) => b.score - a.score)[0];

      if (topNode) {
        setSelectedId(topNode.id);
        await fetchConceptsForNode(data, topNode.id, useMock);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Eroare la analiza piesei"
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectCommunity = (nodeId: string) => {
    if (!analysis) return;
    setSelectedId(nodeId);
    setAutoPlaySignal((s) => s + 1);
    fetchConceptsForNode(analysis, nodeId, useMock);
  };

  const selectedNode = useMemo(
    () => analysis?.graph_nodes.find((n) => n.id === selectedId),
    [analysis, selectedId]
  );

  const selectedHook = analysis?.hooks_by_community[selectedId];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-950/30 via-[#07090f] to-[#07090f]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07090f]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 shadow-md shadow-cyan-500/20">
              <Radio className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-white">
                Sonic DNA
              </span>
              <span className="ml-2 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                Hook Engine
              </span>
            </div>
          </div>

          {/* Mock / Live API toggle */}
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-1.5 text-xs text-slate-400 sm:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline
                    ? "bg-emerald-400"
                    : backendOnline === false
                    ? "bg-amber-400"
                    : "bg-slate-500"
                }`}
              />
              <span>
                {backendOnline ? "API :8000 Online" : "API :8000 Offline"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setUseMock((m) => !m)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                useMock
                  ? "border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25"
                  : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              }`}
            >
              {useMock ? "Mod: Mock Data" : "Mod: Live Backend"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs font-medium text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!analysis ? (
          <div className="py-8 sm:py-14">
            <UploadHero
              isLoading={isAnalyzing}
              loadingStage={LOADING_STEPS[loadingStepIdx]}
              onAnalyze={handleAnalyze}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <UploadHero
              compact
              isLoading={isAnalyzing}
              loadingStage={LOADING_STEPS[loadingStepIdx]}
              onAnalyze={handleAnalyze}
            />

            <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
              {/* Left: Sonic DNA + Communities */}
              <section className="lg:col-span-3 lg:max-h-[760px]">
                <SonicDnaPanel
                  data={analysis}
                  selectedId={selectedId}
                  onSelectCommunity={handleSelectCommunity}
                />
              </section>

              {/* Center: 3D Graph + Waveform */}
              <section className="flex flex-col gap-4 lg:col-span-5">
                <SonicGraph3D
                  nodes={analysis.graph_nodes}
                  links={analysis.graph_links}
                  selectedId={selectedId}
                  onSelectNode={handleSelectCommunity}
                />

                <WaveformPlayer
                  audioUrl={analysis.track.audio_url}
                  communityLabel={selectedNode?.label ?? "Selectează nișă"}
                  hook={selectedHook}
                  autoPlaySignal={autoPlaySignal}
                />
              </section>

              {/* Right: Viral Concepts & Storyboards */}
              <section className="lg:col-span-4 lg:max-h-[760px]">
                <ConceptsPanel
                  communityLabel={selectedNode?.label ?? "Micro-comunitate"}
                  communityScore={selectedNode?.score}
                  hook={selectedHook}
                  concepts={concepts}
                  isLoading={isLoadingConcepts}
                />
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
