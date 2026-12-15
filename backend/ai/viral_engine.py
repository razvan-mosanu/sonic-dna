"""Gemini-powered viral TikTok/Reels concept generator for Sonic DNA."""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
COMMUNITIES_PATH = ROOT_DIR / "shared" / "communities.json"
CONCEPTS_CACHE_DIR = BACKEND_DIR / "cache" / "concepts"
UPLOADS_DIR = BACKEND_DIR / "static" / "uploads"

load_dotenv(BACKEND_DIR / ".env")

_PRIMARY_TEXT_MODEL = os.getenv("GEMINI_TEXT_MODEL", "gemini-2.5-flash").strip()
TEXT_MODEL_CANDIDATES: tuple[str, ...] = tuple(
    dict.fromkeys(
        [
            _PRIMARY_TEXT_MODEL,
            "gemini-2.5-flash",
            "gemini-2.5-flash-lite",
            "gemini-2.0-flash",
            "gemini-3.1-flash-lite",
            "gemini-3.5-flash-lite",
            "gemini-3.5-flash",
        ]
    )
)
_WORKING_TEXT_MODEL: str | None = None
_CONCEPTS_CACHE: dict[tuple[str, str, int, int], list[dict[str, Any]]] = {}

DifficultyLiteral = Literal["Easy (Telefon)", "Medium (Gimbal/Edit)", "Pro (Echipă)"]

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

_JUNK_DOMAINS_RE = re.compile(
    r"\b(?:www\.)?(?:vidssave|y2mate|ssyoutube|savefrom|snaptik|ssstik|ytmp3|yt1s|cobalt)\.[a-z]{2,6}\b",
    re.IGNORECASE,
)
_JUNK_TAGS_RE = re.compile(
    r"(?:\(|\[)?\b(?:videoclip\s+oficial|official\s+(?:music\s+)?video|official\s+audio|lyric\s+video|audio\s+oficial|lyrics|hd|hq|4k|2160p|1440p|1080p|720p|480p|360p|240p|144p)\b(?:\)|\])?",
    re.IGNORECASE,
)
_EXT_RE = re.compile(r"\.(?:mp3|wav|mp4|webm|m4a|ogg|flac|mov)$", re.IGNORECASE)


def _slugify_upload(value: str) -> str:
    """Match analyze.py's _slugify logic to locate uploaded files."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", (value or "").strip().lower()).strip("-")
    return cleaned or "track"


def find_uploaded_media(raw_track_title: str, exts: set[str]) -> Path | None:
    """Locate the most recent uploaded media file matching raw_track_title in static/uploads."""
    if not UPLOADS_DIR.exists() or not raw_track_title:
        return None
    slug = _slugify_upload(_EXT_RE.sub("", raw_track_title))
    if not slug or slug == "track":
        return None
    prefix = f"{slug}-"
    matches = [
        p
        for p in UPLOADS_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in exts and p.stem.lower().startswith(prefix)
    ]
    if not matches:
        return None
    return max(matches, key=lambda p: p.stat().st_mtime)


def find_ffmpeg_bin() -> str:
    """Locate a working ffmpeg executable across PATH, WinGet, LocalAppData, and imageio_ffmpeg."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    winget_root = Path.home() / "AppData" / "Local" / "Microsoft" / "WinGet" / "Packages"
    if winget_root.exists():
        for match in winget_root.glob("Gyan.FFmpeg*/**/bin/ffmpeg.exe"):
            return str(match)
    local_bin = Path.home() / "AppData" / "Local" / "ffmpeg" / "bin" / "ffmpeg.exe"
    if local_bin.exists():
        return str(local_bin)
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


_LYRIC_QUOTE_RE = re.compile(r"„([^”]{3,100})”")


def _extract_lyric_quote(hook_reason: str) -> str | None:
    """Pull an LRC lyric snippet embedded in hook_reason (`... · „vers”`), if present."""
    match = _LYRIC_QUOTE_RE.search(hook_reason or "")
    return match.group(1).strip() if match else None


def _extract_hook_video_frames(
    raw_track_title: str,
    video_url: str | None,
    hook_start: float,
    hook_end: float,
) -> list[bytes]:
    """Extract up to 2 compact JPEG keyframes from an uploaded video hook for Gemini Vision."""
    video_path: Path | None = None
    if video_url:
        name = Path(video_url.split("?")[0]).name
        if name and (UPLOADS_DIR / name).is_file():
            video_path = UPLOADS_DIR / name
    if video_path is None:
        video_path = find_uploaded_media(raw_track_title, {".mp4", ".webm", ".mov", ".m4v"})
    if video_path is None:
        return []

    span = max(3.0, float(hook_end - hook_start))
    ffmpeg = find_ffmpeg_bin()
    frames: list[bytes] = []
    for frac in (0.25, 0.72):
        ts = max(0.0, float(hook_start) + span * frac)
        cmd = [
            ffmpeg,
            "-y",
            "-ss",
            f"{ts:.2f}",
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-vf",
            "scale=640:-2",
            "-q:v",
            "5",
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "pipe:1",
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, timeout=3, check=False)
            if proc.returncode == 0 and proc.stdout and len(proc.stdout) > 512:
                frames.append(proc.stdout)
        except Exception:
            continue
    return frames


def _extract_hook_audio_bytes(
    raw_track_title: str,
    hook_start: float,
    hook_end: float,
) -> bytes | None:
    """Cut the 15s hook as a compact mono MP3 buffer so Gemini can hear real lyrics & vocals."""
    audio_path = find_uploaded_media(raw_track_title, {".wav", ".mp3", ".m4a", ".ogg", ".flac"})
    if audio_path is None:
        return None
    duration = max(3.0, min(25.0, float(hook_end - hook_start)))
    cmd = [
        find_ffmpeg_bin(),
        "-y",
        "-ss",
        f"{max(0.0, float(hook_start)):.2f}",
        "-t",
        f"{duration:.2f}",
        "-i",
        str(audio_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-b:a",
        "48k",
        "-f",
        "mp3",
        "pipe:1",
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, timeout=4, check=False)
        if proc.returncode == 0 and proc.stdout and len(proc.stdout) > 512:
            return proc.stdout
    except Exception as exc:
        logger.debug("Hook audio slice skipped: %s", exc)
    return None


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


def _concepts_cache_file(
    cleaned_title: str,
    community_id: str,
    hook_start: float,
    hook_end: float,
) -> Path:
    # v2 cache key includes Director Studio rich fields
    key_raw = f"v2|{cleaned_title.lower()}|{community_id}|{int(hook_start)}|{int(hook_end)}"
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


class GeneratedFrame(BaseModel):
    """Single storyboard frame produced by the LLM with Director Studio metadata."""

    frame: int = Field(..., ge=1, le=3)
    description: str = Field(..., description="Short Romanian visual description of the shot (max 14 words).")
    timestamp_cue: str = Field(..., description="Time slice inside the 15s clip, e.g. '0:00–0:03'.")
    camera_move: str = Field(..., description="Short camera direction, e.g. 'Handheld Push-In', '0.5x Wide Cut'.")
    lighting: str = Field(..., description="Short lighting cue, e.g. 'Neon & Asfalt Ud', 'Warm Backlight'.")
    image_prompt: str = Field(
        ...,
        description="Detailed English visual prompt for a 16:9 cinematic storyboard frame without text.",
    )


class GeneratedConcept(BaseModel):
    """Single TikTok/Reels viral concept produced by the LLM."""

    id: str
    title: str
    trend_angle: str
    format_type: str = Field(..., description="Short format badge, e.g. 'POV Storytelling', 'Beat-Drop Cut', 'Raw Studio BTS'.")
    retention_score: int = Field(..., ge=76, le=98, description="Estimated hook retention percentage (76-98).")
    difficulty: DifficultyLiteral
    color_palette: list[str] = Field(..., min_length=3, max_length=3, description="3 hex color codes (#RRGGBB) for LUT mood.")
    audio_cue: str = Field(..., description="Short Romanian sync instruction tying camera cut to the audio moment.")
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
            timeout=13000,
        ),
    )


def _normalize_hex_palette(palette: list[str] | None, fallback_color: str = "#6366f1") -> list[str]:
    valid: list[str] = []
    for c in palette or []:
        c_str = str(c).strip()
        if re.fullmatch(r"#[0-9a-fA-F]{6}", c_str):
            valid.append(c_str.lower())
    defaults = [fallback_color, "#0ea5e9", "#1e1b4b"]
    while len(valid) < 3:
        valid.append(defaults[len(valid)])
    return valid[:3]


def _build_prompt(
    track_title: str,
    sonic_dna: dict[str, float],
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
    hook_reason: str,
    has_audio_clip: bool,
    video_frame_count: int = 0,
    hook_section_label: str | None = None,
    track_genre: str | None = None,
    track_bpm: float | None = None,
    visual_mood: str | None = None,
) -> str:
    community_meta = load_communities_index().get(community_id) or _JURY_METADATA.get(community_id, {})
    community_desc = community_meta.get("description", community_label)
    aesthetic = community_meta.get("visual_aesthetic", "Cinematic moody short-form video")
    tropes = ", ".join(community_meta.get("tiktok_tropes", [])) or "POV storytelling, beat-drop transition"
    comm_color = community_meta.get("color", "#6366f1")

    duration = max(1, int(round(hook_end - hook_start)))
    dna_summary = ", ".join(f"{k}={v:.2f}" for k, v in sonic_dna.items())
    lyric_quote = _extract_lyric_quote(hook_reason)
    bpm_val = int(round(track_bpm)) if track_bpm and track_bpm > 0 else 120
    bar_sec = round(240.0 / bpm_val, 1)

    extra_lines: list[str] = []
    if track_genre:
        extra_lines.append(f"- Gen muzical detectat: {track_genre}")
    extra_lines.append(f"- Tempo: {bpm_val} BPM (1 măsură 4/4 ≈ {bar_sec}s — sincronizează cut-urile pe măsură!)")
    if hook_section_label:
        extra_lines.append(f"- Secțiune muzicală: {hook_section_label}")
    if lyric_quote:
        extra_lines.append(f"- Vers sincronizat exact în acest hook: „{lyric_quote}”")
    if visual_mood:
        extra_lines.append(f"- Mood vizual videoclip existent: {visual_mood}")
    extra_block = ("\n" + "\n".join(extra_lines)) if extra_lines else ""

    multimodal_notes: list[str] = []
    if has_audio_clip:
        multimodal_notes.append(
            "ATENȚIE AUDIO MULTIMODAL: Am atașat fișierul audio real al acestor 15 secunde — ascultă timbrul, "
            "atacul tobelor, vocea/versurile și schimbarea exactă de dinamică."
        )
    if video_frame_count > 0:
        multimodal_notes.append(
            f"ATENȚIE VIDEO MULTIMODAL: Am atașat {video_frame_count} cadre reale din videoclipul artistului pe acest hook — "
            "aliniază `lighting`, `color_palette` și indicațiile regizorale cu estetica vizuală reală din cadre!"
        )
    audio_instruction = ("\n" + "\n".join(multimodal_notes)) if multimodal_notes else ""

    return f"""Ești un director creativ de TikTok & Reels care ajută artiștii din România să facă clipuri autentice, cinematice și cu retenție mare (fără clișee de marketing).

Generează EXACT 3 concepte distincte, gata de filmat cu telefonul pe un fragment muzical de {duration} secunde.{audio_instruction}

Context piesă & public țintă:
- Piesa: "{track_title}"
- Profil emoțional (0..1): {dna_summary}{extra_block}
- Public / estetică țintă: "{community_label}" (culoare accent {comm_color}) — {community_desc}
- Atmosferă vizuală: {aesthetic}
- Formate care prind în nișa asta: {tropes}
- Momentul muzical ales: secunda {int(hook_start)} - {int(hook_end)} ({hook_reason})

Reguli obligatorii de calitate:
1. Returnează EXACT 3 concepte cu id-urile "concept-1", "concept-2", "concept-3":
   - Concept 1: `format_type` = "POV Storytelling", `difficulty` = "Easy (Telefon)" — situație emoțională/relatable din viața reală.
   - Concept 2: `format_type` = "Beat-Drop Transition", `difficulty` = "Medium (Gimbal/Edit)" — tranziție vizuală sincronizată exact pe schimbarea de ritm/refren.
   - Concept 3: `format_type` = "Raw Artist Moment", `difficulty` = "Easy (Telefon)" — cadru intim, autentic, cu artistul (studio, mașină sau stradă).
2. INTERZIS limbajul cringe de marketing / AI-bait în `hook_overlay`, `script` sau `caption`:
   - NU scrie cuvinte tehnice sau meta-etichete: „hook de 15s”, „BPM”, „Sonic DNA”, „micro-comunitate”, „call-to-action”.
   - NU scrie clișee penibile gen „Voi ce simțiți? 👇”, „dă dependență”, „îți schimbă complet starea”, „stai până la secunda 4”, „lasă un comentariu”, „care e părerea ta?”, „exact starea pentru...”.
   - Fără spam de emoji (maxim 1 emoji discret sau 0).
3. `hook_overlay` trebuie să fie sec, credibil și scurt (4–8 cuvinte), cum scrie un om real pe TikTok (ex: „3:14 am, bulevardul gol”, „am șters mesajul de trei ori”, „testat pe boxe în mașină”).
4. `audio_cue` trebuie să fie o indicație scurtă de sincronizare muzicală în română (ex: „Cut brusc pe intrarea basului la secunda 4”).
5. `color_palette` trebuie să conțină EXACT 3 coduri hex `#RRGGBB` armonizate cu atmosfera conceptului.
6. `script` trebuie să fie concret și vizual, împărțit pe secunde (`Sec 0-3: ... Sec 3-8: ... Sec 8-{duration}: ...`).
7. `caption` trebuie să fie minimalist, natural, 3–10 cuvinte, fără întrebări forțate de engagement (0–1 emoji), iar `hashtags` să aibă 4–5 tag-uri relevante cu `#`.
8. Fiecare concept are EXACT 3 `storyboard_frames` (`frame`: 1, 2, 3) cu:
   - `timestamp_cue`: intervalul cadrului (ex: "0:00–0:03", "0:03–0:09", "0:09–0:{duration:02d}")
   - `camera_move`: mișcarea camerei în 2–3 cuvinte (ex: "Handheld Push-In", "0.5x Wide Cut", "Static Close-Up")
   - `lighting`: lumina în 2–3 cuvinte în română (ex: "Neon & Asfalt Ud", "Contre-Jour Cald", "Umbre Nocturne")
   - `description`: descriere vizuală clară în română (maxim 14 cuvinte)
   - `image_prompt`: prompt fotografic 16:9 cinematic în engleză (fără text în imagine).
"""


def _fallback_concepts(
    track_title: str,
    community_id: str,
    community_label: str,
    hook_start: float,
    hook_end: float,
    sonic_dna: dict[str, float] | None = None,
    hook_reason: str = "",
    hook_section_label: str | None = None,
    track_bpm: float | None = None,
    visual_mood: str | None = None,
) -> list[dict[str, Any]]:
    """Track-aware, BPM-synced, lyric-aware Director Studio engine when Gemini is offline."""
    duration = max(10, int(round(hook_end - hook_start)))
    mid = duration // 2
    tag_slug = re.sub(r"[^a-z0-9]", "", community_id.lower()) or "music"
    comm_color = (load_communities_index().get(community_id) or {}).get("color", "#6366f1")

    community_presets: dict[str, dict[str, Any]] = {
        "late-night": {
            "c1_title": "3:14 AM · Ultimul drum spre casă",
            "c1_hook": "3:14 am, bulevardul gol și volumul puțin mai tare.",
            "c1_s1": "Interior mașină spre parbriz, luminile semafoarelor trecând în bokeh pe geam.",
            "c1_s2": "Cameră mutată lent spre oglinda laterală odată cu intrarea vocii.",
            "c1_s3": "Cadru larg cu bulevardul gol și luminile roșii în depărtare.",
            "c1_cap": f"{track_title} · după miezul nopții",
            "c2_hook": "geamul jos pe segmentul ăsta",
            "palette": ["#38bdf8", "#1e1b4b", "#f43f5e"],
            "lighting": "Neon & Asfalt Ud",
        },
        "main-character": {
            "c1_title": "Mers prin oraș pe refren",
            "c1_hook": "mersul ăla când îți intră fix partea asta pe căști.",
            "c1_s1": "Tracking din spate pe trotuar, lumină de seară și pas sigur.",
            "c1_s2": "Trecere în profil (0.5x) pe intrarea ritmului principal.",
            "c1_s3": "Oprire scurtă la trecerea de pietoni, privire laterală relaxată.",
            "c1_cap": f"fără grabă azi · {track_title}",
            "c2_hook": "schimbare de cadru fix pe beat",
            "palette": ["#c084fc", "#1e1b4b", "#38bdf8"],
            "lighting": "Contre-Jour Urban",
        },
        "gym-adrenaline": {
            "c1_title": "Ultimul set · fără pauză",
            "c1_hook": "ultimul set, căștile pe cap, zero distragere.",
            "c1_s1": "Close-up pe mâini și priză pe bară, lumină dură de sus.",
            "c1_s2": "Cut scurt din unghi jos exact pe lovitura de bas.",
            "c1_s3": "Slow-motion 2 secunde după repetarea finală, fără efecte inutile.",
            "c1_cap": f"în playlistul de sală · {track_title}",
            "c2_hook": "când lovește basul pe ultima repetare",
            "palette": ["#fb7185", "#0f172a", "#ef4444"],
            "lighting": "Contrast Dur Top-Down",
        },
        "heartbreak-pov": {
            "c1_title": "Draft-ul care a rămas netrimis",
            "c1_hook": "am șters mesajul ăla de trei ori azi.",
            "c1_s1": "Ecran de telefon în cameră întunecată, cursorul clipind pe un text neterminat.",
            "c1_s2": "Privire spre fereastra cu ploaie când intră vocea.",
            "c1_s3": "Telefonul lăsat cu fața în jos pe masă, cadru fix.",
            "c1_cap": f"fără descriere · {track_title}",
            "c2_hook": "liniștea de dinainte să intre versul",
            "palette": ["#60a5fa", "#172554", "#94a3b8"],
            "lighting": "Lumină Rece Ecran",
        },
        "festival-euphoria": {
            "c1_title": "Energie de scenă mare",
            "c1_hook": "genul de refren pe care îl strigi din primul rând.",
            "c1_s1": "Cadru larg cu lumini și siluete în mișcare înainte de drop.",
            "c1_s2": "Zoom-out rapid 0.5x exact când explodează instrumentalul.",
            "c1_s3": "Secvențe scurte de 1 secundă sincronizate pe kick.",
            "c1_cap": f"sună a vară live · {track_title}",
            "c2_hook": "drop-ul ăsta pe sistem mare",
            "palette": ["#facc15", "#1e1b4b", "#38bdf8"],
            "lighting": "Lasere & Contre-Jour",
        },
        "sunset-rooftop": {
            "c1_title": "19:45 · Golden hour pe acoperiș",
            "c1_hook": "19:45, cer portocaliu și zero notificări.",
            "c1_s1": "Siluete pe balcon sau acoperiș cu soarele jos în fundal.",
            "c1_s2": "Panoramare lentă peste blocuri pe intrarea melodiei.",
            "c1_s3": "Detaliu cald cu lumină aurie și lens flare discret.",
            "c1_cap": f"apusul de azi · {track_title}",
            "c2_hook": "lumina de la 8 seara",
            "palette": ["#fb923c", "#431407", "#fde68a"],
            "lighting": "Golden Hour Cald",
        },
        "underground-club": {
            "c1_title": "03:00 · Sub-bass & zero blitz",
            "c1_hook": "03:00, sub-bass și lumini roșii în fundal.",
            "c1_s1": "Cadru întunecat, ușor granulat, cu lumină strobo subtilă.",
            "c1_s2": "Tăietură seacă pe kick, mișcare handheld apropiată.",
            "c1_s3": "Siluetă în fum și reflexii pe perete, fără filtre artificiale.",
            "c1_cap": f"sună mai tare pe sistem · {track_title}",
            "c2_hook": "tăietură pe fiecare kick",
            "palette": ["#f43f5e", "#09090b", "#6366f1"],
            "lighting": "Strobo Roșu & Umbre",
        },
        "nostalgic-2000s": {
            "c1_title": "Filmări vechi din galerie",
            "c1_hook": "clipuri din vară pe care le-am găsit abia acum.",
            "c1_s1": "Montaj 4:3 sau camcorder cu 3 clipuri scurte din oraș.",
            "c1_s2": "Trecere pe o filmare din mașină cu granulație caldă.",
            "c1_s3": "Cadru final ușor blurat, ca o amintire pe casetă.",
            "c1_cap": f"parcă era ieri · {track_title}",
            "c2_hook": "arhiva din telefon pe piesa asta",
            "palette": ["#a78bfa", "#2e1065", "#fbbf24"],
            "lighting": "Tonuri Retro Calde",
        },
        "street-cypher": {
            "c1_title": "Test de boxe în mașină",
            "c1_hook": "geamul jos, testat direct pe boxe în mașină.",
            "c1_s1": "Unghi jos lângă mașină, lumini de parcare noaptea.",
            "c1_s2": "Cut sec în interior pe intrarea de bas, cameră 0.5x.",
            "c1_s3": "Cadru stabil pe bord și asfaltul luminat în față.",
            "c1_cap": f"bass check · {track_title}",
            "c2_hook": "când intră 808-ul în mașină",
            "palette": ["#ef4444", "#0a0a0a", "#f59e0b"],
            "lighting": "Parcare Nocturnă",
        },
        "coffee-focus": {
            "c1_title": "Dimineață lentă · cafea și căști",
            "c1_hook": "cafeaua de dimineață înainte să înceapă haosul.",
            "c1_s1": "Close-up pe ceașca de cafea în lumină naturală de fereastră.",
            "c1_s2": "Cadru curat cu biroul sau mers lejer spre cafenea.",
            "c1_s3": "Detaliu minimalist cu lumina de dimineață pe masă.",
            "c1_cap": f"dimineața începe cu {track_title}",
            "c2_hook": "rutina de 8 dimineața",
            "palette": ["#34d399", "#064e3b", "#f8fafc"],
            "lighting": "Lumină Naturală Fereastră",
        },
        "roadtrip-crew": {
            "c1_title": "400 km și același refren",
            "c1_hook": "400 km pe autostradă și piesa asta pe repeat.",
            "c1_s1": "Filmare din bancheta din spate cu drumul liber în față.",
            "c1_s2": "Trecere pe geamul deschis cu peisajul în viteză.",
            "c1_s3": "Oprire scurtă la benzinărie la apus, cadru natural cu gașca.",
            "c1_cap": f"drum lung · {track_title}",
            "c2_hook": "geamurile jos pe refren",
            "palette": ["#2dd4bf", "#0f172a", "#fb923c"],
            "lighting": "Lumină Apus Autostradă",
        },
        "dark-romance": {
            "c1_title": "Estetică noir · cadru lent",
            "c1_hook": "nu-i o piesă pe care o pui doar pe fundal.",
            "c1_s1": "Close-up în lumină difuză, umbre adânci și mișcare lentă.",
            "c1_s2": "Trecere discretă în slow-motion pe schimbarea de armonie.",
            "c1_s3": "Cadru sobru pe hol sau stradă noaptea, contrast curat.",
            "c1_cap": f"mood de seară · {track_title}",
            "c2_hook": "tensiunea de dinainte de refren",
            "palette": ["#e879f9", "#18181b", "#4c1d95"],
            "lighting": "Low-Key & Umbre",
        },
        "couple-edits": {
            "c1_title": "15 secunde din noi doi",
            "c1_hook": "momentele scurte pe care le păstrăm doar în galerie.",
            "c1_s1": "Două cadre calde, naturale, fără regie vizibilă.",
            "c1_s2": "Trecere lină pe refren cu mișcare ușoară din mână.",
            "c1_s3": "Cadru intim în lumină de seară, fade simplu la final.",
            "c1_cap": f"{track_title}",
            "c2_hook": "două cadre simple pe refren",
            "palette": ["#f472b6", "#3b0764", "#fde68a"],
            "lighting": "Lumină Caldă Intimă",
        },
        "gaming-montage": {
            "c1_title": "Sync curat pe beat",
            "c1_hook": "edit sincronizat la milisecundă pe drop.",
            "c1_s1": "Setup scurt de 2–3 secunde înainte de impact.",
            "c1_s2": "Speed-ramp și tăietură exactă pe fiecare accent de ritm.",
            "c1_s3": "Flash subtil și închidere seacă pe ultima lovitură.",
            "c1_cap": f"beat sync · {track_title}",
            "c2_hook": "tăietură exact pe drop",
            "palette": ["#22d3ee", "#09090b", "#a855f7"],
            "lighting": "RGB Contrast Rece",
        },
        "indie-art-house": {
            "c1_title": "Photo dump 35mm în 15s",
            "c1_hook": "cadre pe film care n-au mai ajuns în feed.",
            "c1_s1": "Cadru static pe arhitectură, fereastră sau stradă goală.",
            "c1_s2": "Succesiune de 4 fotografii 35mm tăiate curat pe puls.",
            "c1_s3": "Cadru final aerisit, text mic fără efecte stridente.",
            "c1_cap": f"35mm · {track_title}",
            "c2_hook": "cadre tăiate pe ritm",
            "palette": ["#94a3b8", "#0f172a", "#e2e8f0"],
            "lighting": "Lumină Difuză 35mm",
        },
        "acoustic-unplugged": {
            "c1_title": "Sesiune live · un singur take",
            "c1_hook": "fără edit, un singur cadru și piesa curată.",
            "c1_s1": "Cameră fixă în cameră sau studio, lumină caldă de lampă.",
            "c1_s2": "Apropiere ușoară pe instrument sau voce pe refren.",
            "c1_s3": "Final liniștit, păstrând 1 secundă de ambianță naturală.",
            "c1_cap": f"un singur take · {track_title}",
            "c2_hook": "versiunea simplă, fără artificii",
            "palette": ["#d97706", "#1c1917", "#fef3c7"],
            "lighting": "Lampă Caldă Studio",
        },
        "lofi-study": {
            "c1_title": "Birou noaptea · focus",
            "c1_hook": "ora 23:00, lampa aprinsă și zero grabă.",
            "c1_s1": "Cadru static pe birou, laptop și lumină caldă pe perete.",
            "c1_s2": "Detaliu cu ploaia pe geam sau notițe în caiet.",
            "c1_s3": "Loop curat care se leagă natural de prima secundă.",
            "c1_cap": f"focus de seară · {track_title}",
            "c2_hook": "loop liniștit de noapte",
            "palette": ["#818cf8", "#1e1b4b", "#cbd5e1"],
            "lighting": "Lampă Birou Low-Key",
        },
        "alt-rock-rebel": {
            "c1_title": "Filmare brută · energie live",
            "c1_hook": "fără filtru, filmat din mână pe volum maxim.",
            "c1_s1": "Cadru handheld ușor mișcat, estetică brută alb-negru sau contrast mare.",
            "c1_s2": "Cut-uri rapide pe intrarea tobelor și chitarei.",
            "c1_s3": "Zoom-in rapid și oprire bruscă la finalul frazei.",
            "c1_cap": f"volum maxim · {track_title}",
            "c2_hook": "intrarea de tobe de aici",
            "palette": ["#dc2626", "#09090b", "#f8fafc"],
            "lighting": "Contrast Dur Alb-Negru",
        },
        "afro-summer-groove": {
            "c1_title": "Vibe de seară caldă",
            "c1_hook": "ritmul ăsta cere o seară caldă afară.",
            "c1_s1": "Mișcare relaxată prin oraș sau pe terasă în lumină de apus.",
            "c1_s2": "Panoramare fluidă sincronizată cu percuția.",
            "c1_s3": "Cadru natural cu prieteni, culori calde și ritm constant.",
            "c1_cap": f"groove de seară · {track_title}",
            "c2_hook": "percuția asta pe apus",
            "palette": ["#10b981", "#064e3b", "#fbbf24"],
            "lighting": "Lumină Caldă Terasă",
        },
    }

    preset = community_presets.get(
        community_id,
        {
            "c1_title": f"{community_label} · 15 secunde curate",
            "c1_hook": f"fragmentul din {track_title} care chiar prinde.",
            "c1_s1": f"Cadru simplu și autentic în atmosfera {community_label}, fără regie forțată.",
            "c1_s2": "Apropiere discretă sincronizată cu schimbarea de energie din piesă.",
            "c1_s3": "Cadru larg curat pe finalul frazei muzicale.",
            "c1_cap": f"{track_title} · {community_label.lower()}",
            "c2_hook": "tăietură curată exact pe ritm",
            "palette": _normalize_hex_palette([comm_color, "#0ea5e9", "#0f172a"], comm_color),
            "lighting": "Lumină Naturală",
        },
    )

    dna = sonic_dna or {}
    energy = float(dna.get("energy", 0.6))
    aggression = float(dna.get("aggression", 0.4))
    melancholy = float(dna.get("melancholy", 0.4))
    euphoria = float(dna.get("euphoria", 0.5))

    bpm_int = int(round(track_bpm)) if track_bpm and track_bpm > 0 else 120
    bar_sec = 240.0 / max(60, min(200, bpm_int))  # 1 bar in 4/4
    cut_1 = max(2, min(4, int(round(bar_sec * (2 if bpm_int >= 128 else 1)))))
    cut_2 = max(cut_1 + 3, min(duration - 3, int(round(cut_1 + bar_sec * 2))))

    t1 = f"0:00–0:{cut_1:02d}"
    t2 = f"0:{cut_1:02d}–0:{cut_2:02d}"
    t3 = f"0:{cut_2:02d}–0:{duration:02d}"

    lyric_quote = _extract_lyric_quote(hook_reason)
    sec_tag = (hook_section_label or "").strip()
    detected_lighting = (visual_mood.split("·")[0].strip() if visual_mood else "") or preset["lighting"]

    # Dynamic retention scoring so Răzvan's single-best-treatment selector picks the format
    # that genuinely fits this track's acoustics, BPM, and target niche!
    high_impact_niches = {
        "gym-adrenaline", "gaming-montage", "street-cypher", "festival-euphoria",
        "underground-club", "alt-rock-rebel", "jury-2", "jury-3",
    }
    raw_session_niches = {"acoustic-unplugged", "jury-1", "lofi-study"}
    is_drop_heavy = (
        community_id in high_impact_niches
        or energy >= 0.76
        or aggression >= 0.68
        or any(k in sec_tag.lower() for k in ("drop", "percuție", "808", "peak"))
    )
    is_intimate_raw = community_id in raw_session_niches or (melancholy >= 0.68 and energy <= 0.48)

    if is_drop_heavy and not is_intimate_raw:
        r_pov, r_drop, r_raw = 89, min(97, int(round(91 + energy * 4 + euphoria * 2))), 86
    elif is_intimate_raw:
        r_pov, r_drop, r_raw = 91, 85, min(96, int(round(92 + melancholy * 4)))
    else:
        r_pov, r_drop, r_raw = min(96, int(round(91 + max(melancholy, euphoria) * 4))), 90, 88

    if lyric_quote:
        pov_cue = f'Intrare pe versul „{lyric_quote}” · tăietură lină la 0:{cut_1:02d} ({bpm_int} BPM)'
        raw_overlay = f"„{lyric_quote}”"
    else:
        sec_hint = f" ({sec_tag})" if sec_tag else ""
        pov_cue = f"Intrare pe primele măsuri{sec_hint}, schimbare de cadru la 0:{cut_1:02d} ({bpm_int} BPM)"
        raw_overlay = f"fragmentul meu preferat din {track_title}."

    drop_cue = (
        f"Match-cut exact pe măsura de la 0:{cut_1:02d} ({bpm_int} BPM"
        + (f" · {sec_tag}" if sec_tag else "")
        + ")"
    )

    return [
        {
            "id": "concept-1",
            "title": preset["c1_title"],
            "trend_angle": "POV atmosferic cu text minimalist",
            "format_type": "POV Storytelling",
            "retention_score": r_pov,
            "difficulty": "Easy (Telefon)",
            "color_palette": preset["palette"],
            "audio_cue": pov_cue,
            "hook_overlay": preset["c1_hook"],
            "script": (
                f"Sec 0-{cut_1}: {preset['c1_s1']} "
                f"Sec {cut_1}-{cut_2}: {preset['c1_s2']} "
                f"Sec {cut_2}-{duration}: {preset['c1_s3']}"
            ),
            "caption": preset["c1_cap"],
            "hashtags": [f"#{tag_slug}", "#muzicaromaneasca", "#fyp", "#newmusic"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "timestamp_cue": t1,
                    "camera_move": "Static Wide POV",
                    "lighting": detected_lighting,
                    "description": preset["c1_s1"],
                    "image_prompt": f"Cinematic 16:9 shot matching {community_label} aesthetic, moody lighting, no text",
                },
                {
                    "frame": 2,
                    "timestamp_cue": t2,
                    "camera_move": "Slow Push-In",
                    "lighting": detected_lighting,
                    "description": preset["c1_s2"],
                    "image_prompt": f"Medium cinematic 16:9 shot in {community_label} setting, shallow depth of field, no text",
                },
                {
                    "frame": 3,
                    "timestamp_cue": t3,
                    "camera_move": "Handheld Drift",
                    "lighting": preset["lighting"],
                    "description": preset["c1_s3"],
                    "image_prompt": f"Atmospheric 16:9 closing shot for {community_label}, film grain, no text",
                },
            ],
        },
        {
            "id": "concept-2",
            "title": f"{preset['c1_title'].split('·')[0].strip()} · Cut la {bpm_int} BPM",
            "trend_angle": "Beat-drop match-cut sincronizat pe măsură",
            "format_type": "Beat-Drop Transition",
            "retention_score": r_drop,
            "difficulty": "Medium (Gimbal/Edit)",
            "color_palette": preset["palette"],
            "audio_cue": drop_cue,
            "hook_overlay": preset["c2_hook"],
            "script": (
                f"Sec 0-{cut_1}: {preset['c1_s1']} "
                f"Sec {cut_1}-{cut_2}: Match-cut brusc la 0:{cut_1:02d} ({bpm_int} BPM) în unghi 0.5x — {preset['c1_s2']} "
                f"Sec {cut_2}-{duration}: {preset['c1_s3']}"
            ),
            "caption": preset["c1_cap"],
            "hashtags": [f"#{tag_slug}", "#tiktokromania", "#beatsync", "#fyp"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "timestamp_cue": t1,
                    "camera_move": "Locked Frame",
                    "lighting": detected_lighting,
                    "description": preset["c1_s1"],
                    "image_prompt": f"Minimalist anticipation 16:9 frame for {community_label}, moody shadows, no text",
                },
                {
                    "frame": 2,
                    "timestamp_cue": t2,
                    "camera_move": "0.5x Whip Cut",
                    "lighting": preset["lighting"],
                    "description": preset["c1_s2"],
                    "image_prompt": f"Dynamic motion blur 16:9 shot in {community_label} environment, high contrast, no text",
                },
                {
                    "frame": 3,
                    "timestamp_cue": t3,
                    "camera_move": "Tracking Low-Angle",
                    "lighting": detected_lighting,
                    "description": preset["c1_s3"],
                    "image_prompt": f"Vibrant final 16:9 shot in {community_label} vibe, cinematic lens flare, no text",
                },
            ],
        },
        {
            "id": "concept-3",
            "title": f"Un singur take · {track_title}",
            "trend_angle": "Raw handheld + un singur take",
            "format_type": "Raw Artist Moment",
            "retention_score": r_raw,
            "difficulty": "Easy (Telefon)",
            "color_palette": ["#f59e0b", "#1e293b", comm_color],
            "audio_cue": pov_cue if lyric_quote else f"Un singur cadru continuu la {bpm_int} BPM — fără tăieturi forțate",
            "hook_overlay": raw_overlay,
            "script": (
                f"Sec 0-{cut_1}: Filmare handheld aproape, lumină caldă ({detected_lighting}), căștile pe urechi. "
                f"Sec {cut_1}-{cut_2}: Lasă fragmentul să curgă natural fără playback exagerat. "
                f"Sec {cut_2}-{duration}: Ridică scurt privirea spre cameră pe închiderea măsurii."
            ),
            "caption": f"un singur take · {track_title}",
            "hashtags": [f"#{tag_slug}", "#artistindependent", "#muzicanoua", "#reels"],
            "storyboard_frames": [
                {
                    "frame": 1,
                    "timestamp_cue": t1,
                    "camera_move": "Handheld Close-Up",
                    "lighting": detected_lighting,
                    "description": "Artistul ascultând piesa în căști într-o lumină caldă.",
                    "image_prompt": "Authentic candid 16:9 shot of music artist wearing headphones in warm light, no text",
                },
                {
                    "frame": 2,
                    "timestamp_cue": t2,
                    "camera_move": "Subtle Rack Focus",
                    "lighting": "Studio Low-Key",
                    "description": "Detaliu natural pe expresie în timpul pasajului vocal.",
                    "image_prompt": "Close-up moody studio reaction 16:9 shot, shallow depth of field, no text",
                },
                {
                    "frame": 3,
                    "timestamp_cue": t3,
                    "camera_move": "Pull-Back Medium",
                    "lighting": "Contre-Jour",
                    "description": "Privire sinceră spre cameră la închiderea fragmentului.",
                    "image_prompt": "Authentic 16:9 portrait of young musician in atmospheric room, cinematic, no text",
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
    hook_section_label: str | None = None,
    track_genre: str | None = None,
    track_bpm: float | None = None,
    visual_mood: str | None = None,
    video_url: str | None = None,
) -> list[dict[str, Any]]:
    """Generate 3 structured TikTok/Reels concepts using Gemini (multimodal 15s audio + video frames + lyrics)."""
    global _WORKING_TEXT_MODEL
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
        logger.warning("GEMINI_API_KEY missing; returning dynamic track-aware concepts.")
        return _fallback_concepts(
            cleaned_title,
            community_id,
            community_label,
            hook_start,
            hook_end,
            sonic_dna=sonic_dna,
            hook_reason=hook_reason,
            hook_section_label=hook_section_label,
            track_bpm=track_bpm,
            visual_mood=visual_mood,
        )

    audio_bytes = _extract_hook_audio_bytes(track_title, hook_start, hook_end)
    video_frames = _extract_hook_video_frames(track_title, video_url, hook_start, hook_end)
    prompt = _build_prompt(
        track_title=cleaned_title,
        sonic_dna=sonic_dna,
        community_id=community_id,
        community_label=community_label,
        hook_start=hook_start,
        hook_end=hook_end,
        hook_reason=hook_reason,
        has_audio_clip=audio_bytes is not None,
        video_frame_count=len(video_frames),
        hook_section_label=hook_section_label,
        track_genre=track_genre,
        track_bpm=track_bpm,
        visual_mood=visual_mood,
    )

    contents: list[Any] = [prompt]
    if audio_bytes is not None:
        contents.append(types.Part.from_bytes(data=audio_bytes, mime_type="audio/mpeg"))
    for frame_jpg in video_frames:
        contents.append(types.Part.from_bytes(data=frame_jpg, mime_type="image/jpeg"))

    comm_color = (load_communities_index().get(community_id) or {}).get("color", "#6366f1")

    def _call_model(model_name: str) -> tuple[str, list[dict[str, Any]]]:
        response = client.models.generate_content(
            model=model_name,
            contents=contents,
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
            item["color_palette"] = _normalize_hex_palette(item.get("color_palette"), comm_color)
            for f_idx, frame in enumerate(item["storyboard_frames"], start=1):
                frame["frame"] = f_idx
            concepts.append(item)
        return model_name, concepts

    # Fast-path if we already validated a working Gemini model in this process
    ordered_candidates = (
        [_WORKING_TEXT_MODEL] + [m for m in TEXT_MODEL_CANDIDATES if m != _WORKING_TEXT_MODEL]
        if _WORKING_TEXT_MODEL
        else list(TEXT_MODEL_CANDIDATES)
    )
    last_exc: Exception | None = None

    # Race in pairs so a 404 on an unavailable preview model seamlessly cascades to gemini-2.5-flash
    for batch_start in range(0, len(ordered_candidates), 2):
        batch = ordered_candidates[batch_start : batch_start + 2]
        executor = ThreadPoolExecutor(max_workers=len(batch))
        futures = [executor.submit(_call_model, m) for m in batch]
        try:
            for future in as_completed(futures, timeout=12):
                try:
                    winner_model, concepts = future.result()
                    _WORKING_TEXT_MODEL = winner_model
                    _CONCEPTS_CACHE[cache_key] = concepts
                    _write_disk_cache(disk_file, concepts)
                    logger.info(
                        "Generated viral concepts with model=%s (audio=%s, frames=%d) for track=%s",
                        winner_model,
                        audio_bytes is not None,
                        len(video_frames),
                        cleaned_title,
                    )
                    return concepts
                except Exception as exc:
                    last_exc = exc
                    logger.warning("Model %s call failed (%s)", batch, exc)
        except Exception as exc:
            last_exc = exc
            logger.warning("Model batch %s timed out (%s)", batch, exc)
        finally:
            executor.shutdown(wait=False, cancel_futures=True)

    logger.error("Gemini models unavailable/timed out, using dynamic fallback. Last error: %s", last_exc)
    return _fallback_concepts(
        cleaned_title,
        community_id,
        community_label,
        hook_start,
        hook_end,
        sonic_dna=sonic_dna,
        hook_reason=hook_reason,
        hook_section_label=hook_section_label,
        track_bpm=track_bpm,
        visual_mood=visual_mood,
    )
