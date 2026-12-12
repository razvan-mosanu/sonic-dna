"""Gemini-powered viral TikTok/Reels concept generator for Sonic DNA."""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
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
CONCEPTS_CACHE_DIR = BACKEND_DIR / "cache" / "concepts"

load_dotenv(BACKEND_DIR / ".env")

_PRIMARY_TEXT_MODEL = os.getenv("GEMINI_TEXT_MODEL", "gemini-3.1-flash-lite").strip()
TEXT_MODEL_CANDIDATES: tuple[str, ...] = tuple(
    dict.fromkeys(
        [
            _PRIMARY_TEXT_MODEL,
            "gemini-3.1-flash-lite",
            "gemini-3.5-flash",
            "gemini-3.5-flash-lite",
        ]
    )
)
_CONCEPTS_CACHE: dict[tuple[str, str, int, int], list[dict[str, Any]]] = {}

_JURY_METADATA: dict[str, dict[str, Any]] = {
    "jury-1": {
        "description": "A&R Label Scout looking for an instant hook, strong replay value, and clear artist identity.",
        "visual_aesthetic": "Modern recording studio mixing desk, moody warm backlight, artist testing unreleased track",
        "tiktok_tropes": ["Unreleased studio snippet", "First-listen reaction", "Why this chorus sticks"],
    },
    "jury-2": {
        "description": "TikTok Viral Lead focused on fast retention, beat-sync transitions, and easy fan replication.",
        "visual_aesthetic": "Dynamic vertical creator setup, crisp ring light contrast, bold movement synced to beat",
        "tiktok_tropes": ["Beat-drop transition challenge", "Relatable POV overlay", "Duet-ready hook"],
    },
    "jury-3": {
        "description": "Festival Promoter evaluating live crowd energy, stage drop impact, and singalong potential.",
        "visual_aesthetic": "Backstage looking toward bright festival stage lights and energetic crowd",
        "tiktok_tropes": ["Soundcheck to stage drop", "Live crowd jump POV", "Festival teaser"],
    },
}


def _concepts_cache_file(cleaned_title: str, community_id: str, hook_start: float, hook_end: float) -> Path:
    key_raw = f"{cleaned_title.lower()}|{community_id}|{int(hook_start)}|{int(hook_end)}"
    digest = hashlib.sha1(key_raw.encode("utf-8")).hexdigest()[:10]
    safe_comm = re.sub(r"[^a-zA-Z0-9_-]+", "-", community_id).strip("-") or "comm"
    return CONCEPTS_CACHE_DIR / f"{safe_comm}-{digest}.json"


def _read_disk_cache(cache_file: Path) -> list[dict[str, Any]] | None:
    if not cache_file.exists():
        return None
    try:
        payload = json.loads(cache_file.read_text(encoding="utf-8"))
        if isinstance(payload, list) and len(payload) == 3:
            return payload
    except Exception as exc:
        logger.warning("Failed reading concept cache %s: %s", cache_file.name, exc)
    return None


def _write_disk_cache(cache_file: Path, concepts: list[dict[str, Any]]) -> None:
    try:
        CONCEPTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(json.dumps(concepts, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as exc:
        logger.warning("Failed writing concept cache %s: %s", cache_file.name, exc)

_JUNK_DOMAINS_RE = re.compile(
    r"\b(?:www\.)?(?:vidssave|y2mate|ssyoutube|savefrom|snaptik|ssstik|ytmp3|yt1s|cobalt)\.[a-z]{2,6}\b",
    re.IGNORECASE,
)
_JUNK_TAGS_RE = re.compile(
    r"(?:\(|\[)?\b(?:videoclip\s+oficial|official\s+(?:music\s+)?video|official\s+audio|lyric\s+video|audio\s+oficial|lyrics|hd|hq|4k|2160p|1440p|1080p|720p|480p|360p|240p|144p)\b(?:\)|\])?",
    re.IGNORECASE,
)
_EXT_RE = re.compile(r"\.(?:mp3|wav|mp4|webm|m4a|ogg)$", re.IGNORECASE)


def clean_track_title(raw_title: str) -> str:
    """Strip downloader watermarks, video quality tags, and filename artifacts."""
    title = _EXT_RE.sub("", (raw_title or "").strip())
    title = _JUNK_DOMAINS_RE.sub(" ", title)
    title = _JUNK_TAGS_RE.sub(" ", title)
    title = title.replace("_", " ").replace("|", " ")
    title = re.sub(r"\s*[-–—]\s*$", "", title)
    title = re.sub(r"^\s*[-–—]\s*", "", title)
    title = re.sub(r"\s{2,}", " ", title).strip(" -–—_")
    return title or "Piesa Ta"


class GeneratedFrame(BaseModel):
    """Single storyboard frame produced by the LLM."""

    frame: int = Field(..., ge=1, le=3)
    description: str = Field(..., description="Short Romanian visual description of the shot.")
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
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            retry_options=types.HttpRetryOptions(attempts=1),
            timeout=11000,
        ),
    )


def _build_prompt(
    track_title: str,
    sonic_dna: dict[str, float],
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
    hook_reason: str,
) -> str:
    community_meta = load_communities_index().get(community_id) or _JURY_METADATA.get(community_id, {})
    community_desc = community_meta.get("description", community_label)
    aesthetic = community_meta.get("visual_aesthetic", "Cinematic moody short-form vertical video")
    tropes = ", ".join(community_meta.get("tiktok_tropes", [])) or "POV storytelling, beat-drop transition"

    duration = max(1, int(round(hook_end - hook_start)))
    dna_summary = ", ".join(f"{k}={v:.2f}" for k, v in sonic_dna.items())

    return f"""Ești un director creativ de TikTok & Reels care ajută artiștii din România să facă clipuri autentice, cinematice și cu retenție mare (fără clișee de marketing).

Generează EXACT 3 concepte distincte, gata de filmat cu telefonul pe un fragment muzical de {duration} secunde.

Context piesă & public țintă:
- Piesa: "{track_title}"
- Profil emoțional (0..1): {dna_summary}
- Public / estetică țintă: "{community_label}" — {community_desc}
- Atmosferă vizuală: {aesthetic}
- Formate care prind în nișa asta: {tropes}
- Momentul muzical ales: secunda {int(hook_start)} - {int(hook_end)} ({hook_reason})

Reguli obligatorii de calitate:
1. Returnează EXACT 3 concepte cu id-urile "concept-1", "concept-2", "concept-3":
   - Concept 1: POV emoțional / storytelling relatable (ceva ce simte ascultătorul în viața reală).
   - Concept 2: Tranziție vizuală sincronizată pe schimbarea de ritm / refren.
   - Concept 3: Cadru autentic, intim sau behind-the-scenes cu artistul (natural, nu regizat artificial).
2. INTERZIS să folosești cuvinte tehnice sau meta-etichete în textele finale (`hook_overlay`, `script`, `caption`): NU scrie „hook de 15s”, „BPM”, „Sonic DNA”, „micro-comunitate”, „call-to-action” sau denumirea în engleză a categoriei ca și cum ar fi un slogan artificial.
3. `hook_overlay` trebuie să fie scurt și percutant (5–11 cuvinte), exact ca textul alb pus peste un TikTok real (ex: „02:15. Orașul gol și piesa asta pe repeat.” sau „Așteaptă secunda 4 când intră refrenul.”).
4. `script` trebuie să fie concret, vizual și ușor de filmat cu telefonul, împărțit pe secunde (`Sec 0-3: ... Sec 3-8: ... Sec 8-{duration}: ...`) — descrie clar unghiul camerei, lumina și gestul.
5. `caption` trebuie să sune natural, scurt, ca scris de un artist adevărat pe TikTok (1–2 propoziții + maxim 1–2 emoji).
6. `hashtags` trebuie să conțină 4–5 hashtag-uri relevante (cu `#`).
7. Fiecare concept trebuie să aibă EXACT 3 `storyboard_frames` (`frame`: 1, 2, 3), cu `description` în română și `image_prompt` în engleză (fotografie cinematică 9:16, fără text în imagine).
"""


def _fallback_concepts(
    track_title: str,
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
) -> list[dict[str, Any]]:
    """Clean, natural fallback when all Gemini models are temporarily unavailable."""
    duration = max(10, int(round(hook_end - hook_start)))
    mid = duration // 2
    tag_slug = re.sub(r"[^a-z0-9]", "", community_id.lower()) or "music"

    community_presets: dict[str, dict[str, str]] = {
        "late-night": {
            "c1_title": "POV: Orașul la 2 noaptea după ultima conversație",
            "c1_hook": "Când conduci fără destinație doar ca să mai asculți o dată refrenul.",
            "c1_s1": "Filmare din interiorul mașinii spre parbriz, luminile stradale trecând în bokeh.",
            "c1_s2": "Cameră mutată ușor spre geamul lateral odată cu intrarea vocii.",
            "c1_s3": "Cadru larg cu bulevardul gol și titlul piesei discret jos.",
            "c1_cap": f"Piesa asta are un gust aparte după miezul nopții. 🌃 ({track_title})",
            "c2_hook": "Stai până intră refrenul la secunda 4.",
        },
        "gym-adrenaline": {
            "c1_title": "Setul greu când piesa lovește exact pe drop",
            "c1_hook": "Niciun cuvânt. Doar căștile și ultima repetare.",
            "c1_s1": "Cadru strâns pe mâini cu magneziu și respirație adâncă înainte de ridicare.",
            "c1_s2": "Tăietură rapidă pe drop, filmare de jos pentru impact maxim.",
            "c1_s3": "Slow-motion scurt după finalul setului, cameră nemișcată.",
            "c1_cap": f"Playlist nou de PR. {track_title} 🔥",
            "c2_hook": "Așteaptă drop-ul înainte să pui haltera jos.",
        },
        "heartbreak-pov": {
            "c1_title": "Mesajul pe care nu l-ai mai trimis niciodată",
            "c1_hook": "Unele piese par scrise direct din conversațiile tale vechi.",
            "c1_s1": "Close-up pe ecranul telefonului în cameră slab luminată, degetul ezitând pe butonul de trimitere.",
            "c1_s2": "Privire spre fereastra cu picături de ploaie când intră pasajul emotiv.",
            "c1_s3": "Telefonul pus cu fața în jos pe masă, cadru static 3 secunde.",
            "c1_cap": f"Pentru cine ți-a venit în minte la primele note? 🌧️ ({track_title})",
            "c2_hook": "Ascultă versul de la mijloc cu ochii închiși.",
        },
    }

    preset = community_presets.get(
        community_id,
        {
            "c1_title": f"POV: Exact starea pentru {community_label}",
            "c1_hook": f"Genul de piesă care schimbă complet atmosfera în {duration} secunde.",
            "c1_s1": f"Cadru de atmosferă specific {community_label}, lumină naturală sau ambientală.",
            "c1_s2": "Mișcare lentă de apropiere (push-in) sincronizată cu intrarea refrenului.",
            "c1_s3": f"Cadru larg de închidere cu titlul '{track_title}' afișat minimalist.",
            "c1_cap": f"Unde ați asculta prima dată '{track_title}'? 🎧",
            "c2_hook": "Așteaptă schimbarea de ritm de la mijloc...",
        },
    )

    return [
        {
            "id": "concept-1",
            "title": preset["c1_title"],
            "trend_angle": "POV atmosferic cu text minimalist",
            "hook_overlay": preset["c1_hook"],
            "script": (
                f"Sec 0-3: {preset['c1_s1']} "
                f"Sec 3-{mid}: {preset['c1_s2']} "
                f"Sec {mid}-{duration}: {preset['c1_s3']}"
            ),
            "caption": preset["c1_cap"],
            "hashtags": [f"#{tag_slug}", "#muzicaromaneasca", "#fyp", "#newmusic"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "description": preset["c1_s1"],
                    "image_prompt": f"Cinematic vertical 9:16 shot matching {community_label} aesthetic, moody lighting, no text",
                },
                {
                    "frame": 2,
                    "description": preset["c1_s2"],
                    "image_prompt": f"Close-up cinematic shot in {community_label} setting, shallow depth of field, no text",
                },
                {
                    "frame": 3,
                    "description": preset["c1_s3"],
                    "image_prompt": f"Wide atmospheric 9:16 shot for {community_label}, film grain, no text",
                },
            ],
        },
        {
            "id": "concept-2",
            "title": f"Tranziție pe beat: {track_title}",
            "trend_angle": "Beat-drop cut + schimbare de cadru",
            "hook_overlay": preset["c2_hook"],
            "script": (
                f"Sec 0-3: Cadru fix, lumină calmă, pregătind tensiunea înainte de intrare. "
                f"Sec 3-{mid}: Tăietură bruscă pe beat cu trecere în alt decor sau unghi larg (0.5x). "
                f"Sec {mid}-{duration}: Cadru dinamic în mișcare cu versul cheie pe ecran."
            ),
            "caption": f"Trecerea asta pe '{track_title}' dă dependență. 🔥",
            "hashtags": [f"#{tag_slug}", "#tiktokromania", "#beatdrop", "#fyp"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "description": "Cadru static de anticipare înainte de schimbarea de ritm",
                    "image_prompt": f"Minimalist anticipation frame for {community_label}, moody shadows, vertical 9:16, no text",
                },
                {
                    "frame": 2,
                    "description": "Tăietură bruscă pe beat cu mișcare dinamică de cameră",
                    "image_prompt": f"Dynamic motion blur shot in {community_label} environment, high contrast, vertical 9:16, no text",
                },
                {
                    "frame": 3,
                    "description": "Final expresiv în lumină cinematică",
                    "image_prompt": f"Vibrant final portrait shot in {community_label} vibe, cinematic lens flare, vertical 9:16, no text",
                },
            ],
        },
        {
            "id": "concept-3",
            "title": f"Moment autentic din spatele piesei '{track_title}'",
            "trend_angle": "Raw handheld + reacție naturală",
            "hook_overlay": f"Fragmentul meu preferat din '{track_title}'.",
            "script": (
                f"Sec 0-3: Filmare din mână (handheld) cu artistul ascultând piesa în căști sau la boxe. "
                f"Sec 3-{mid}: Reacție naturală, fără playback forțat, lăsând muzica să vorbească. "
                f"Sec {mid}-{duration}: Privire scurtă spre cameră și text cu numele piesei."
            ),
            "caption": f"Nu mă mai satur de partea asta din '{track_title}'. Voi ce ziceți? 👇",
            "hashtags": [f"#{tag_slug}", "#artistindependent", "#muzicanoua", "#reels"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "description": "Artistul ascultând piesa în căști într-o lumină caldă",
                    "image_prompt": "Authentic candid shot of music artist wearing headphones in warm light, vertical 9:16, no text",
                },
                {
                    "frame": 2,
                    "description": "Detaliu natural cu gestul mâinii sau expresia pe refren",
                    "image_prompt": "Close-up moody studio or night car reaction shot, vertical 9:16, no text",
                },
                {
                    "frame": 3,
                    "description": "Privire sinceră spre cameră la finalul fragmentului",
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
    """Generate 3 structured TikTok/Reels concepts using Gemini with multi-model fallback."""
    cleaned_title = clean_track_title(track_title)
    cache_key = (cleaned_title, community_id, int(hook_start), int(hook_end))
    if cache_key in _CONCEPTS_CACHE:
        return _CONCEPTS_CACHE[cache_key]

    disk_file = _concepts_cache_file(cleaned_title, community_id, hook_start, hook_end)
    disk_cached = _read_disk_cache(disk_file)
    if disk_cached is not None:
        _CONCEPTS_CACHE[cache_key] = disk_cached
        logger.info("Loaded viral concepts from disk cache (%s)", disk_file.name)
        return disk_cached

    client = _get_genai_client()
    if client is None:
        logger.warning("GEMINI_API_KEY missing; returning fallback viral concepts.")
        return _fallback_concepts(cleaned_title, community_id, community_label, hook_start, hook_end)

    prompt = _build_prompt(
        track_title=cleaned_title,
        sonic_dna=sonic_dna,
        community_id=community_id,
        community_label=community_label,
        hook_start=hook_start,
        hook_end=hook_end,
        hook_reason=hook_reason,
    )

    race_models = TEXT_MODEL_CANDIDATES[:2]
    last_exc: Exception | None = None

    def _call_model(model_name: str) -> tuple[str, list[dict[str, Any]]]:
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=ViralConceptsPayload,
                temperature=0.85,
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
        return model_name, concepts

    executor = ThreadPoolExecutor(max_workers=len(race_models))
    futures = [executor.submit(_call_model, m) for m in race_models]
    try:
        for future in as_completed(futures, timeout=12):
            try:
                winner_model, concepts = future.result()
                _CONCEPTS_CACHE[cache_key] = concepts
                _write_disk_cache(disk_file, concepts)
                logger.info(
                    "Generated viral concepts with model=%s for track=%s",
                    winner_model,
                    cleaned_title,
                )
                return concepts
            except Exception as exc:
                last_exc = exc
                logger.warning("Model call failed (%s)", exc)
    except Exception as exc:
        last_exc = exc
        logger.warning("Model race timed out (%s)", exc)
    finally:
        executor.shutdown(wait=False, cancel_futures=True)

    logger.error("Gemini models unavailable/timed out, using fallback. Last error: %s", last_exc)
    return _fallback_concepts(cleaned_title, community_id, community_label, hook_start, hook_end)
