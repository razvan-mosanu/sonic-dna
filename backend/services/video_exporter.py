"""FFmpeg-powered 9:16 vertical TikTok/Reels MP4 exporter (video clip or MP3 + storyboards)."""

from __future__ import annotations

import hashlib
from pathlib import Path
import shutil
import subprocess
import tempfile
from typing import List, Optional
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
STATIC_DIR = BACKEND_DIR / "static"
EXPORTS_DIR = STATIC_DIR / "exports"
FRONTEND_PUBLIC_DIR = ROOT_DIR / "frontend" / "public"


def find_ffmpeg() -> str:
    """Locate ffmpeg executable on PATH or Windows WinGet packages."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    winget_root = Path.home() / "AppData" / "Local" / "Microsoft" / "WinGet" / "Packages"
    if winget_root.exists():
        for match in winget_root.glob("Gyan.FFmpeg*/**/bin/ffmpeg.exe"):
            return str(match)
    return "ffmpeg"


def _find_font_file() -> Optional[str]:
    candidates = (
        Path("C:/Windows/Fonts/segoeuib.ttf"),
        Path("C:/Windows/Fonts/arialbd.ttf"),
        Path("C:/Windows/Fonts/arial.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    )
    for p in candidates:
        if p.exists():
            # Escape Windows colon & backslashes for FFmpeg drawtext fontfile=...
            return str(p).replace("\\", "/").replace(":", "\\:")
    return None


def _resolve_local_media_path(url: Optional[str]) -> Optional[Path]:
    """Map /static/... or /demo-track.wav or http://localhost:8000/static/... to a local Path."""
    if not url:
        return None
    raw = url.strip()
    if raw.startswith("blob:") or raw.startswith("data:"):
        return None

    parsed_path = urlparse(raw).path if raw.startswith(("http://", "https://")) else raw
    if parsed_path.startswith("/static/"):
        rel = parsed_path[len("/static/"):].lstrip("/")
        candidate = (STATIC_DIR / rel).resolve()
        if candidate.exists() and str(candidate).startswith(str(STATIC_DIR.resolve())):
            return candidate

    rel_public = parsed_path.lstrip("/")
    if rel_public:
        candidate = (FRONTEND_PUBLIC_DIR / rel_public).resolve()
        if candidate.exists() and str(candidate).startswith(str(FRONTEND_PUBLIC_DIR.resolve())):
            return candidate

    return None


def _escape_drawtext(text: str) -> str:
    cleaned = text.replace("\n", " ").strip()
    if len(cleaned) > 68:
        cleaned = cleaned[:65].rstrip() + "..."
    return (
        cleaned.replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
    )


def _wrap_overlay(text: str, max_line: int = 26) -> str:
    words = text.strip().split()
    lines: List[str] = []
    current = ""
    for w in words:
        if len(current) + len(w) + 1 <= max_line:
            current = f"{current} {w}".strip()
        else:
            if current:
                lines.append(current)
            current = w
            if len(lines) >= 2:
                break
    if current and len(lines) < 3:
        lines.append(current)
    return "\n".join(lines[:3])


def export_vertical_tiktok_mp4(
    track_title: str,
    start_sec: float,
    end_sec: float,
    audio_url: Optional[str] = None,
    video_url: Optional[str] = None,
    hook_overlay: str = "",
    storyboard_urls: Optional[List[str]] = None,
) -> dict:
    """
    Render a real 720x1280 (9:16) H.264/AAC MP4 ready for TikTok upload.
    - If a local video_url exists, cuts [start_sec, end_sec] and center-crops to 9:16.
    - Otherwise builds a 3-frame vertical 9:16 slideshow synced to the 15s audio slice.
    """
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    ffmpeg = find_ffmpeg()

    start = max(0.0, float(start_sec))
    duration = max(3.0, min(60.0, float(end_sec) - start))

    local_video = _resolve_local_media_path(video_url)
    local_audio = _resolve_local_media_path(audio_url) or (FRONTEND_PUBLIC_DIR / "demo-track.wav")

    cache_key = hashlib.sha1(
        f"{track_title}|{local_video}|{local_audio}|{start:.1f}|{duration:.1f}|{hook_overlay[:40]}".encode("utf-8")
    ).hexdigest()[:12]
    safe_stem = "".join(ch if ch.isalnum() else "-" for ch in track_title.lower()).strip("-")[:28] or "sonic-dna"
    filename = f"{safe_stem}-{int(start)}s-{cache_key}.mp4"
    out_path = EXPORTS_DIR / filename

    font_path = _find_font_file()
    drawtext_filter = ""
    if hook_overlay.strip() and font_path:
        wrapped = _wrap_overlay(hook_overlay)
        escaped = _escape_drawtext(wrapped)
        drawtext_filter = (
            f",drawtext=fontfile='{font_path}':text='{escaped}':"
            f"fontcolor=white:fontsize=34:line_spacing=8:"
            f"x=(w-text_w)/2:y=220:box=1:boxcolor=black@0.58:boxborderw=18:"
            f"enable='between(t,0.1,3.8)'"
        )

    base_crop = "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=30"

    if local_video and local_video.exists():
        # Cut real uploaded music video to exact 9:16 TikTok slice
        def _run_video(with_text: bool) -> subprocess.CompletedProcess:
            vf = base_crop + (drawtext_filter if with_text else "")
            cmd = [
                ffmpeg,
                "-y",
                "-ss",
                f"{start:.2f}",
                "-t",
                f"{duration:.2f}",
                "-i",
                str(local_video),
                "-vf",
                vf,
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "23",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-ar",
                "44100",
                "-movflags",
                "+faststart",
                str(out_path),
            ]
            return subprocess.run(cmd, capture_output=True, text=True, check=False)

        proc = _run_video(with_text=bool(drawtext_filter))
        if proc.returncode != 0 and drawtext_filter:
            proc = _run_video(with_text=False)
        if proc.returncode != 0 or not out_path.exists():
            raise RuntimeError(f"FFmpeg video export failed: {proc.stderr[-300:]}")
    else:
        # Audio-only track: combine 3 storyboard images + exact 15s audio into 9:16 MP4
        if not local_audio.exists():
            raise FileNotFoundError("Nu am găsit fișierul audio pe server pentru export.")

        image_paths: List[Path] = []
        for u in (storyboard_urls or []):
            p = _resolve_local_media_path(u)
            if p and p.exists() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                image_paths.append(p)

        # Fallback to bundled high-res cinematic storyboards if URLs weren't raster files
        if not image_paths:
            for name in ("late-night-car.jpg", "festival-rave-drop.jpg", "studio-session.jpg"):
                candidate = FRONTEND_PUBLIC_DIR / "storyboards" / name
                if candidate.exists():
                    image_paths.append(candidate)

        if not image_paths:
            raise FileNotFoundError("Nu există cadre de storyboard disponibile pentru generarea videoclipului.")

        while len(image_paths) < 3:
            image_paths.append(image_paths[-1])
        image_paths = image_paths[:3]

        seg1 = round(min(3.5, duration * 0.25), 2)
        seg2 = round(min(duration - seg1 - 2.0, duration * 0.50), 2)
        seg3 = round(max(1.5, duration - seg1 - seg2), 2)

        with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as tf:
            concat_path = Path(tf.name)
            for img, seg_dur in zip(image_paths, (seg1, seg2, seg3)):
                escaped_p = str(img.resolve()).replace("\\", "/").replace("'", "'\\''")
                tf.write(f"file '{escaped_p}'\n")
                tf.write(f"duration {seg_dur}\n")
            last_p = str(image_paths[-1].resolve()).replace("\\", "/").replace("'", "'\\''")
            tf.write(f"file '{last_p}'\n")

        try:
            def _run_slideshow(with_text: bool) -> subprocess.CompletedProcess:
                vf = base_crop + (drawtext_filter if with_text else "")
                cmd = [
                    ffmpeg,
                    "-y",
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(concat_path),
                    "-ss",
                    f"{start:.2f}",
                    "-t",
                    f"{duration:.2f}",
                    "-i",
                    str(local_audio),
                    "-vf",
                    vf,
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-crf",
                    "23",
                    "-pix_fmt",
                    "yuv420p",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "128k",
                    "-ar",
                    "44100",
                    "-shortest",
                    "-movflags",
                    "+faststart",
                    str(out_path),
                ]
                return subprocess.run(cmd, capture_output=True, text=True, check=False)

            proc = _run_slideshow(with_text=bool(drawtext_filter))
            if proc.returncode != 0 and drawtext_filter:
                proc = _run_slideshow(with_text=False)
            if proc.returncode != 0 or not out_path.exists():
                raise RuntimeError(f"FFmpeg slideshow export failed: {proc.stderr[-300:]}")
        finally:
            concat_path.unlink(missing_ok=True)

    return {
        "export_url": f"/static/exports/{filename}",
        "filename": filename,
        "file_path": str(out_path),
        "size_bytes": out_path.stat().st_size,
        "duration_sec": round(duration, 1),
    }
