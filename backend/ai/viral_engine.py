"""Gemini-powered viral TikTok/Reels concept generator for Sonic DNA."""

from __future__ import annotations

import json
import logging
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
COMMUNITIES_PATH = ROOT_DIR / "shared" / "communities.json"

load_dotenv(BACKEND_DIR / ".env")

DEFAULT_TEXT_MODEL = os.getenv("GEMINI_TEXT_MODEL", "gemini-3.5-flash-lite")


class GeneratedFrame(BaseModel):
    """Single storyboard frame produced by the LLM."""

    frame: int = Field(..., ge=1, le=3)
    description: str = Field(..., description="Short Romanian description of the shot for the artist UI.")
    image_prompt: str = Field(
        ...,
        description="Detailed English visual prompt for generating a 9:16 vertical cinematic storyboard frame.",
    )


class GeneratedConcept(BaseModel):
    """Single TikTok/Reels viral concept produced by the LLM."""

    id: str
    title: str
    trend_angle: str
    hook_overlay: str
    script: str
    caption: str
    hashtags: list[str]
    storyboard_frames: list[GeneratedFrame] = Field(..., min_length=3, max_length=3)


class ViralConceptsPayload(BaseModel):
    """Strict JSON schema returned by Gemini."""

    concepts: list[GeneratedConcept] = Field(..., min_length=3, max_length=3)


@lru_cache(maxsize=1)
def load_communities_index() -> dict[str, dict[str, Any]]:
    """Load micro-communities and jury profiles keyed by id."""
    if not COMMUNITIES_PATH.exists():
        logger.warning("communities.json not found at %s", COMMUNITIES_PATH)
        return {}
    data = json.loads(COMMUNITIES_PATH.read_text(encoding="utf-8"))
    items = data if isinstance(data, list) else data.get("communities", [])
    return {item["id"]: item for item in items if isinstance(item, dict) and "id" in item}


def _get_genai_client() -> genai.Client | None:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    return genai.Client(api_key=api_key)


def _build_prompt(
    track_title: str,
    sonic_dna: dict[str, float],
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
    hook_reason: str,
) -> str:
    community_meta = load_communities_index().get(community_id, {})
    community_desc = community_meta.get("description", community_label)
    aesthetic = community_meta.get("visual_aesthetic", "Cinematic moody short-form video aesthetic")
    tropes = ", ".join(community_meta.get("tiktok_tropes", [])) or "POV storytelling, beat-drop transition"

    duration = max(1, int(round(hook_end - hook_start)))
    dna_summary = ", ".join(f"{k}={v:.2f}" for k, v in sonic_dna.items())

    return f"""Ești un strateg viral de top pentru TikTok și Instagram Reels în industria muzicală din România.

Generează EXACT 3 concepte distincte, gata de filmat cu telefonul, pentru o piesă muzicală mapată pe o micro-comunitate specifică.

Date piesă:
- Titlu piesă: "{track_title}"
- Sonic DNA (0..1): {dna_summary}
- Micro-comunitate țintă: "{community_label}" (id: "{community_id}")
- Descriere comunitate: {community_desc}
- Estetică vizuală specifică: {aesthetic}
- Formate virale care prind aici: {tropes}
- Hook audio selectat: secunda {int(hook_start)} - {int(hook_end)} ({duration}s)
- Motivul hook-ului: {hook_reason}

Cerințe stricte:
1. Returnează EXACT 3 concepte cu id-urile "concept-1", "concept-2", "concept-3".
2. Fiecare concept trebuie să aibă un unghi diferit (ex: 1 = POV / Storytelling, 2 = Tranziție / Trend vizual pe beat, 3 = Raw / Behind-the-scenes / Reacție autentică).
3. Textele pentru artist (`title`, `hook_overlay`, `script`, `caption`, `description` din frame-uri) trebuie să fie în limba română, naturale, moderne (stil TikTok România).
4. `script` trebuie să fie structurat pe secunde pentru un clip de ~{duration} secunde (ex: "Sec 0-3: ... Sec 3-10: ... Sec 10-{duration}: ...").
5. `hashtags` trebuie să conțină 4-5 hashtag-uri relevante (cu `#`).
6. Fiecare concept trebuie să aibă EXACT 3 `storyboard_frames` (`frame`: 1, 2, 3), unde `image_prompt` este în engleză, descriind o scenă fotografică/cinematică clară (fără text în imagine), potrivită pentru format vertical 9:16.
"""


def _fallback_concepts(
    track_title: str,
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
    hook_reason: str,
) -> list[dict[str, Any]]:
    """Deterministic fallback when Gemini API is unavailable or rate-limited."""
    duration = max(10, int(round(hook_end - hook_start)))
    mid = duration // 2
    tag_slug = community_id.replace("-", "")
    return [
        {
            "id": "concept-1",
            "title": f"POV: Momentul exact pentru {community_label}",
            "trend_angle": "POV atmosferic + text overlay pe hook",
            "hook_overlay": f"Dacă simți vibe-ul de {community_label}, ascultă asta.",
            "script": (
                f"Sec 0-3: Cadru de atmosferă specific {community_label} cu textul de hook. "
                f"Sec 3-{mid}: Tranziție lentă sincronizată pe intrarea de la sec {int(hook_start)} ({hook_reason}). "
                f"Sec {mid}-{duration}: Reveal cu titlul piesei '{track_title}' și call-to-action."
            ),
            "caption": f"Piesa asta ('{track_title}') e făcută pentru {community_label}. Voi unde o ascultați? 🎧",
            "hashtags": [f"#{tag_slug}", "#muzicaromaneasca", "#fyp", "#newmusic"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "description": f"Cadru de deschidere în atmosfera {community_label}",
                    "image_prompt": f"Cinematic vertical 9:16 shot matching {community_label} aesthetic, moody lighting, no text",
                },
                {
                    "frame": 2,
                    "description": "Close-up expresiv sincronizat pe drop-ul audio",
                    "image_prompt": f"Close-up cinematic shot in {community_label} setting, dramatic lighting, shallow depth of field, no text",
                },
                {
                    "frame": 3,
                    "description": f"Cadru larg final cu energie pentru '{track_title}'",
                    "image_prompt": f"Wide atmospheric 9:16 shot for {community_label}, golden bokeh lights, cinematic film grain, no text",
                },
            ],
        },
        {
            "id": "concept-2",
            "title": f"Tranziție pe beat: {track_title}",
            "trend_angle": "Beat-drop cut + schimbare de perspectivă",
            "hook_overlay": "Așteaptă secunda 4...",
            "script": (
                f"Sec 0-3: Pregătire cadru static înainte de drop. "
                f"Sec 3-{mid}: Tăietură bruscă pe beat cu mișcare dinamică de cameră. "
                f"Sec {mid}-{duration}: Cadru final energetic cu versul principal pe ecran."
            ),
            "caption": f"Tranziția asta pe '{track_title}' lovește diferit 🔥",
            "hashtags": [f"#{tag_slug}", "#tiktokromania", "#beatdrop", "#fyp"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "description": "Cadru static de anticipare înainte de drop",
                    "image_prompt": f"Minimalist anticipation frame for {community_label}, moody shadows, vertical 9:16, no text",
                },
                {
                    "frame": 2,
                    "description": "Mișcare dinamică pe impactul beat-ului",
                    "image_prompt": f"Dynamic motion blur action shot in {community_label} environment, high contrast, vertical 9:16, no text",
                },
                {
                    "frame": 3,
                    "description": "Final luminos și memorabil",
                    "image_prompt": f"Vibrant final portrait shot in {community_label} vibe, cinematic lens flare, vertical 9:16, no text",
                },
            ],
        },
        {
            "id": "concept-3",
            "title": f"Povestea din spatele '{track_title}'",
            "trend_angle": "Raw studio / behind-the-scenes + lyric caption",
            "hook_overlay": f"Cum sună {community_label} într-un hook de {duration}s.",
            "script": (
                f"Sec 0-3: Filmare handheld cu artistul ascultând piesa în căști. "
                f"Sec 3-{mid}: Reacție autentică pe pasajul '{hook_reason}'. "
                f"Sec {mid}-{duration}: Întrebare directă pentru comunitate în comentarii."
            ),
            "caption": f"Sincer, pentru cine am scris '{track_title}'? Scrie în comentarii 👇",
            "hashtags": [f"#{tag_slug}", "#artistindependent", "#muzicanoua", "#reels"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "description": "Artistul în studio sau mașină cu căștile pe urechi",
                    "image_prompt": "Authentic candid shot of music artist wearing headphones in warm studio light, vertical 9:16, no text",
                },
                {
                    "frame": 2,
                    "description": "Detaliu pe ecranul cu waveform sau microfon",
                    "image_prompt": "Close-up of audio waveform on laptop screen and condenser microphone, moody lighting, vertical 9:16, no text",
                },
                {
                    "frame": 3,
                    "description": "Zâmbet / reacție autentică spre cameră",
                    "image_prompt": "Authentic portrait of young musician reacting to music in atmospheric room, cinematic 9:16, no text",
                },
            ],
        },
    ]


def generate_viral_concepts(
    track_title: str,
    sonic_dna: dict[str, float],
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
    hook_reason: str,
) -> list[dict[str, Any]]:
    """Generate 3 structured TikTok/Reels concepts using Gemini with strict JSON output."""
    client = _get_genai_client()
    if client is None:
        logger.warning("GEMINI_API_KEY missing; returning fallback viral concepts.")
        return _fallback_concepts(
            track_title, community_id, community_label, hook_start, hook_end, hook_reason
        )

    prompt = _build_prompt(
        track_title=track_title,
        sonic_dna=sonic_dna,
        community_id=community_id,
        community_label=community_label,
        hook_start=hook_start,
        hook_end=hook_end,
        hook_reason=hook_reason,
    )

    try:
        response = client.models.generate_content(
            model=DEFAULT_TEXT_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=ViralConceptsPayload,
                temperature=0.8,
            ),
        )
        parsed = ViralConceptsPayload.model_validate_json(response.text)
        concepts: list[dict[str, Any]] = []
        for idx, concept in enumerate(parsed.concepts, start=1):
            item = concept.model_dump()
            item["id"] = f"concept-{idx}"
            for f_idx, frame in enumerate(item["storyboard_frames"], start=1):
                frame["frame"] = f_idx
            concepts.append(item)
        return concepts
    except Exception as exc:
        logger.exception("Gemini concept generation failed, using fallback: %s", exc)
        return _fallback_concepts(
            track_title, community_id, community_label, hook_start, hook_end, hook_reason
        )
