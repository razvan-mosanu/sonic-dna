"use client";

import React, { useEffect, useState } from "react";
import {
  Download,
  Send,
  Loader2,
  CheckCircle2,
  ExternalLink,
  Link2,
  LogOut,
  AlertCircle,
} from "lucide-react";
import type { HookWindow, ViralConcept } from "@/types/sonic";
import {
  disconnectTikTok,
  exportVerticalClip,
  getTikTokAuthUrl,
  getTikTokStatus,
  publishClipToTikTok,
  type TikTokStatus,
} from "@/lib/api";

interface TikTokPublishBarProps {
  concept: ViralConcept;
  trackTitle: string;
  audioUrl: string;
  videoUrl?: string;
  hook?: HookWindow;
}

function triggerBrowserDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.target = "_blank";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function TikTokPublishBar({
  concept,
  trackTitle,
  audioUrl,
  videoUrl,
  hook,
}: TikTokPublishBarProps) {
  const [status, setStatus] = useState<TikTokStatus>({
    configured: false,
    connected: false,
  });
  const [isExporting, setIsExporting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "ready" | "error";
    text: string;
    exportUrl?: string;
    filename?: string;
    studioUrl?: string;
  } | null>(null);

  useEffect(() => {
    getTikTokStatus().then(setStatus);
  }, []);

  const buildPayload = () => ({
    track_title: trackTitle,
    start_sec: hook?.start_sec ?? 0,
    end_sec: hook?.end_sec ?? 15,
    audio_url: audioUrl,
    video_url: videoUrl,
    hook_overlay: concept.hook_overlay,
    caption: concept.caption,
    hashtags: concept.hashtags,
    storyboard_urls: concept.storyboard_frames.map((f) => f.image_url),
  });

  const handleConnect = async () => {
    setFeedback(null);
    try {
      const authUrl = await getTikTokAuthUrl();
      window.location.href = authUrl;
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Nu s-a putut deschide login-ul TikTok.",
      });
    }
  };

  const handleDisconnect = async () => {
    await disconnectTikTok();
    setStatus((prev) => ({ ...prev, connected: false, username: null }));
    setFeedback(null);
  };

  const handleExportOnly = async () => {
    setIsExporting(true);
    setFeedback(null);
    try {
      const res = await exportVerticalClip(buildPayload());
      triggerBrowserDownload(res.export_url, res.filename);
      setFeedback({
        type: "success",
        text: `MP4 9:16 exportat (${res.duration_sec}s · ${(res.size_bytes / (1024 * 1024)).toFixed(1)} MB)!`,
        exportUrl: res.export_url,
        filename: res.filename,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Pornește backend-ul (:8000) pentru exportul MP4 cu FFmpeg.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handlePublish = async () => {
    setIsPublishing(true);
    setFeedback(null);
    try {
      // Copy caption + hashtags automatically so the user has them ready
      const fullCaption = `${concept.caption}\n\n${concept.hashtags.join(" ")}`;
      navigator.clipboard?.writeText(fullCaption).catch(() => {});

      if (status.configured && !status.connected) {
        const authUrl = await getTikTokAuthUrl();
        window.location.href = authUrl;
        return;
      }

      const res = await publishClipToTikTok(buildPayload());

      if (res.status === "uploaded_to_drafts") {
        setFeedback({
          type: "success",
          text: `${res.message} (${res.username || "Cont conectat"})`,
          exportUrl: res.export_url,
          filename: res.filename,
        });
      } else if (res.status === "auth_required") {
        const authUrl = await getTikTokAuthUrl();
        window.location.href = authUrl;
      } else {
        // Fallback mode: download the real 9:16 MP4 + open TikTok Studio Upload
        triggerBrowserDownload(res.export_url, res.filename);
        setFeedback({
          type: "ready",
          text: "MP4 9:16 descărcat & caption copiat în clipboard! Trage fișierul în TikTok Studio.",
          exportUrl: res.export_url,
          filename: res.filename,
          studioUrl: res.tiktok_upload_url || "https://www.tiktok.com/tiktokstudio/upload",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Eroare la trimiterea spre TikTok. Verifică backend-ul (:8000).",
      });
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="mt-3.5 w-full max-w-[305px] space-y-2.5 rounded-2xl border border-white/10 bg-black/35 p-3">
      {/* Connected account indicator */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        {status.connected ? (
          <>
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              TikTok: {status.username || "Conectat"}
            </span>
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-300"
            >
              <LogOut className="h-3 w-3" />
              Deconectează
            </button>
          </>
        ) : status.configured ? (
          <>
            <span className="text-slate-400">TikTok API pregătit</span>
            <button
              type="button"
              onClick={handleConnect}
              className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200"
            >
              <Link2 className="h-3 w-3" />
              Conectează o dată
            </button>
          </>
        ) : (
          <span className="text-slate-400">
            Export real 9:16 (FFmpeg) · TikTok Ready
          </span>
        )}
      </div>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isExporting || isPublishing}
          onClick={handleExportOnly}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Randez...
            </>
          ) : (
            <>
              <Download className="h-3.5 w-3.5 text-cyan-300" />
              Export MP4
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isPublishing || isExporting}
          onClick={handlePublish}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#fe2c55] to-[#25f4ee] px-2.5 py-2 text-[11px] font-bold text-slate-950 shadow-md transition hover:brightness-110 disabled:opacity-40"
        >
          {isPublishing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Trimit...
            </>
          ) : status.connected ? (
            <>
              <Send className="h-3.5 w-3.5" />
              Push Drafts
            </>
          ) : status.configured ? (
            <>
              <Link2 className="h-3.5 w-3.5" />
              Connect TikTok
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" />
              Post TikTok
            </>
          )}
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border p-2.5 text-[11px] leading-snug ${
            feedback.type === "error"
              ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
              : "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          <div className="flex items-start gap-1.5">
            {feedback.type === "error" ? (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>

          <div className="mt-2 flex flex-wrap gap-2">
            {feedback.studioUrl && (
              <a
                href={feedback.studioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25"
              >
                <ExternalLink className="h-3 w-3" />
                Deschide TikTok Studio
              </a>
            )}
            {feedback.exportUrl && feedback.filename && (
              <a
                href={feedback.exportUrl}
                download={feedback.filename}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-slate-200 hover:bg-white/10"
              >
                <Download className="h-3 w-3" />
                Descarcă din nou
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
