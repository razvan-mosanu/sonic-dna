"""Storyboard 16:9 image generation: FFmpeg video keyframes, Gemini images, and graded mood photography."""

from __future__ import annotations

import hashlib
import io
import logging
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from dotenv import load_dotenv
from google import genai
from google.genai import types
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

try:
    from backend.ai.viral_engine import find_ffmpeg_bin, find_uploaded_media
except ImportError:
    from ai.viral_engine import find_ffmpeg_bin, find_uploaded_media

logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
STORYBOARD_DIR = BACKEND_DIR / "static" / "storyboards"
UPLOADS_DIR = BACKEND_DIR / "static" / "uploads"
MOOD_PHOTOS_DIR = ROOT_DIR / "frontend" / "public" / "storyboards"

load_dotenv(BACKEND_DIR / ".env")

DEFAULT_IMAGE_MODEL = os.getenv("GEMINI_IMAGE_MODEL", "gemini-3.1-flash-lite-image")
TARGET_SIZE = (960, 540)  # 16:9 cinematic frame matching ConceptsPanel aspect-video
_IMAGE_API_QUOTA_EXHAUSTED = False
_IMAGE_API_PROBED = False

_COMMUNITY_PHOTO_SETS: dict[str, tuple[str, str, str]] = {
    "late-night": ("late-night-car.jpg", "street-trap-bass.jpg", "studio-session.jpg"),
    "main-character": ("rooftop-sunset.jpg", "late-night-car.jpg", "studio-session.jpg"),
    "gym-adrenaline": ("street-trap-bass.jpg", "festival-rave-drop.jpg", "studio-session.jpg"),
    "heartbreak-pov": ("heartbreak-rain.jpg", "late-night-car.jpg", "studio-session.jpg"),
    "festival-euphoria": ("festival-rave-drop.jpg", "rooftop-sunset.jpg", "studio-session.jpg"),
    "sunset-rooftop": ("rooftop-sunset.jpg", "late-night-car.jpg", "studio-session.jpg"),
    "underground-club": ("festival-rave-drop.jpg", "street-trap-bass.jpg", "studio-session.jpg"),
    "nostalgic-2000s": ("rooftop-sunset.jpg", "heartbreak-rain.jpg", "studio-session.jpg"),
    "street-cypher": ("street-trap-bass.jpg", "late-night-car.jpg", "studio-session.jpg"),
    "coffee-focus": ("rooftop-sunset.jpg", "studio-session.jpg", "heartbreak-rain.jpg"),
    "roadtrip-crew": ("rooftop-sunset.jpg", "late-night-car.jpg", "festival-rave-drop.jpg"),
    "dark-romance": ("late-night-car.jpg", "heartbreak-rain.jpg", "street-trap-bass.jpg"),
    "couple-edits": ("rooftop-sunset.jpg", "heartbreak-rain.jpg", "late-night-car.jpg"),
    "gaming-montage": ("street-trap-bass.jpg", "festival-rave-drop.jpg", "late-night-car.jpg"),
    "indie-art-house": ("heartbreak-rain.jpg", "rooftop-sunset.jpg", "studio-session.jpg"),
    "acoustic-unplugged": ("studio-session.jpg", "heartbreak-rain.jpg", "rooftop-sunset.jpg"),
    "lofi-study": ("studio-session.jpg", "late-night-car.jpg", "heartbreak-rain.jpg"),
    "alt-rock-rebel": ("street-trap-bass.jpg", "studio-session.jpg", "festival-rave-drop.jpg"),
    "afro-summer-groove": ("rooftop-sunset.jpg", "festival-rave-drop.jpg", "studio-session.jpg"),
}
_DEFAULT_PHOTO_SET: tuple[str, str, str] = (
    "studio-session.jpg",
    "festival-rave-drop.jpg",
    "rooftop-sunset.jpg",
)


def _ensure_dir() -> None:
    STORYBOARD_DIR.mkdir(parents=True, exist_ok=True)


def _slug_hash(track_title: str, hook_start: float, hook_end: float) -> str:
    raw = f"v2|{track_title.strip().lower()}|{int(hook_start)}|{int(hook_end)}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:7]


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    cleaned = (hex_color or "").lstrip("#")
    if len(cleaned) == 6:
        try:
            return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))
        except ValueError:
            pass
    return (99, 102, 241)


def _resolve_video_path(track_title: str, video_url: str | None) -> Path | None:
    """Resolve uploaded video file on disk either from video_url or upload filename slug."""
    if video_url:
        parsed_path = urlparse(video_url).path
        name = Path(parsed_path).name
        if name:
            candidate = UPLOADS_DIR / name
            if candidate.exists() and candidate.is_file():
                return candidate
    return find_uploaded_media(track_title, {".mp4", ".webm", ".mov", ".m4v"})


def _extract_video_keyframe(
    video_path: Path,
    timestamp_sec: float,
    output_path: Path,
    accent_hex: str,
) -> bool:
    """Extract a real 16:9 keyframe from an uploaded music video via FFmpeg."""
    cmd = [
        find_ffmpeg_bin(),
        "-y",
        "-ss",
        f"{max(0.0, timestamp_sec):.2f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-vf",
        f"scale={TARGET_SIZE[0]}:{TARGET_SIZE[1]}:force_original_aspect_ratio=increase,crop={TARGET_SIZE[0]}:{TARGET_SIZE[1]}",
        str(output_path),
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, timeout=5, check=False)
        if proc.returncode == 0 and output_path.exists() and output_path.stat().st_size > 0:
            # Apply subtle LUT polish so the frame feels cohesive in Director Studio
            with Image.open(output_path) as raw_img:
                graded = _apply_lut_grade(raw_img.convert("RGB"), accent_hex, blend=0.10)
                graded.save(output_path, format="PNG")
            return True
    except Exception as exc:
        logger.debug("FFmpeg keyframe extraction failed at %.2fs: %s", timestamp_sec, exc)
    return False


def _apply_lut_grade(
    img: Image.Image,
    accent_hex: str,
    blend: float = 0.14,
    seed: int = 1,
) -> Image.Image:
    """Apply analog split-tone LUT, subtle anamorphic vignette, and 35mm film grain."""
    arr = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    h, w, _ = arr.shape
    accent = np.array(_hex_to_rgb(accent_hex), dtype=np.float32) / 255.0
    shadow_tint = np.clip(accent * 0.28 + np.array([0.04, 0.05, 0.09], dtype=np.float32), 0.0, 1.0)

    # Luminance-driven split toning (shadows -> cool/deep, highlights -> accent warmth)
    luma = 0.299 * arr[..., 0:1] + 0.587 * arr[..., 1:2] + 0.114 * arr[..., 2:3]
    graded = (
        arr * (1.0 - blend)
        + (shadow_tint * (1.0 - luma) + accent * luma) * blend
    )

    # Soft radial anamorphic vignette
    ys = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    vignette = 1.0 - 0.18 * np.clip(xs * xs * 0.85 + ys * ys * 1.1, 0.0, 1.4)
    graded *= vignette[..., None]

    # Subtle 35mm organic luma grain (matches editorial analog studio UI)
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, 0.016, size=(h, w, 1)).astype(np.float32)
    graded = np.clip(graded + grain, 0.0, 1.0)

    pil_out = Image.fromarray((graded * 255.0).astype(np.uint8), mode="RGB")
    return ImageEnhance.Contrast(pil_out).enhance(1.07)


def _crop_directorial_shot(img: Image.Image, frame_idx: int) -> Image.Image:
    """Create 3 distinct shot compositions (Wide / Medium / Close-Up) from a high-res photo."""
    # Shot 1: Wide establishing shot; Shot 2: Medium rule-of-thirds push-in; Shot 3: Close-up detail
    zoom_and_focus = {
        1: (1.02, (0.50, 0.50)),
        2: (1.24, (0.34, 0.44)),
        3: (1.46, (0.68, 0.54)),
    }
    zoom, centering = zoom_and_focus.get(frame_idx, (1.0, (0.5, 0.5)))
    base = ImageOps.fit(img, (int(TARGET_SIZE[0] * zoom), int(TARGET_SIZE[1] * zoom)), centering=centering)
    if base.size == TARGET_SIZE:
        return base
    w, h = base.size
    cx = int((w - TARGET_SIZE[0]) * centering[0])
    cy = int((h - TARGET_SIZE[1]) * centering[1])
    return base.crop((cx, cy, cx + TARGET_SIZE[0], cy + TARGET_SIZE[1]))


def _render_cinematic_photo_card(
    output_path: Path,
    community_id: str,
    concept_idx: int,
    frame_idx: int,
    accent_hex: str,
) -> None:
    """Render a clean, text-free 16:9 cinematic storyboard photo graded to the concept LUT."""
    photo_set = _COMMUNITY_PHOTO_SETS.get(community_id, _DEFAULT_PHOTO_SET)
    photo_name = photo_set[(concept_idx - 1) % len(photo_set)]
    source_photo = MOOD_PHOTOS_DIR / photo_name

    if source_photo.exists():
        try:
            with Image.open(source_photo) as src:
                shot = _crop_directorial_shot(src.convert("RGB"), frame_idx)
                graded = _apply_lut_grade(
                    shot,
                    accent_hex,
                    blend=0.14 + 0.03 * (frame_idx - 1),
                    seed=concept_idx * 31 + frame_idx * 7,
                )
                graded.save(output_path, format="PNG")
                return
        except Exception as exc:
            logger.warning("Failed processing mood photo %s: %s", source_photo.name, exc)

    # Pure text-free atmospheric bokeh fallback if static photo assets are absent
    width, height = TARGET_SIZE
    img = Image.new("RGB", (width, height), color=(12, 15, 26))
    draw = ImageDraw.Draw(img)
    accent = _hex_to_rgb(accent_hex)
    for y in range(height):
        t = y / height
        r = int(14 * (1 - t) + (accent[0] // 3) * t)
        g = int(18 * (1 - t) + (accent[1] // 3) * t)
        b = int(32 * (1 - t) + (accent[2] // 3) * t)
        draw.line([(0, y), (width, y)], fill=(r, g, b))
    orb_x = int(width * (0.25 + 0.22 * frame_idx))
    orb_y = int(height * (0.38 + 0.08 * concept_idx))
    draw.ellipse([(orb_x - 140, orb_y - 140), (orb_x + 140, orb_y + 140)], fill=accent)
    img = img.filter(ImageFilter.GaussianBlur(radius=64))
    img.save(output_path, format="PNG")


def _generate_single_image(
    prompt: str,
    output_path: Path,
    community_id: str,
    concept_idx: int,
    frame_idx: int,
    accent_hex: str,
    video_path: Path | None,
    keyframe_ts: float,
) -> None:
    global _IMAGE_API_QUOTA_EXHAUSTED, _IMAGE_API_PROBED
    if output_path.exists() and output_path.stat().st_size > 0:
        return

    # 1. If the user uploaded a real music video, extract a genuine 16:9 keyframe from the hook!
    if video_path is not None:
        if _extract_video_keyframe(video_path, keyframe_ts, output_path, accent_hex):
            return

    # 2. Try Imagen / Gemini image generation when quota is available
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if api_key and not _IMAGE_API_QUOTA_EXHAUSTED:
        try:
            _IMAGE_API_PROBED = True
            client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(
                    retry_options=types.HttpRetryOptions(attempts=1),
                    timeout=10000,
                ),
            )
            full_prompt = f"Widescreen 16:9 cinematic 35mm storyboard photograph, no text or watermarks: {prompt}"
            if "imagen" in DEFAULT_IMAGE_MODEL.lower():
                img_resp = client.models.generate_images(
                    model=DEFAULT_IMAGE_MODEL,
                    prompt=full_prompt,
                    config=types.GenerateImagesConfig(
                        number_of_images=1,
                        aspect_ratio="16:9",
                    ),
                )
                for gen_img in getattr(img_resp, "generated_images", []) or []:
                    raw_bytes = getattr(getattr(gen_img, "image", None), "image_bytes", None)
                    if raw_bytes:
                        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
                        ImageOps.fit(img, TARGET_SIZE).save(output_path, format="PNG")
                        return
            else:
                response = client.models.generate_content(
                    model=DEFAULT_IMAGE_MODEL,
                    contents=full_prompt,
                    config=types.GenerateContentConfig(
                        response_modalities=["IMAGE"],
                    ),
                )
                for candidate in response.candidates or []:
                    if not candidate.content or not candidate.content.parts:
                        continue
                    for part in candidate.content.parts:
                        inline = getattr(part, "inline_data", None)
                        if inline and inline.data:
                            img = Image.open(io.BytesIO(inline.data)).convert("RGB")
                            ImageOps.fit(img, TARGET_SIZE).save(output_path, format="PNG")
                            return
        except Exception as exc:
            err_s = str(exc)
            if any(code in err_s for code in ("RESOURCE_EXHAUSTED", "NOT_FOUND", "404", "PERMISSION_DENIED")):
                _IMAGE_API_QUOTA_EXHAUSTED = True
            logger.debug("Gemini image API unavailable for %s (%s); using cinematic photo card.", output_path.name, exc)

    # 3. Render graded 16:9 cinematic photography (Wide / Medium / Close-Up, zero burned-in text)
    _render_cinematic_photo_card(output_path, community_id, concept_idx, frame_idx, accent_hex)


def attach_storyboard_images(
    concepts: list[dict[str, Any]],
    track_title: str,
    community_id: str,
    community_label: str,
    hook_start: float = 0.0,
    hook_end: float = 15.0,
    video_url: str | None = None,
) -> list[dict[str, Any]]:
    """Generate 16:9 storyboard PNGs concurrently and preserve all Director Studio fields."""
    _ensure_dir()
    track_hash = _slug_hash(track_title, hook_start, hook_end)
    video_path = _resolve_video_path(track_title, video_url)
    hook_span = max(3.0, float(hook_end - hook_start))

    # Staggered fractional offsets inside [hook_start, hook_end] across 3 concepts × 3 frames
    concept_offsets = {
        1: (0.12, 0.48, 0.84),
        2: (0.20, 0.56, 0.90),
        3: (0.08, 0.40, 0.76),
    }

    tasks: list[tuple[str, Path, int, int, str, float]] = []
    cleaned_concepts: list[dict[str, Any]] = []

    for c_idx, concept in enumerate(concepts, start=1):
        palette = concept.get("color_palette") or ["#6366f1", "#0ea5e9", "#1e1b4b"]
        accent_hex = palette[0] if palette else "#6366f1"
        offsets = concept_offsets.get(c_idx, (0.15, 0.50, 0.85))
        frames_out: list[dict[str, Any]] = []

        for f_idx, frame in enumerate(concept.get("storyboard_frames", []), start=1):
            filename = f"{community_id}-{track_hash}-c{c_idx}-f{f_idx}.png"
            out_path = STORYBOARD_DIR / filename
            prompt = frame.get("image_prompt") or frame.get("description") or community_label
            frac = offsets[(f_idx - 1) % len(offsets)]
            keyframe_ts = float(hook_start) + hook_span * frac
            tasks.append((prompt, out_path, c_idx, f_idx, accent_hex, keyframe_ts))

            frames_out.append(
                {
                    "frame": f_idx,
                    "description": frame.get("description", ""),
                    "image_url": f"/static/storyboards/{filename}",
                    "timestamp_cue": frame.get("timestamp_cue"),
                    "camera_move": frame.get("camera_move"),
                    "lighting": frame.get("lighting"),
                }
            )

        cleaned_concepts.append(
            {
                "id": concept.get("id", f"concept-{c_idx}"),
                "title": concept["title"],
                "trend_angle": concept["trend_angle"],
                "format_type": concept.get("format_type"),
                "retention_score": concept.get("retention_score"),
                "difficulty": concept.get("difficulty"),
                "color_palette": palette,
                "audio_cue": concept.get("audio_cue"),
                "hook_overlay": concept["hook_overlay"],
                "script": concept["script"],
                "caption": concept["caption"],
                "hashtags": concept["hashtags"],
                "storyboard_frames": frames_out,
            }
        )

    if tasks and video_path is None and not _IMAGE_API_PROBED:
        p0, out0, c0, f0, hex0, ts0 = tasks[0]
        _generate_single_image(p0, out0, community_id, c0, f0, hex0, video_path, ts0)
        remaining_tasks = tasks[1:]
    else:
        remaining_tasks = tasks

    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = [
            executor.submit(
                _generate_single_image,
                prompt,
                out_path,
                community_id,
                c_idx,
                f_idx,
                accent_hex,
                video_path,
                keyframe_ts,
            )
            for prompt, out_path, c_idx, f_idx, accent_hex, keyframe_ts in remaining_tasks
        ]
        for future in futures:
            future.result()

    return cleaned_concepts
