"""CLI helper to pre-compute Instant Demo cache entries into backend/cache/.

Usage:
    python -m backend.audio.build_demo_cache path/to/track.mp3 --id demo-trap --title "Piesa Trap"
"""

import argparse
from pathlib import Path
import shutil
from typing import Optional

from backend.audio.pipeline import BACKEND_DIR, CACHE_DIR, analyze_track_file

UPLOADS_DIR = BACKEND_DIR / "static" / "uploads"


def build_demo_cache_entry(
    audio_path: Path,
    demo_id: str,
    title: Optional[str] = None,
    lyrics: Optional[str] = None,
    audio_url: Optional[str] = None,
) -> Path:
    """Analyze an audio file and save its JSON response in backend/cache/<demo_id>.json."""
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

    ext = audio_path.suffix.lower() or ".mp3"
    if audio_url is None:
        dest_audio = UPLOADS_DIR / f"{demo_id}{ext}"
        if audio_path.resolve() != dest_audio.resolve():
            shutil.copy2(audio_path, dest_audio)
        resolved_audio_url = f"/static/uploads/{dest_audio.name}"
    else:
        resolved_audio_url = audio_url

    display_title = (title or audio_path.stem).strip()
    result = analyze_track_file(
        file_path=audio_path,
        track_id=demo_id,
        title=display_title,
        audio_url=resolved_audio_url,
        lyrics=lyrics,
    )

    out_path = CACHE_DIR / f"{demo_id}.json"
    out_path.write_text(result.model_dump_json(indent=2), encoding="utf-8")
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Pre-compute Sonic DNA Instant Demo cache.")
    parser.add_argument("audio_path", type=Path, help="Path to local MP3/WAV track")
    parser.add_argument("--id", required=True, dest="demo_id", help="Demo identifier (e.g. demo-trap)")
    parser.add_argument("--title", default=None, help="Display track title")
    parser.add_argument("--lyrics", default=None, help="Optional lyrics text")
    parser.add_argument("--audio-url", default=None, help="Optional custom audio URL")
    args = parser.parse_args()

    out = build_demo_cache_entry(
        audio_path=args.audio_path,
        demo_id=args.demo_id,
        title=args.title,
        lyrics=args.lyrics,
        audio_url=args.audio_url,
    )
    print(f"Saved cached demo to {out}")


if __name__ == "__main__":
    main()
