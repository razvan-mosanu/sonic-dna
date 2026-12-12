"""FastAPI router for audio/video upload analysis and Instant Demo cache (Omul 2)."""

import asyncio
from pathlib import Path
import re
import subprocess
from typing import Optional
import uuid

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from backend.audio.extractor import find_ffmpeg
from backend.audio.pipeline import analyze_track_file, get_cached_demo, list_cached_demos
from backend.audio.visual import extract_video_visual_mood
from backend.schemas import AnalyzeResponse, DemosResponse

router = APIRouter()

BACKEND_DIR = Path(__file__).resolve().parents[1]
UPLOADS_DIR = BACKEND_DIR / "static" / "uploads"
AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}
VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".m4v"}
ALLOWED_EXTENSIONS = AUDIO_EXTENSIONS | VIDEO_EXTENSIONS
MAX_UPLOAD_BYTES = 150 * 1024 * 1024  # 150 MB (allows music videos)
MAX_STORED_UPLOAD_FILES = 40

_YT_ID_RE = re.compile(r"\s*\[[a-zA-Z0-9_-]{8,15}\]\s*")
_OFFICIAL_TAG_RE = re.compile(
    r"\s*[\(\[]\s*(?:official\s+(?:music\s+)?video|official\s+audio|videoclip\s+oficial|lyrics?)\s*[\)\]]\s*",
    re.IGNORECASE,
)


def _slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", value.strip().lower()).strip("-")
    return cleaned or "track"


def _clean_filename_title(stem: str) -> str:
    """Tidy auto-derived titles from filenames (strip YouTube IDs / official-video tags)."""
    cleaned = _YT_ID_RE.sub(" ", stem)
    cleaned = _OFFICIAL_TAG_RE.sub(" ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" -_")
    return cleaned or stem.strip() or "Piesa Ta"


def _prune_old_uploads(exclude: set[Path]) -> None:
    """Keep disk usage bounded by removing oldest runtime upload files beyond the limit."""
    if not UPLOADS_DIR.exists():
        return
    files = [
        p
        for p in UPLOADS_DIR.iterdir()
        if p.is_file() and p.name != ".gitkeep" and p not in exclude
    ]
    if len(files) <= MAX_STORED_UPLOAD_FILES:
        return
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    for old_file in files[MAX_STORED_UPLOAD_FILES:]:
        old_file.unlink(missing_ok=True)


def _extract_audio_from_video(video_path: Path, unique_id: str) -> Path:
    """Demux audio stream from MP4/WebM/MOV into compact 160k MP3 (fallback WAV)."""
    ffmpeg_bin = find_ffmpeg()
    mp3_path = UPLOADS_DIR / f"{unique_id}.mp3"
    cmd_mp3 = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "160k",
        "-ar",
        "44100",
        str(mp3_path),
    ]
    proc = subprocess.run(cmd_mp3, capture_output=True, text=True, check=False)
    if proc.returncode == 0 and mp3_path.exists() and mp3_path.stat().st_size > 0:
        return mp3_path

    mp3_path.unlink(missing_ok=True)
    wav_path = UPLOADS_DIR / f"{unique_id}.wav"
    cmd_wav = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-ac",
        "2",
        "-ar",
        "44100",
        str(wav_path),
    ]
    proc_wav = subprocess.run(cmd_wav, capture_output=True, text=True, check=False)
    if proc_wav.returncode != 0 or not wav_path.exists() or wav_path.stat().st_size == 0:
        wav_path.unlink(missing_ok=True)
        raise ValueError(
            "Uploaded video contains no readable audio track (or FFmpeg failed to decode it)."
        )
    return wav_path


def _safe_extract_visual_mood(video_path: Path) -> Optional[str]:
    try:
        return extract_video_visual_mood(video_path)
    except Exception:
        return None


@router.get("/demos", response_model=DemosResponse)
async def get_demos() -> DemosResponse:
    """Return available pre-analyzed demo tracks for Instant Demo mode."""
    return DemosResponse(demos=list_cached_demos())


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_track(
    file: Optional[UploadFile] = File(default=None),
    title: Optional[str] = Form(default=None),
    lyrics: Optional[str] = Form(default=None),
    demo_id: Optional[str] = Form(default=None),
) -> AnalyzeResponse:
    """Analyze an uploaded MP3/WAV/MP4/WebM track or return a pre-computed Instant Demo."""
    if demo_id and not file:
        cached = get_cached_demo(demo_id.strip())
        if cached is None:
            raise HTTPException(status_code=404, detail=f"Demo '{demo_id}' not found in cache.")
        return cached

    if file is None or not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Provide either an audio/video file (.mp3/.wav/.mp4/.webm) or a valid demo_id.",
        )

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}.",
        )

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    raw_stem = Path(file.filename).stem
    display_title = title.strip() if title and title.strip() else _clean_filename_title(raw_stem)
    # Slugify from display_title so Omul 3's find_uploaded_media(track_title) locates it cleanly
    slug = _slugify(display_title)
    unique_id = f"{slug}-{uuid.uuid4().hex[:8]}"
    saved_filename = f"{unique_id}{ext}"
    dest_path = UPLOADS_DIR / saved_filename
    extracted_audio_path: Optional[Path] = None

    try:
        total_bytes = 0
        with dest_path.open("wb") as buffer:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="Uploaded file exceeds 150 MB limit.")
                buffer.write(chunk)

        if total_bytes == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")

        is_video = ext in VIDEO_EXTENSIONS
        visual_mood: Optional[str] = None
        if is_video:
            try:
                extracted_audio_path, visual_mood = await asyncio.gather(
                    run_in_threadpool(_extract_audio_from_video, dest_path, unique_id),
                    run_in_threadpool(_safe_extract_visual_mood, dest_path),
                )
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

            analysis_path = extracted_audio_path
            audio_url = f"/static/uploads/{extracted_audio_path.name}"
            video_url: Optional[str] = f"/static/uploads/{saved_filename}"
            media_type = "video"
        else:
            analysis_path = dest_path
            audio_url = f"/static/uploads/{saved_filename}"
            video_url = None
            media_type = "audio"

        keep = {dest_path}
        if extracted_audio_path is not None:
            keep.add(extracted_audio_path)
        _prune_old_uploads(exclude=keep)

        return await run_in_threadpool(
            analyze_track_file,
            file_path=analysis_path,
            track_id=unique_id,
            title=display_title,
            audio_url=audio_url,
            lyrics=lyrics,
            video_url=video_url,
            media_type=media_type,
            visual_mood=visual_mood,
        )
    except HTTPException:
        dest_path.unlink(missing_ok=True)
        if extracted_audio_path is not None:
            extracted_audio_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        dest_path.unlink(missing_ok=True)
        if extracted_audio_path is not None:
            extracted_audio_path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"Audio analysis failed: {exc}") from exc
    finally:
        await file.close()
