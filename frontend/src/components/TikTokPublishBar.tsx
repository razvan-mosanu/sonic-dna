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
        text: `MP4 9:16 exportat (${res.duration_sec}s · ${(res.size_bytes / (1024 * 1024)).toFixed(1)} MB).`,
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
        triggerBrowserDownload(res.export_url, res.filename);
        setFeedback({
          type: "ready",
          text: "MP4 9:16 descărcat & caption copiat în clipboard. Încarcă fișierul în TikTok Studio.",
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
    <div className="mt-3.5 w-full max-w-[305px] space-y-2.5 rounded-xl border border-[#f4efe6]/10 bg-[#0e0d0b] p-3">
      {/* Connected account indicator */}
      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
        {status.connected ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[#f4efe6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
              TikTok · {status.username || "Conectat"}
            </span>
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1 text-[#9b9387] transition hover:text-[#ff4d2e]"
            >
              <LogOut className="h-3 w-3" />
              Ieși
            </button>
          </>
        ) : status.configured ? (
          <>
            <span className="uppercase tracking-wider text-[#9b9387]">
              TikTok API
            </span>
            <button
              type="button"
              onClick={handleConnect}
              className="inline-flex items-center gap-1 text-[#ff8973] transition hover:text-[#f4efe6]"
            >
              <Link2 className="h-3 w-3" />
              Conectează
            </button>
          </>
        ) : (
          <span className="uppercase tracking-wider text-[#756e64]">
            Export 9:16 · FFmpeg
          </span>
        )}
      </div>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isExporting || isPublishing}
          onClick={handleExportOnly}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#f4efe6]/12 bg-[#1b1916] px-2.5 py-2 text-[11px] font-medium text-[#d6cfc3] transition hover:border-[#f4efe6]/30 hover:text-[#f4efe6] disabled:opacity-40"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Randez...
            </>
          ) : (
            <>
              <Download className="h-3.5 w-3.5 text-[#9b9387]" />
              Export MP4
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isPublishing || isExporting}
          onClick={handlePublish}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#f4efe6] px-2.5 py-2 text-[11px] font-semibold text-[#0c0b0a] transition hover:bg-white disabled:opacity-40"
        >
          {isPublishing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Trimit...
            </>
          ) : status.connected ? (
            <>
              <Send className="h-3.5 w-3.5 text-[#ff4d2e]" />
              Push Drafts
            </>
          ) : status.configured ? (
            <>
              <Link2 className="h-3.5 w-3.5 text-[#ff4d2e]" />
              Connect TikTok
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5 text-[#ff4d2e]" />
              Post TikTok
            </>
          )}
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-lg border p-2.5 text-[11px] leading-snug ${
            feedback.type === "error"
              ? "border-[#ff4d2e]/35 bg-[#ff4d2e]/10 text-[#ffb4a6]"
              : "border-[#f4efe6]/15 bg-[#1b1916] text-[#d6cfc3]"
          }`}
        >
          <div className="flex items-start gap-1.5">
            {feedback.type === "error" ? (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff4d2e]" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4ade80]" />
            )}
            <span>{feedback.text}</span>
          </div>

          <div className="mt-2 flex flex-wrap gap-2">
            {feedback.studioUrl && (
              <a
                href={feedback.studioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-[#f4efe6] px-2.5 py-1 font-medium text-[#0c0b0a] hover:bg-white"
              >
                <ExternalLink className="h-3 w-3" />
                TikTok Studio
              </a>
            )}
            {feedback.exportUrl && feedback.filename && (
              <a
                href={feedback.exportUrl}
                download={feedback.filename}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-[#f4efe6]/15 px-2 py-1 text-[#d6cfc3] hover:border-[#f4efe6]/30 hover:text-[#f4efe6]"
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
