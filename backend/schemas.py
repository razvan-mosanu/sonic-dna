"""Shared Pydantic schemas aligned with TEAM_ONBOARDING.md API contract."""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class SonicDNA(BaseModel):
    energy: float = Field(..., ge=0.0, le=1.0)
    melancholy: float = Field(..., ge=0.0, le=1.0)
    nostalgia: float = Field(..., ge=0.0, le=1.0)
    aggression: float = Field(..., ge=0.0, le=1.0)
    euphoria: float = Field(..., ge=0.0, le=1.0)


class TrackInfo(BaseModel):
    id: str
    title: str
    bpm: int
    duration_sec: int
    audio_url: str
    video_url: Optional[str] = None
    media_type: Optional[Literal["audio", "video"]] = None
    visual_mood: Optional[str] = None
    genre: Optional[str] = None
    mood_summary: Optional[str] = None
    energy_curve: Optional[List[float]] = None


class GraphNode(BaseModel):
    id: str
    label: str
    type: Literal["track", "community", "jury", "tag"]
    score: float = Field(..., ge=0.0, le=1.0)
    x: float
    y: float
    z: float
    group: Optional[str] = None


class GraphLink(BaseModel):
    source: str
    target: str
    weight: float = Field(..., ge=0.0, le=1.0)
    kind: Optional[Literal["primary", "affinity", "tag"]] = None


class HookSegment(BaseModel):
    start_sec: int = Field(..., ge=0)
    end_sec: int = Field(..., ge=0)
    reason: str
    section_label: Optional[str] = None


class AnalyzeResponse(BaseModel):
    track: TrackInfo
    sonic_dna: SonicDNA
    graph_nodes: List[GraphNode]
    graph_links: List[GraphLink]
    hooks_by_community: Dict[str, HookSegment]


class DemoItem(BaseModel):
    id: str
    title: str
    bpm: Optional[int] = None
    duration_sec: Optional[int] = None
    audio_url: Optional[str] = None
    top_community: Optional[str] = None


class DemosResponse(BaseModel):
    demos: List[DemoItem]


class ConceptRequest(BaseModel):
    track_title: str
    sonic_dna: SonicDNA
    community_id: str
    community_label: str
    hook: HookSegment


class StoryboardFrame(BaseModel):
    frame: int
    description: str
    image_url: str


class ViralConcept(BaseModel):
    id: str
    title: str
    trend_angle: str
    hook_overlay: str
    script: str
    caption: str
    hashtags: List[str]
    storyboard_frames: List[StoryboardFrame] = Field(default_factory=list)


class ConceptsResponse(BaseModel):
    community_id: str
    concepts: List[ViralConcept]
