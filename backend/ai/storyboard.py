"""Storyboard image generation for Sonic DNA using Gemini image models with Pillow fallback."""

from __future__ import annotations

import hashlib
import io
import logging
import os
import textwrap
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from google import genai
from google.genai import types
from PIL import Image, ImageDraw, ImageFont

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parents[1]
STORYBOARD_DIR = BACKEND_DIR / "static" / "storyboards"

load_dotenv(BACKEND_DIR / ".env")

DEFAULT_IMAGE_MODEL = os.getenv("GEMINI_IMAGE_MODEL", "gemini-3.1-flash-lite-image")
_IMAGE_API_QUOTA_EXHAUSTED = False
_IMAGE_API_PROBED = False


def _ensure_dir() -> None:
    STORYBOARD_DIR.mkdir(parents=True, exist_ok=True)


def _slug_hash(track_title: str) -> str:
    return hashlib.sha1(track_title.strip().lower().encode("utf-8")).hexdigest()[:6]


def _load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        Path("C:/Windows/Fonts/segoeui.ttf"),
        Path("C:/Windows/Fonts/arial.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ):
        if candidate.exists():
            try:
                return ImageFont.truetype(str(candidate), size=size)
            except OSError:
                continue
    return ImageFont.load_default(size=size)


def _render_fallback_card(
    output_path: Path,
    community_label: str,
    concept_idx: int,
    frame_idx: int,
    description: str,
) -> None:
    """Create a clean 9:16 vertical storyboard placeholder PNG when image API is unavailable."""
    width, height = 540, 960
    img = Image.new("RGB", (width, height), color=(14, 16, 28))
    draw = ImageDraw.Draw(img)

    # Subtle vertical gradient bands
    palettes = [
        ((24, 24, 58), (92, 42, 132)),
        ((16, 36, 52), (34, 118, 128)),
        ((38, 20, 44), (146, 54, 92)),
    ]
    top_c, bot_c = palettes[(concept_idx - 1) % len(palettes)]
    for y in range(height):
        t = y / height
        r = int(top_c[0] * (1 - t) + bot_c[0] * t)
        g = int(top_c[1] * (1 - t) + bot_c[1] * t)
        b = int(top_c[2] * (1 - t) + bot_c[2] * t)
        draw.line([(0, y), (width, y)], fill=(r, g, b))

    # Frame border
    draw.rectangle([(24, 24), (width - 24, height - 24)], outline=(255, 255, 255), width=2)

    font_title = _load_font(26)
    font_body = _load_font(22)

    draw.text((48, 56), f"SONIC DNA // {community_label.upper()}", fill=(210, 220, 255), font=font_title)
    draw.text((48, 102), f"CONCEPT {concept_idx}  |  FRAME {frame_idx}/3", fill=(140, 240, 210), font=font_body)

    wrapped = textwrap.fill(description, width=32)
    draw.multiline_text((48, 380), wrapped, fill=(245, 245, 250), font=font_body, spacing=10)

    img.save(output_path, format="PNG")


def _generate_single_image(
    prompt: str,
    output_path: Path,
    community_label: str,
    concept_idx: int,
    frame_idx: int,
    description: str,
) -> None:
    global _IMAGE_API_QUOTA_EXHAUSTED, _IMAGE_API_PROBED
    if output_path.exists() and output_path.stat().st_size > 0:
        return

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or _IMAGE_API_QUOTA_EXHAUSTED:
        _render_fallback_card(output_path, community_label, concept_idx, frame_idx, description)
        return

    try:
        _IMAGE_API_PROBED = True
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                retry_options=types.HttpRetryOptions(attempts=1),
                timeout=10000,
            ),
        )
        response = client.models.generate_content(
            model=DEFAULT_IMAGE_MODEL,
            contents=f"Vertical 9:16 TikTok storyboard frame, cinematic photography, no text or watermarks: {prompt}",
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
                    img = Image.open(io.BytesIO(inline.data))
                    img.save(output_path, format="PNG")
                    return
        logger.warning("No image bytes returned for %s; using fallback card.", output_path.name)
    except Exception as exc:
        if "RESOURCE_EXHAUSTED" in str(exc) and "limit: 0" in str(exc):
            _IMAGE_API_QUOTA_EXHAUSTED = True
        logger.warning("Image generation failed for %s (%s); using fallback card.", output_path.name, exc)

    _render_fallback_card(output_path, community_label, concept_idx, frame_idx, description)


def attach_storyboard_images(
    concepts: list[dict[str, Any]],
    track_title: str,
    community_id: str,
    community_label: str,
) -> list[dict[str, Any]]:
    """Generate storyboard PNGs concurrently and populate `image_url` on each frame."""
    _ensure_dir()
    track_hash = _slug_hash(track_title)
    tasks: list[tuple[str, Path, int, int, str]] = []

    cleaned_concepts: list[dict[str, Any]] = []
    for c_idx, concept in enumerate(concepts, start=1):
        frames_out: list[dict[str, Any]] = []
        for f_idx, frame in enumerate(concept.get("storyboard_frames", []), start=1):
            filename = f"{community_id}-{track_hash}-c{c_idx}-f{f_idx}.png"
            out_path = STORYBOARD_DIR / filename
            prompt = frame.get("image_prompt") or frame.get("description") or community_label
            desc = frame.get("description", "")
            tasks.append((prompt, out_path, c_idx, f_idx, desc))
            frames_out.append(
                {
                    "frame": f_idx,
                    "description": desc,
                    "image_url": f"/static/storyboards/{filename}",
                }
            )
        cleaned_concepts.append(
            {
                "id": concept.get("id", f"concept-{c_idx}"),
                "title": concept["title"],
                "trend_angle": concept["trend_angle"],
                "hook_overlay": concept["hook_overlay"],
                "script": concept["script"],
                "caption": concept["caption"],
                "hashtags": concept["hashtags"],
                "storyboard_frames": frames_out,
            }
        )

    if tasks and not _IMAGE_API_PROBED:
        first_prompt, first_out, first_c, first_f, first_desc = tasks[0]
        _generate_single_image(first_prompt, first_out, community_label, first_c, first_f, first_desc)
        remaining_tasks = tasks[1:]
    else:
        remaining_tasks = tasks

    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = [
            executor.submit(
                _generate_single_image,
                prompt,
                out_path,
                community_label,
                c_idx,
                f_idx,
                desc,
            )
            for prompt, out_path, c_idx, f_idx, desc in remaining_tasks
        ]
        for future in futures:
            future.result()

    return cleaned_concepts
