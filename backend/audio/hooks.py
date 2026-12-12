"""15-second hook detection with beat-snapping, percussion breaks, and chorus recurrence."""

from dataclasses import dataclass
from typing import Dict, List, Mapping, Tuple

import numpy as np

from backend.audio.extractor import AudioAnalysis
from backend.schemas import HookSegment, SonicDNA

HOOK_DURATION_SEC = 15


@dataclass
class _WindowFeatures:
    start_sec: int
    end_sec: int
    energy: float
    drop: float
    percussive: float
    brightness: float
    vocal_warmth: float
    bass: float
    calmness: float
    chorus_recurrence: float
    harmonic_motion: float


def _safe_norm_array(arr: np.ndarray) -> np.ndarray:
    if arr.size == 0:
        return arr
    lo = float(np.percentile(arr, 5))
    hi = float(np.percentile(arr, 95))
    if hi - lo <= 1e-8:
        return np.full_like(arr, 0.5, dtype=np.float32)
    return np.clip((arr - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


def _norm_window_attr(windows: List[_WindowFeatures], attr: str) -> None:
    """Re-normalize a feature across candidate windows so peaks and breaks stand out clearly."""
    vals = np.array([getattr(w, attr) for w in windows], dtype=np.float32)
    if vals.size < 2:
        return
    lo = float(np.percentile(vals, 10))
    hi = float(np.percentile(vals, 90))
    if hi - lo <= 1e-6:
        return
    scaled = np.clip((vals - lo) / (hi - lo), 0.0, 1.0)
    for w, val in zip(windows, scaled):
        setattr(w, attr, float(val))


def _format_ts(sec: int) -> str:
    mins, rem = divmod(max(0, int(sec)), 60)
    return f"{mins}:{rem:02d}"


def _snap_to_beat(start_sec: int, beat_times: np.ndarray, max_start: int) -> int:
    if beat_times.size == 0:
        return start_sec
    nearest = float(beat_times[int(np.argmin(np.abs(beat_times - start_sec)))])
    if abs(nearest - start_sec) <= 1.5:
        return int(np.clip(round(nearest), 0, max_start))
    return start_sec


def _compute_second_chroma(chroma: np.ndarray, fps: float, duration: int) -> np.ndarray:
    """Compute per-second L2-normalized chroma matrix of shape (12, duration)."""
    if duration < 2 or chroma.size == 0:
        return np.zeros((12, 0), dtype=np.float32)

    cols = []
    for sec in range(duration):
        f0 = int(sec * fps)
        f1 = min(chroma.shape[1], int((sec + 1) * fps))
        if f1 <= f0:
            vec = chroma[:, min(f0, chroma.shape[1] - 1)]
        else:
            vec = np.mean(chroma[:, f0:f1], axis=1)
        norm = float(np.linalg.norm(vec))
        cols.append(vec / max(norm, 1e-8))
    return np.stack(cols, axis=1).astype(np.float32)


def _window_recurrence(sim_matrix: np.ndarray, start_sec: int, win_len: int) -> float:
    """Estimate how strongly a [start_sec, start_sec+win_len) progression repeats elsewhere."""
    n = sim_matrix.shape[0]
    if n < win_len * 2:
        return 0.5

    max_other = n - win_len
    best_match = 0.0
    for other_start in range(0, max_other + 1, 2):
        if abs(other_start - start_sec) < win_len:
            continue
        diag = np.diag(sim_matrix[start_sec : start_sec + win_len, other_start : other_start + win_len])
        score = float(np.mean(diag))
        if score > best_match:
            best_match = score

    return float(np.clip((best_match - 0.58) / 0.34, 0.0, 1.0))


def _build_candidate_windows(analysis: AudioAnalysis) -> List[_WindowFeatures]:
    duration = analysis.duration_sec
    if duration <= HOOK_DURATION_SEC:
        return [
            _WindowFeatures(
                start_sec=0,
                end_sec=duration,
                energy=analysis.sonic_dna.energy,
                drop=0.5,
                percussive=analysis.sonic_dna.aggression,
                brightness=analysis.sonic_dna.euphoria,
                vocal_warmth=analysis.sonic_dna.nostalgia,
                bass=0.5,
                calmness=analysis.sonic_dna.melancholy,
                chorus_recurrence=0.5,
                harmonic_motion=0.5,
            )
        ]

    fps = analysis.sr / analysis.hop_length
    rms_n = _safe_norm_array(analysis.rms)
    onset_n = _safe_norm_array(analysis.onset_env)
    bright_n = _safe_norm_array(analysis.centroid)
    mid_n = _safe_norm_array(analysis.mid_energy)
    low_n = _safe_norm_array(analysis.low_energy)

    chroma_1s = _compute_second_chroma(analysis.chroma, fps, duration)
    sim_matrix = chroma_1s.T @ chroma_1s if duration >= 35 and chroma_1s.shape[1] == duration else np.zeros((0, 0), dtype=np.float32)
    chroma_flux = (
        np.linalg.norm(np.diff(chroma_1s, axis=1), axis=0)
        if chroma_1s.shape[1] >= 2
        else np.zeros(0, dtype=np.float32)
    )

    max_start = duration - HOOK_DURATION_SEC
    step = 1 if duration <= 240 else 2
    candidates: List[_WindowFeatures] = []

    for start_sec in range(0, max_start + 1, step):
        f0 = int(start_sec * fps)
        f1 = min(len(rms_n), int((start_sec + HOOK_DURATION_SEC) * fps))
        if f1 <= f0:
            continue

        pre0 = max(0, int((start_sec - 4) * fps))
        pre_rms = float(np.mean(rms_n[pre0:f0])) if f0 > pre0 else float(rms_n[f0])
        win_rms = float(np.mean(rms_n[f0:f1]))
        drop = float(np.clip(0.5 + (win_rms - pre_rms) * 1.8, 0.0, 1.0))

        win_perc = float(np.mean(onset_n[f0:f1]))
        win_bright = float(np.mean(bright_n[f0:f1]))
        win_mid = float(np.mean(mid_n[f0:f1]))
        win_low = float(np.mean(low_n[f0:f1]))
        calmness = float(np.clip(1.0 - 0.55 * win_rms - 0.45 * win_perc, 0.0, 1.0))
        chorus_rec = _window_recurrence(sim_matrix, start_sec, HOOK_DURATION_SEC)
        if chroma_flux.size >= start_sec + HOOK_DURATION_SEC - 1:
            h_motion = float(np.mean(chroma_flux[start_sec : start_sec + HOOK_DURATION_SEC - 1]))
        else:
            h_motion = 0.4

        candidates.append(
            _WindowFeatures(
                start_sec=start_sec,
                end_sec=start_sec + HOOK_DURATION_SEC,
                energy=win_rms,
                drop=drop,
                percussive=win_perc,
                brightness=win_bright,
                vocal_warmth=win_mid,
                bass=win_low,
                calmness=calmness,
                chorus_recurrence=chorus_rec,
                harmonic_motion=h_motion,
            )
        )

    for attr in ("energy", "percussive", "brightness", "vocal_warmth", "bass", "harmonic_motion"):
        _norm_window_attr(candidates, attr)

    return candidates


def _score_window_for_community(
    win: _WindowFeatures,
    target: SonicDNA,
    duration: int,
) -> float:
    chorus_affinity = 0.5 * target.energy + 0.5 * target.euphoria
    break_affinity = 0.55 * target.aggression + 0.45 * target.energy
    score = (
        target.energy * (0.42 * win.energy + 0.34 * win.drop + 0.24 * win.percussive)
        + target.aggression * (0.48 * win.percussive + 0.27 * win.bass + 0.25 * win.drop)
        + target.euphoria * (0.42 * win.brightness + 0.30 * win.drop + 0.28 * win.energy)
        + target.nostalgia * (0.50 * win.vocal_warmth + 0.28 * win.calmness + 0.22 * win.harmonic_motion)
        + target.melancholy * (0.52 * win.calmness + 0.30 * win.vocal_warmth + 0.18 * win.harmonic_motion)
        + 0.10 * chorus_affinity * win.chorus_recurrence
        + 0.10 * break_affinity * (0.6 * win.percussive + 0.4 * win.harmonic_motion)
    )

    rel_pos = win.start_sec / max(1, duration - HOOK_DURATION_SEC)
    if 0.12 <= rel_pos <= 0.85:
        score += 0.06
    elif rel_pos > 0.92:
        score -= 0.05
    return float(score)


def _describe_hook(
    win: _WindowFeatures,
    snapped_start: int,
    target: SonicDNA,
    bpm: int,
) -> Tuple[str, str]:
    ts = _format_ts(snapped_start)
    if win.percussive >= 0.72 and win.harmonic_motion >= 0.60:
        return (
            "Break Percuție + Mișcare Armonică",
            f"Break ritmic expresiv cu progresie dinamică de la {ts} ({bpm} BPM)",
        )
    if win.percussive >= 0.72 and (target.aggression >= 0.55 or target.energy >= 0.75):
        return (
            "Peak Percuție / Impact",
            f"Densitate maximă de percuție și atac ritmic la {ts} ({bpm} BPM)",
        )
    if win.drop >= 0.74 and win.chorus_recurrence >= 0.68:
        return (
            "Refren Recurent + Drop",
            f"Intrare de refren recurent la {ts} cu drop clar ({bpm} BPM)",
        )
    if win.drop >= 0.72 and (target.energy >= 0.65 or target.euphoria >= 0.65):
        return (
            "Drop Principal",
            f"Drop puternic la {ts} + explozie dinamică ({bpm} BPM)",
        )
    if win.bass >= 0.68 and target.aggression >= 0.55:
        return (
            "Peak Bass / Groove",
            f"Frecvențe joase pronunțate și tensiune ritmică de la {ts}",
        )
    if win.vocal_warmth >= 0.68 and target.nostalgia >= 0.55:
        return (
            "Pasaj Vocal Nostalgic",
            f"Pasaj melodic cald de la {ts}, potrivit pentru storytelling / POV",
        )
    if win.calmness >= 0.62 and target.melancholy >= 0.55:
        return (
            "Vocal Break Introspectiv",
            f"Secțiune atmosferică aerisită la {ts}, rezonanță emoțională ridicată",
        )
    if win.brightness >= 0.66 and target.euphoria >= 0.55:
        return (
            "Build-Up + Lift",
            f"Textură luminoasă de la {ts} cu lift ritmic pentru tranziții rapide",
        )
    return (
        "Groove Stabil",
        f"Segment cu retenție ridicată de la {ts} și groove stabil ({bpm} BPM)",
    )


def _find_lrc_snippet(
    lrc_lines: List[Tuple[int, str]],
    start_sec: int,
    end_sec: int,
    max_len: int = 54,
) -> str:
    """Return the first timestamped LRC lyric line overlapping [start_sec, end_sec], if any."""
    if not lrc_lines:
        return ""
    for ts, line in lrc_lines:
        if start_sec - 1 <= ts <= max(start_sec, end_sec - 2):
            trimmed = line.strip()
            if len(trimmed) > max_len:
                trimmed = trimmed[: max_len - 1].rstrip() + "…"
            return trimmed
    return ""


def select_hooks_by_community(
    analysis: AudioAnalysis,
    community_targets: Mapping[str, SonicDNA],
) -> Dict[str, HookSegment]:
    """Pick the optimal 15s hook per community with gentle diversity across niches."""
    candidates = _build_candidate_windows(analysis)
    if not candidates:
        return {
            cid: HookSegment(
                start_sec=0,
                end_sec=min(HOOK_DURATION_SEC, analysis.duration_sec),
                reason="Segment complet al piesei",
                section_label="Full Track",
            )
            for cid in community_targets
        }

    max_start = max(0, analysis.duration_sec - HOOK_DURATION_SEC)
    used_starts: List[int] = []
    hooks: Dict[str, HookSegment] = {}

    for cid, target_dna in community_targets.items():
        best_win = candidates[0]
        best_score = -1e9

        for win in candidates:
            score = _score_window_for_community(win, target_dna, analysis.duration_sec)
            for prev_start in used_starts:
                dist = abs(win.start_sec - prev_start)
                if dist < 10:
                    score -= 0.10 * (1.0 - dist / 10.0)
            if score > best_score:
                best_score = score
                best_win = win

        snapped_start = _snap_to_beat(best_win.start_sec, analysis.beat_times, max_start)
        end_sec = min(analysis.duration_sec, snapped_start + HOOK_DURATION_SEC)
        if analysis.duration_sec >= HOOK_DURATION_SEC and end_sec - snapped_start < HOOK_DURATION_SEC:
            snapped_start = max(0, analysis.duration_sec - HOOK_DURATION_SEC)
            end_sec = analysis.duration_sec

        used_starts.append(snapped_start)
        section_label, reason = _describe_hook(
            best_win, snapped_start, target_dna, analysis.bpm
        )
        lyric_snippet = _find_lrc_snippet(analysis.lrc_lines, int(snapped_start), int(end_sec))
        if lyric_snippet:
            reason = f'{reason} · „{lyric_snippet}”'
        hooks[cid] = HookSegment(
            start_sec=int(snapped_start),
            end_sec=int(end_sec),
            reason=reason,
            section_label=section_label,
        )

    return hooks
