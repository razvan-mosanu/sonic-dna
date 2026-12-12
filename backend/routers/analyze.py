"""FastAPI router for audio upload analysis and Instant Demo cache (Omul 2)."""

from pathlib import Path
import re
import shutil
from typing import Optional
import uuid

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from backend.audio.pipeline import analyze_track_file, get_cached_demo, list_cached_demos
from backend.schemas import AnalyzeResponse, DemosResponse

router = APIRouter()

BACKEND_DIR = Path(__file__).resolve().parents[1]
UPLOADS_DIR = BACKEND_DIR / "static" / "uploads"
ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


def _slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", value.strip().lower()).strip("-")
    return cleaned or "track"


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
    """Analyze an uploaded MP3/WAV track or return a pre-computed Instant Demo."""
    if demo_id and not file:
        cached = get_cached_demo(demo_id.strip())
        if cached is None:
            raise HTTPException(status_code=404, detail=f"Demo '{demo_id}' not found in cache.")
        return cached

    if file is None or not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Provide either an audio file (.mp3/.wav) or a valid demo_id.",
        )

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}.",
        )

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    raw_stem = Path(file.filename).stem
    display_title = (title or raw_stem or "Piesa Ta").strip()
    slug = _slugify(raw_stem)
    unique_id = f"{slug}-{uuid.uuid4().hex[:8]}"
    saved_filename = f"{unique_id}{ext}"
    dest_path = UPLOADS_DIR / saved_filename

    try:
        total_bytes = 0
        with dest_path.open("wb") as buffer:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="Audio file exceeds 50 MB limit.")
                buffer.write(chunk)

        if total_bytes == 0:
            raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

        return await run_in_threadpool(
            analyze_track_file,
            file_path=dest_path,
            track_id=unique_id,
            title=display_title,
            audio_url=f"/static/uploads/{saved_filename}",
            lyrics=lyrics,
        )
    except HTTPException:
        dest_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"Audio analysis failed: {exc}") from exc
    finally:
        await file.close()
