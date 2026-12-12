"""Fast visual mood analyzer for uploaded music videos (MP4/WebM/MOV)."""

from pathlib import Path
import subprocess
import tempfile
from typing import Optional

import numpy as np
from PIL import Image

from backend.audio.extractor import find_ffmpeg


def extract_video_visual_mood(video_path: Path) -> Optional[str]:
    """Sample a few low-res frames via FFmpeg and summarize visual lighting/color/motion mood."""
    if not video_path.exists():
        return None

    with tempfile.TemporaryDirectory() as tmpdir:
        out_pattern = str(Path(tmpdir) / "frame_%02d.jpg")
        # Cap decode to first 24s at 1 frame / 4s (fast even on long clips, works on short ones)
        cmd = [
            find_ffmpeg(),
            "-y",
            "-t",
            "24",
            "-i",
            str(video_path),
            "-vf",
            "fps=1/4,scale=160:-2",
            "-frames:v",
            "5",
            "-q:v",
            "6",
            out_pattern,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=20)
        if proc.returncode != 0:
            return None

        frames = sorted(Path(tmpdir).glob("frame_*.jpg"))
        if not frames:
            return None

        rgb_arrays = []
        hsv_sats = []
        lumas = []
        warmths = []

        for frame_path in frames:
            try:
                with Image.open(frame_path) as img:
                    rgb = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
                    hsv = np.asarray(img.convert("HSV"), dtype=np.float32) / 255.0
            except Exception:
                continue

            rgb_arrays.append(rgb)
            luma = float(np.mean(0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]))
            sat = float(np.mean(hsv[..., 1]))
            warmth = float(np.mean(rgb[..., 0] - rgb[..., 2]))  # R - B
            lumas.append(luma)
            hsv_sats.append(sat)
            warmths.append(warmth)

        if not lumas:
            return None

        mean_luma = float(np.mean(lumas))
        mean_sat = float(np.mean(hsv_sats))
        mean_warmth = float(np.mean(warmths))

        # Frame-to-frame visual change / cut energy
        if len(rgb_arrays) >= 2:
            diffs = [
                float(np.mean(np.abs(rgb_arrays[i] - rgb_arrays[i - 1])))
                for i in range(1, len(rgb_arrays))
            ]
            motion = float(np.mean(diffs))
        else:
            motion = 0.12

        # Map lighting & palette to concise Romanian visual mood for Director Studio
        if mean_luma < 0.28 and mean_sat >= 0.35:
            palette = "Nocturn Neon / Contrast Ridicat"
        elif mean_luma < 0.30:
            palette = "Moody Low-Key / Cadre Întunecate"
        elif mean_warmth >= 0.08 and mean_luma < 0.65:
            palette = "Golden Hour / Tonuri Calde Cinematice"
        elif mean_luma >= 0.58 and mean_sat >= 0.32:
            palette = "Luminos & Vibrant / Estetică High-Key"
        elif mean_sat < 0.20:
            palette = "Minimalist Desaturat / Film 35mm"
        else:
            palette = "Urban Echilibrat / Lumină Naturală"

        if motion >= 0.22:
            pacing = "tăieturi rapide și mișcare dinamică"
        elif motion >= 0.12:
            pacing = "mișcare fluidă de cameră"
        else:
            pacing = "cadre statice atmosferice"

        return f"{palette} · {pacing}"
