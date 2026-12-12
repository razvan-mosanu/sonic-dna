"""End-to-end audio analysis pipeline, hash cache, and Instant Demo loader."""

from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import threading
from typing import Dict, List, Optional, Tuple

from backend.audio.extractor import apply_lyrics_to_analysis, extract_audio_features
from backend.audio.hooks import select_hooks_by_community
from backend.audio.lyrics_lookup import search_lrclib_candidates, select_best_lyrics
from backend.audio.matcher import build_3d_graph, load_community_profiles
from backend.schemas import AnalyzeResponse, DemoItem, HookSegment, SonicDNA, TrackInfo

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
CACHE_DIR = BACKEND_DIR / "cache"
MOCK_ANALYZE_PATH = ROOT_DIR / "shared" / "mock_analyze.json"

_MAX_MEMORY_CACHE = 32
_CACHE_LOCK = threading.Lock()
_ANALYSIS_CACHE: "OrderedDict[Tuple[str, str], AnalyzeResponse]" = OrderedDict()

# Instant Demo presets aligned with frontend/src/components/UploadHero.tsx
_BUILTIN_DEMO_PRESETS: Dict[str, Dict[str, object]] = {
    "demo-noapte-alba": {
        "title": "Noapte Albă (Demo Track)",
        "bpm": 124,
        "duration_sec": 195,
        "audio_url": "/demo-track.wav",
        "genre": "Synth-Pop / Melodic",
        "mood_summary": "Atmosferic, cinematic, ideal pentru cadre nocturne și storytelling vizual.",
        "sonic_dna": SonicDNA(energy=0.76, melancholy=0.44, nostalgia=0.72, aggression=0.24, euphoria=0.68),
    },
    "demo-808-bucharest": {
        "title": "808 BUCHAREST",
        "bpm": 142,
        "duration_sec": 182,
        "audio_url": "/demo-track.wav",
        "genre": "Trap / Hip-Hop",
        "mood_summary": "Sub-bass agresiv, percuție tăioasă, impact maxim pe car-bass & gym edits.",
        "sonic_dna": SonicDNA(energy=0.95, melancholy=0.12, nostalgia=0.18, aggression=0.91, euphoria=0.62),
    },
    "demo-ecoul-tau": {
        "title": "Ecoul Tău (Acoustic)",
        "bpm": 86,
        "duration_sec": 204,
        "audio_url": "/demo-track.wav",
        "genre": "Indie Pop / Ballad",
        "mood_summary": "Intim, vulnerabil, perfect pentru POV-uri melancolice și 35mm photo dumps.",
        "sonic_dna": SonicDNA(energy=0.36, melancholy=0.91, nostalgia=0.88, aggression=0.09, euphoria=0.26),
    },
    "demo-halo-0300": {
        "title": "HALO 03:00",
        "bpm": 132,
        "duration_sec": 198,
        "audio_url": "/demo-track.wav",
        "genre": "Electronic / Techno",
        "mood_summary": "Build-up hipnotic + drop de festival, strobo & lasere pentru club/rave.",
        "sonic_dna": SonicDNA(energy=0.92, melancholy=0.26, nostalgia=0.34, aggression=0.66, euphoria=0.94),
    },
}


def _compute_file_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _clone_for_track(
    cached: AnalyzeResponse,
    track_id: str,
    title: str,
    audio_url: str,
    video_url: Optional[str] = None,
    media_type: Optional[str] = None,
    visual_mood: Optional[str] = None,
) -> AnalyzeResponse:
    """Return a copy of a cached analysis updated with the current track metadata."""
    updated_nodes = [
        node.model_copy(update={"label": title or node.label})
        if node.type == "track"
        else node.model_copy()
        for node in cached.graph_nodes
    ]
    return AnalyzeResponse(
        track=TrackInfo(
            id=track_id,
            title=title,
            bpm=cached.track.bpm,
            duration_sec=cached.track.duration_sec,
            audio_url=audio_url,
            video_url=video_url,
            media_type=media_type or cached.track.media_type,
            visual_mood=visual_mood if visual_mood is not None else cached.track.visual_mood,
            genre=cached.track.genre,
            mood_summary=cached.track.mood_summary,
            energy_curve=list(cached.track.energy_curve) if cached.track.energy_curve else None,
        ),
        sonic_dna=cached.sonic_dna.model_copy(),
        graph_nodes=updated_nodes,
        graph_links=[link.model_copy() for link in cached.graph_links],
        hooks_by_community={
            cid: hook.model_copy() for cid, hook in cached.hooks_by_community.items()
        },
    )


def analyze_track_file(
    file_path: Path,
    track_id: str,
    title: str,
    audio_url: str,
    lyrics: Optional[str] = None,
    video_url: Optional[str] = None,
    media_type: str = "audio",
    visual_mood: Optional[str] = None,
) -> AnalyzeResponse:
    """Run feature extraction, optional parallel LRCLIB lookup, 3D matching, and 15s hooks."""
    file_hash = _compute_file_sha256(file_path)
    has_manual_lyrics = bool(lyrics and lyrics.strip())
    lyrics_key = (lyrics or "").strip().lower() if has_manual_lyrics else f"auto:{title.strip().lower()}"
    cache_key = (file_hash, lyrics_key)

    with _CACHE_LOCK:
        cached = _ANALYSIS_CACHE.get(cache_key)
        if cached is not None:
            _ANALYSIS_CACHE.move_to_end(cache_key)
            return _clone_for_track(
                cached,
                track_id=track_id,
                title=title,
                audio_url=audio_url,
                video_url=video_url,
                media_type=media_type,
                visual_mood=visual_mood,
            )

    if has_manual_lyrics:
        analysis = extract_audio_features(file_path, lyrics=lyrics)
    else:
        # Query LRCLIB concurrently with librosa so auto-lyrics add ~0 ms latency
        with ThreadPoolExecutor(max_workers=1) as pool:
            lyrics_future = pool.submit(search_lrclib_candidates, title)
            analysis = extract_audio_features(file_path, lyrics=None)
            try:
                candidates = lyrics_future.result(timeout=1.0)
            except Exception:
                candidates = []

        auto_lyrics = select_best_lyrics(
            candidates,
            title=title,
            duration_sec=analysis.duration_sec,
        )
        if auto_lyrics:
            apply_lyrics_to_analysis(analysis, auto_lyrics)
    profiles = load_community_profiles()

    graph_nodes, graph_links = build_3d_graph(
        track_title=title,
        track_dna=analysis.sonic_dna,
        profiles=profiles,
    )

    community_targets = {p.id: p.sonic_dna for p in profiles}
    hooks_by_community = select_hooks_by_community(analysis, community_targets)

    result = AnalyzeResponse(
        track=TrackInfo(
            id=track_id,
            title=title,
            bpm=analysis.bpm,
            duration_sec=analysis.duration_sec,
            audio_url=audio_url,
            video_url=video_url,
            media_type=media_type,
            visual_mood=visual_mood,
            genre=analysis.genre,
            mood_summary=analysis.mood_summary,
            energy_curve=analysis.energy_curve,
        ),
        sonic_dna=analysis.sonic_dna,
        graph_nodes=graph_nodes,
        graph_links=graph_links,
        hooks_by_community=hooks_by_community,
    )

    with _CACHE_LOCK:
        _ANALYSIS_CACHE[cache_key] = result
        _ANALYSIS_CACHE.move_to_end(cache_key)
        while len(_ANALYSIS_CACHE) > _MAX_MEMORY_CACHE:
            _ANALYSIS_CACHE.popitem(last=False)

    return result


def _build_preset_response(demo_id: str) -> Optional[AnalyzeResponse]:
    preset = _BUILTIN_DEMO_PRESETS.get(demo_id)
    if preset is None:
        return None

    profiles = load_community_profiles()
    dna = preset["sonic_dna"]
    assert isinstance(dna, SonicDNA)
    title = str(preset["title"])
    bpm = int(preset["bpm"])  # type: ignore[arg-type]
    duration_sec = int(preset["duration_sec"])  # type: ignore[arg-type]
    genre = str(preset["genre"])

    graph_nodes, graph_links = build_3d_graph(
        track_title=title,
        track_dna=dna,
        profiles=profiles,
    )

    hooks_by_community: Dict[str, HookSegment] = {}
    for idx, profile in enumerate(profiles):
        start_sec = 18 + (idx * 11) % max(15, duration_sec - 30)
        hooks_by_community[profile.id] = HookSegment(
            start_sec=start_sec,
            end_sec=start_sec + 15,
            reason=f"Hook optimizat pentru {profile.label} ({bpm} BPM · {genre})",
            section_label="Refren Principal" if idx % 2 == 0 else "Drop Dinamic",
        )

    return AnalyzeResponse(
        track=TrackInfo(
            id=demo_id,
            title=title,
            bpm=bpm,
            duration_sec=duration_sec,
            audio_url=str(preset["audio_url"]),
            genre=genre,
            mood_summary=str(preset["mood_summary"]),
        ),
        sonic_dna=dna,
        graph_nodes=graph_nodes,
        graph_links=graph_links,
        hooks_by_community=hooks_by_community,
    )


def _to_demo_item(demo_id: str, parsed: AnalyzeResponse) -> DemoItem:
    community_nodes = [n for n in parsed.graph_nodes if n.type == "community"]
    top_node = max(community_nodes, key=lambda n: n.score, default=None)
    return DemoItem(
        id=demo_id,
        title=parsed.track.title,
        bpm=parsed.track.bpm,
        duration_sec=parsed.track.duration_sec,
        audio_url=parsed.track.audio_url,
        top_community=top_node.label if top_node else None,
    )


def list_cached_demos() -> List[DemoItem]:
    """List pre-computed Instant Demo entries stored in backend/cache/*.json + presets."""
    demos: List[DemoItem] = []
    seen_ids = set()

    if CACHE_DIR.exists():
        for json_path in sorted(CACHE_DIR.glob("*.json")):
            try:
                data = json.loads(json_path.read_text(encoding="utf-8"))
                parsed = AnalyzeResponse.model_validate(data)
                demos.append(_to_demo_item(json_path.stem, parsed))
                seen_ids.add(json_path.stem)
            except Exception:
                continue

    for preset_id in _BUILTIN_DEMO_PRESETS:
        if preset_id in seen_ids:
            continue
        built = _build_preset_response(preset_id)
        if built is not None:
            demos.append(_to_demo_item(preset_id, built))
            seen_ids.add(preset_id)

    return demos


def get_cached_demo(demo_id: str) -> Optional[AnalyzeResponse]:
    """Load a cached Instant Demo by demo_id, falling back to built-in presets or mock."""
    safe_id = Path(demo_id).name
    if not safe_id or safe_id != demo_id:
        return None

    candidate = CACHE_DIR / f"{safe_id}.json"
    if candidate.exists():
        data = json.loads(candidate.read_text(encoding="utf-8"))
        return AnalyzeResponse.model_validate(data)

    preset_resp = _build_preset_response(safe_id)
    if preset_resp is not None:
        return preset_resp

    if MOCK_ANALYZE_PATH.exists():
        data = json.loads(MOCK_ANALYZE_PATH.read_text(encoding="utf-8"))
        parsed = AnalyzeResponse.model_validate(data)
        if parsed.track.id == safe_id:
            return parsed

    return None
