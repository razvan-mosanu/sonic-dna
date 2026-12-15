"""FastAPI router for POST /api/generate-concepts (Omul 3 - AI Viral Engine)."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

try:
    from backend.ai.storyboard import attach_storyboard_images
    from backend.ai.viral_engine import generate_viral_concepts
except ImportError:
    from ai.storyboard import attach_storyboard_images
    from ai.viral_engine import generate_viral_concepts

router = APIRouter(tags=["concepts"])

DifficultyLevel = Literal["Easy (Telefon)", "Medium (Gimbal/Edit)", "Pro (Echipă)"]


class SonicDNA(BaseModel):
    """Five-dimensional emotional fingerprint of a track."""

    energy: float = Field(..., ge=0.0, le=1.0)
    melancholy: float = Field(..., ge=0.0, le=1.0)
    nostalgia: float = Field(..., ge=0.0, le=1.0)
    aggression: float = Field(..., ge=0.0, le=1.0)
    euphoria: float = Field(..., ge=0.0, le=1.0)


class HookSegment(BaseModel):
    """Optimal 15-second hook segment for the selected community."""

    start_sec: float = Field(..., ge=0.0)
    end_sec: float = Field(..., gt=0.0)
    reason: str
    section_label: str | None = None


class GenerateConceptsRequest(BaseModel):
    """Request body for POST /api/generate-concepts."""

    track_title: str
    track_genre: str | None = None
    track_bpm: float | None = None
    is_video: bool | None = None
    video_url: str | None = None
    visual_mood: str | None = None
    sonic_dna: SonicDNA
    community_id: str
    community_label: str
    hook: HookSegment


class StoryboardFrame(BaseModel):
    """Single visual frame in a concept's 3-frame storyboard."""

    frame: int
    description: str
    image_url: str
    timestamp_cue: str | None = None
    camera_move: str | None = None
    lighting: str | None = None


class ViralConcept(BaseModel):
    """Single TikTok/Reels concept returned to the frontend."""

    id: str
    title: str
    trend_angle: str
    hook_overlay: str
    script: str
    caption: str
    hashtags: list[str]
    storyboard_frames: list[StoryboardFrame]
    format_type: str | None = None
    retention_score: int | None = None
    difficulty: DifficultyLevel | None = None
    color_palette: list[str] | None = None
    audio_cue: str | None = None


class GenerateConceptsResponse(BaseModel):
    """Response body for POST /api/generate-concepts."""

    community_id: str
    concepts: list[ViralConcept]


@router.post("/generate-concepts", response_model=GenerateConceptsResponse)
def generate_concepts(payload: GenerateConceptsRequest) -> GenerateConceptsResponse:
    """Generate 3 TikTok/Reels concepts and 16:9 storyboard images for a track + community."""
    raw_concepts = generate_viral_concepts(
        track_title=payload.track_title,
        sonic_dna=payload.sonic_dna.model_dump(),
        community_id=payload.community_id,
        community_label=payload.community_label,
        hook_start=payload.hook.start_sec,
        hook_end=payload.hook.end_sec,
        hook_reason=payload.hook.reason,
        hook_section_label=payload.hook.section_label,
        track_genre=payload.track_genre,
        track_bpm=payload.track_bpm,
        visual_mood=payload.visual_mood,
        video_url=payload.video_url,
    )
    concepts_with_images = attach_storyboard_images(
        concepts=raw_concepts,
        track_title=payload.track_title,
        community_id=payload.community_id,
        community_label=payload.community_label,
        hook_start=payload.hook.start_sec,
        hook_end=payload.hook.end_sec,
        video_url=payload.video_url,
    )
    return GenerateConceptsResponse(
        community_id=payload.community_id,
        concepts=[ViralConcept.model_validate(c) for c in concepts_with_images],
    )
