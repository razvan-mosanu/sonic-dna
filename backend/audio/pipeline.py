"""End-to-end audio analysis pipeline, hash cache, and Instant Demo loader."""

from collections import OrderedDict
import hashlib
import json
from pathlib import Path
import threading
from typing import List, Optional, Tuple

from backend.audio.extractor import extract_audio_features
from backend.audio.hooks import select_hooks_by_community
from backend.audio.matcher import build_3d_graph, load_community_profiles
from backend.schemas import AnalyzeResponse, DemoItem, TrackInfo

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
CACHE_DIR = BACKEND_DIR / "cache"
MOCK_ANALYZE_PATH = ROOT_DIR / "shared" / "mock_analyze.json"

_MAX_MEMORY_CACHE = 32
_CACHE_LOCK = threading.Lock()
_ANALYSIS_CACHE: "OrderedDict[Tuple[str, str], AnalyzeResponse]" = OrderedDict()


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
) -> AnalyzeResponse:
    """Run feature extraction, community 3D matching, and 15s hook selection."""
    file_hash = _compute_file_sha256(file_path)
    lyrics_key = (lyrics or "").strip().lower()
    cache_key = (file_hash, lyrics_key)

    with _CACHE_LOCK:
        cached = _ANALYSIS_CACHE.get(cache_key)
        if cached is not None:
            _ANALYSIS_CACHE.move_to_end(cache_key)
            return _clone_for_track(cached, track_id=track_id, title=title, audio_url=audio_url)

    analysis = extract_audio_features(file_path, lyrics=lyrics)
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
    """List pre-computed Instant Demo entries stored in backend/cache/*.json."""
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

    if MOCK_ANALYZE_PATH.exists():
        try:
            data = json.loads(MOCK_ANALYZE_PATH.read_text(encoding="utf-8"))
            parsed = AnalyzeResponse.model_validate(data)
            if parsed.track.id not in seen_ids:
                demos.append(_to_demo_item(parsed.track.id, parsed))
        except Exception:
            pass

    return demos


def get_cached_demo(demo_id: str) -> Optional[AnalyzeResponse]:
    """Load a cached Instant Demo by demo_id, falling back to shared/mock_analyze.json."""
    safe_id = Path(demo_id).name
    if not safe_id or safe_id != demo_id:
        return None

    candidate = CACHE_DIR / f"{safe_id}.json"
    if candidate.exists():
        data = json.loads(candidate.read_text(encoding="utf-8"))
        return AnalyzeResponse.model_validate(data)

    if MOCK_ANALYZE_PATH.exists():
        data = json.loads(MOCK_ANALYZE_PATH.read_text(encoding="utf-8"))
        parsed = AnalyzeResponse.model_validate(data)
        if parsed.track.id == safe_id:
            return parsed

    return None
