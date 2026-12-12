"""Cosine + distance matching against micro-communities and 3D graph projection."""

from dataclasses import dataclass
import json
import math
from pathlib import Path
from typing import Any, Dict, List, Literal, Tuple

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from backend.schemas import GraphLink, GraphNode, SonicDNA

ROOT_DIR = Path(__file__).resolve().parents[2]
SHARED_COMMUNITIES_PATH = ROOT_DIR / "shared" / "communities.json"


@dataclass(frozen=True)
class CommunityProfile:
    id: str
    label: str
    type: Literal["community", "jury"]
    sonic_dna: SonicDNA


# Fallback communities aligned with shared/communities.json
_DEFAULT_COMMUNITIES: Tuple[CommunityProfile, ...] = (
    CommunityProfile("late-night", "Late-Night Drive", "community", SonicDNA(energy=0.52, melancholy=0.52, nostalgia=0.88, aggression=0.20, euphoria=0.34)),
    CommunityProfile("main-character", "Main Character Energy", "community", SonicDNA(energy=0.84, melancholy=0.08, nostalgia=0.30, aggression=0.38, euphoria=0.90)),
    CommunityProfile("gym-adrenaline", "Gym Adrenaline", "community", SonicDNA(energy=0.98, melancholy=0.03, nostalgia=0.05, aggression=0.96, euphoria=0.60)),
    CommunityProfile("heartbreak-pov", "Heartbreak POV", "community", SonicDNA(energy=0.22, melancholy=0.97, nostalgia=0.86, aggression=0.06, euphoria=0.05)),
    CommunityProfile("festival-euphoria", "Festival Euphoria", "community", SonicDNA(energy=0.96, melancholy=0.06, nostalgia=0.32, aggression=0.44, euphoria=0.98)),
    CommunityProfile("sunset-rooftop", "Golden Hour Rooftop", "community", SonicDNA(energy=0.66, melancholy=0.12, nostalgia=0.82, aggression=0.04, euphoria=0.88)),
    CommunityProfile("underground-club", "Underground Club 03:00", "community", SonicDNA(energy=0.93, melancholy=0.24, nostalgia=0.16, aggression=0.72, euphoria=0.78)),
    CommunityProfile("nostalgic-2000s", "2000s Throwback Kid", "community", SonicDNA(energy=0.52, melancholy=0.44, nostalgia=0.98, aggression=0.06, euphoria=0.64)),
    CommunityProfile("street-cypher", "Street & Car Bass", "community", SonicDNA(energy=0.88, melancholy=0.12, nostalgia=0.14, aggression=0.94, euphoria=0.38)),
    CommunityProfile("coffee-focus", "Morning Coffee & Glow-Up", "community", SonicDNA(energy=0.44, melancholy=0.08, nostalgia=0.36, aggression=0.02, euphoria=0.74)),
    CommunityProfile("roadtrip-crew", "Roadtrip With The Crew", "community", SonicDNA(energy=0.85, melancholy=0.06, nostalgia=0.68, aggression=0.10, euphoria=0.95)),
    CommunityProfile("dark-romance", "Dark Romance / Villain Era", "community", SonicDNA(energy=0.68, melancholy=0.74, nostalgia=0.22, aggression=0.76, euphoria=0.18)),
    CommunityProfile("couple-edits", "Soft Couple Edits", "community", SonicDNA(energy=0.30, melancholy=0.24, nostalgia=0.78, aggression=0.02, euphoria=0.82)),
    CommunityProfile("gaming-montage", "Gaming & Clutch Edits", "community", SonicDNA(energy=0.95, melancholy=0.05, nostalgia=0.14, aggression=0.86, euphoria=0.76)),
    CommunityProfile("indie-art-house", "Film & Art Dump", "community", SonicDNA(energy=0.34, melancholy=0.82, nostalgia=0.94, aggression=0.08, euphoria=0.24)),
    CommunityProfile("acoustic-unplugged", "Acoustic & Live Session", "community", SonicDNA(energy=0.20, melancholy=0.68, nostalgia=0.88, aggression=0.02, euphoria=0.42)),
    CommunityProfile("lofi-study", "Deep Focus & Late Study", "community", SonicDNA(energy=0.14, melancholy=0.30, nostalgia=0.56, aggression=0.02, euphoria=0.20)),
    CommunityProfile("alt-rock-rebel", "Indie Rock & Garage Rebel", "community", SonicDNA(energy=0.88, melancholy=0.68, nostalgia=0.72, aggression=0.84, euphoria=0.40)),
    CommunityProfile("afro-summer-groove", "Beach Club & Summer Groove", "community", SonicDNA(energy=0.78, melancholy=0.04, nostalgia=0.22, aggression=0.12, euphoria=0.94)),
)

# Simulated jury profiles matching shared/mock_analyze.json
_DEFAULT_JURY_PROFILES: Tuple[CommunityProfile, ...] = (
    CommunityProfile("jury-1", "Juriu #1 · A&R Label", "jury", SonicDNA(energy=0.80, melancholy=0.25, nostalgia=0.52, aggression=0.34, euphoria=0.82)),
    CommunityProfile("jury-2", "Juriu #2 · TikTok Lead", "jury", SonicDNA(energy=0.86, melancholy=0.30, nostalgia=0.46, aggression=0.58, euphoria=0.76)),
    CommunityProfile("jury-3", "Juriu #3 · Festival Promoter", "jury", SonicDNA(energy=0.90, melancholy=0.14, nostalgia=0.42, aggression=0.40, euphoria=0.92)),
)

# Deterministic 5D -> 3D orthonormal-like projection basis for balanced 3D scatter
_PROJ_MATRIX = np.array(
    [
        [0.72, -0.35, -0.18, 0.52, 0.24],
        [-0.28, 0.68, 0.56, -0.32, 0.22],
        [0.42, -0.22, 0.48, -0.46, 0.58],
    ],
    dtype=np.float64,
)

# Obsidian-style semantic #tag hubs connecting related micro-communities
_TAG_HUBS: Tuple[Tuple[str, str, Tuple[str, ...]], ...] = (
    ("tag-nocturnal", "#nocturnal", ("late-night", "underground-club", "dark-romance", "heartbreak-pov", "lofi-study")),
    ("tag-bass-drop", "#bass-drop", ("gym-adrenaline", "street-cypher", "festival-euphoria", "gaming-montage", "underground-club", "alt-rock-rebel")),
    ("tag-cinematic", "#cinematic-pov", ("main-character", "late-night", "dark-romance", "indie-art-house", "sunset-rooftop", "alt-rock-rebel")),
    ("tag-euphoria", "#crowd-euphoria", ("festival-euphoria", "roadtrip-crew", "sunset-rooftop", "main-character", "afro-summer-groove")),
    ("tag-storytelling", "#emotional-lyrics", ("heartbreak-pov", "couple-edits", "nostalgic-2000s", "indie-art-house", "acoustic-unplugged")),
    ("tag-lifestyle", "#aesthetic-vlog", ("coffee-focus", "sunset-rooftop", "nostalgic-2000s", "roadtrip-crew", "couple-edits", "lofi-study", "afro-summer-groove")),
)


def _dna_to_vec(dna: SonicDNA) -> np.ndarray:
    return np.array(
        [dna.energy, dna.melancholy, dna.nostalgia, dna.aggression, dna.euphoria],
        dtype=np.float64,
    )


def _parse_profile_entry(
    entry: Dict[str, Any], default_type: Literal["community", "jury"] = "community"
) -> CommunityProfile:
    dna_raw = (
        entry.get("target_dna")
        or entry.get("sonic_dna")
        or {
            "energy": entry.get("energy", 0.5),
            "melancholy": entry.get("melancholy", 0.5),
            "nostalgia": entry.get("nostalgia", 0.5),
            "aggression": entry.get("aggression", 0.5),
            "euphoria": entry.get("euphoria", 0.5),
        }
    )
    node_type = entry.get("type", default_type)
    if node_type not in ("community", "jury"):
        node_type = default_type

    return CommunityProfile(
        id=str(entry["id"]),
        label=str(entry.get("label") or entry.get("name") or entry["id"]),
        type=node_type,
        sonic_dna=SonicDNA(**dna_raw),
    )


def load_community_profiles() -> List[CommunityProfile]:
    """Load communities from shared/communities.json and ensure jury profiles exist."""
    profiles: List[CommunityProfile] = []
    if SHARED_COMMUNITIES_PATH.exists():
        try:
            payload = json.loads(SHARED_COMMUNITIES_PATH.read_text(encoding="utf-8"))
            if isinstance(payload, list):
                for item in payload:
                    profiles.append(_parse_profile_entry(item))
            elif isinstance(payload, dict):
                for item in payload.get("communities", []):
                    profiles.append(_parse_profile_entry(item, "community"))
                for item in payload.get("jury_profiles", []):
                    profiles.append(_parse_profile_entry(item, "jury"))
                for item in payload.get("nodes", []):
                    profiles.append(_parse_profile_entry(item, "community"))
        except Exception:
            profiles = []

    if not profiles:
        profiles = list(_DEFAULT_COMMUNITIES)

    if not any(p.type == "jury" for p in profiles):
        profiles.extend(_DEFAULT_JURY_PROFILES)

    return profiles


def compute_similarity_score(track_dna: SonicDNA, target_dna: SonicDNA) -> float:
    """High-contrast centered cosine + Gaussian RBF proximity for sharp [0.08, 0.98] separation."""
    v1 = _dna_to_vec(track_dna)
    v2 = _dna_to_vec(target_dna)

    c1 = v1 - 0.5
    c2 = v2 - 0.5
    n1 = float(np.linalg.norm(c1))
    n2 = float(np.linalg.norm(c2))
    cos_centered = float(np.dot(c1, c2) / (n1 * n2)) if n1 > 1e-6 and n2 > 1e-6 else 0.0
    cos_norm = float(np.clip((cos_centered + 1.0) * 0.5, 0.0, 1.0))

    sq_dist = float(np.sum((v1 - v2) ** 2))
    rbf_sim = math.exp(-sq_dist / 0.40)

    blended = 0.38 * cos_norm + 0.62 * rbf_sim
    return round(float(np.clip(blended, 0.08, 0.98)), 3)


def _fibonacci_unit_vector(index: int, total: int) -> np.ndarray:
    """Evenly distributed 3D unit vector on a sphere using golden angle."""
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    y = 1.0 - (2.0 * (index + 0.5)) / max(1, total)
    radius = math.sqrt(max(0.0, 1.0 - y * y))
    theta = golden_angle * index
    return np.array([math.cos(theta) * radius, y, math.sin(theta) * radius], dtype=np.float64)


def build_3d_graph(
    track_title: str,
    track_dna: SonicDNA,
    profiles: List[CommunityProfile],
) -> Tuple[List[GraphNode], List[GraphLink]]:
    """Build 3D nodes & weighted links with closest matches orbiting nearer the track."""
    scored: List[Tuple[CommunityProfile, float]] = [
        (profile, compute_similarity_score(track_dna, profile.sonic_dna))
        for profile in profiles
    ]
    scored.sort(key=lambda pair: pair[1], reverse=True)

    nodes: List[GraphNode] = [
        GraphNode(
            id="track",
            label=track_title or "Piesa Ta",
            type="track",
            score=1.0,
            x=0.0,
            y=0.0,
            z=0.0,
        )
    ]
    links: List[GraphLink] = []

    total = len(scored)
    for idx, (profile, score) in enumerate(scored):
        centered = _dna_to_vec(profile.sonic_dna) - 0.5
        proj_dir = _PROJ_MATRIX @ centered
        norm = float(np.linalg.norm(proj_dir))
        if norm > 1e-6:
            proj_dir = proj_dir / norm
        else:
            proj_dir = np.array([1.0, 0.0, 0.0], dtype=np.float64)

        # Blend semantic 5D direction with Fibonacci sphere direction to prevent node collisions
        fib_dir = _fibonacci_unit_vector(idx, total)
        direction = 0.65 * proj_dir + 0.35 * fib_dir
        direction /= max(float(np.linalg.norm(direction)), 1e-6)

        radius = 10.0 + (1.0 - score) * 20.0
        x, y, z = (direction * radius).tolist()

        nodes.append(
            GraphNode(
                id=profile.id,
                label=profile.label,
                type=profile.type,
                score=score,
                x=round(float(x), 2),
                y=round(float(y), 2),
                z=round(float(z), 2),
                group="jury" if profile.type == "jury" else "community",
            )
        )
        links.append(
            GraphLink(
                source="track",
                target=profile.id,
                weight=score,
                kind="primary",
            )
        )

    community_profiles = [p for p in profiles if p.type == "community"]
    community_ids = {p.id for p in community_profiles}

    # Jury-to-top-community affinity links
    for jury in (p for p in profiles if p.type == "jury"):
        if community_profiles:
            best_comm = max(
                community_profiles,
                key=lambda c: compute_similarity_score(jury.sonic_dna, c.sonic_dna),
            )
            links.append(
                GraphLink(
                    source=jury.id,
                    target=best_comm.id,
                    weight=0.75,
                    kind="affinity",
                )
            )

    # Community-to-community affinity links for neighboring niches
    seen_pairs = set()
    for comm in community_profiles:
        neighbors = sorted(
            (
                (other, compute_similarity_score(comm.sonic_dna, other.sonic_dna))
                for other in community_profiles
                if other.id != comm.id
            ),
            key=lambda pair: pair[1],
            reverse=True,
        )[:2]
        for other, sim in neighbors:
            if sim < 0.72:
                continue
            pair_key = tuple(sorted((comm.id, other.id)))
            if pair_key in seen_pairs:
                continue
            seen_pairs.add(pair_key)
            links.append(
                GraphLink(
                    source=comm.id,
                    target=other.id,
                    weight=sim,
                    kind="affinity",
                )
            )

    # Obsidian #tag hubs on outer ring
    for idx, (tag_id, tag_label, target_ids) in enumerate(_TAG_HUBS):
        matched_targets = [cid for cid in target_ids if cid in community_ids]
        if not matched_targets:
            continue
        angle = (idx / len(_TAG_HUBS)) * math.pi * 2.0 + 0.15
        tag_radius = 34.0
        nodes.append(
            GraphNode(
                id=tag_id,
                label=tag_label,
                type="tag",
                score=0.65,
                x=round(math.cos(angle) * tag_radius, 2),
                y=round(math.sin(angle) * tag_radius, 2),
                z=round(12.0 if idx % 2 == 0 else -12.0, 2),
                group="tag",
            )
        )
        for cid in matched_targets:
            links.append(
                GraphLink(
                    source=tag_id,
                    target=cid,
                    weight=0.55,
                    kind="tag",
                )
            )

    return nodes, links
