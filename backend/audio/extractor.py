"""Audio loading and Sonic DNA feature extraction using librosa + FFmpeg."""

from dataclasses import dataclass, field
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from typing import Dict, List, Optional, Tuple
import unicodedata

import librosa
import numpy as np
import soundfile as sf

from backend.schemas import SonicDNA

SAMPLE_RATE = 22050
HOP_LENGTH = 512

# Krumhansl-Schmuckler key profiles for major/minor mood estimation
_MAJOR_PROFILE = np.array(
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    dtype=np.float64,
)
_MINOR_PROFILE = np.array(
    [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
    dtype=np.float64,
)

_LYRIC_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "melancholy": (
        "singur", "singura", "plang", "ploi", "ploaie", "lacrimi", "dor", "trist",
        "trista", "gol", "noapte", "umbre", "pierdut", "departe", "ranit", "frant",
        "durere", "sufer", "uitat", "plecat", "despartire", "depresie", "rece",
        "alone", "cry", "tears", "lonely", "broken", "hurt", "sad", "empty",
        "miss", "pain", "heartbreak", "goodbye", "cold", "llorar", "triste",
    ),
    "nostalgia": (
        "amintiri", "trecut", "odata", "vara", "copilarie", "strada", "acasa",
        "vechi", "poze", "noi doi", "apus", "oras", "cartier", "timpul", "candva",
        "memories", "yesterday", "summer", "old", "home", "back then", "forever",
        "retro", "fade", "vintage", "polaroid", "youth", "recuerdos",
    ),
    "aggression": (
        "foc", "sange", "razboi", "rup", "sparg", "fara mila", "dur", "nervi",
        "strada", "benzina", "dusmani", "haos", "ura", "hard", "rage", "fight",
        "kill", "war", "burn", "beast", "trap", "flex", "street", "gang", "hate",
        "scream", "savage", "drill", "riot", "fuego",
    ),
    "euphoria": (
        "dans", "dansez", "petrecere", "lumini", "cer", "zbor", "fericit", "liber",
        "soare", "iubire", "extaz", "mare", "stele", "zambet", "party", "dance",
        "lights", "fly", "high", "free", "sun", "love", "shine", "alive",
        "euphoria", "heaven", "magic", "fiesta", "baile", "amor",
    ),
    "energy": (
        "ritm", "bass", "club", "noaptea", "fuga", "viteza", "drop", "jump",
        "adrenalina", "rave", "boxe", "volum", "turbo", "run", "fast", "rush",
        "move", "loud", "pulse", "electric", "wild", "go", "boom",
    ),
}

_LRC_TAG_RE = re.compile(r"\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]")
_BRACKET_META_RE = re.compile(r"\[[^\]]{1,80}\]")
_PAREN_STRUCT_RE = re.compile(
    r"\(\s*(?:x\d+|\d+x|bis|refren|strof[aă]|pre-?refren|chorus|pre-?chorus|post-?chorus|"
    r"verse|bridge|intro|outro|hook|solo|instrumental|interlude|break|drop|"
    r"feat\.?|ft\.?|cu)\b[^)\n]{0,50}\)",
    re.IGNORECASE,
)
_PAREN_SPEAKER_RE = re.compile(
    r"(?:^\s*\([A-ZĂÂÎȘȚ0-9][^\n()]{0,40}\)\s*:?\s*$|\([^\n()]{1,40}\)\s*:)",
    re.MULTILINE,
)
_LINE_SECTION_RE = re.compile(
    r"^\s*(?:refren|strof[aă]|pre-?refren|chorus|pre-?chorus|post-?chorus|"
    r"verse|bridge|intro|outro|hook)\b[^\n:]{0,35}:\s*",
    re.IGNORECASE | re.MULTILINE,
)
_REPEAT_SUFFIX_RE = re.compile(r"\b(?:x\d+|\d+x)\b", re.IGNORECASE)


def _fold_diacritics(text: str) -> str:
    """Fold Romanian/European diacritics (ăâîșț -> aaist) into lowercase ASCII."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def _strip_lyric_annotations(text: str) -> str:
    """Strip Genius/Versuri.ro section headers, repeat tags (Refren x2), and speaker labels."""
    cleaned = _BRACKET_META_RE.sub(" ", text)
    cleaned = _PAREN_STRUCT_RE.sub(" ", cleaned)
    cleaned = _PAREN_SPEAKER_RE.sub(" ", cleaned)
    cleaned = _LINE_SECTION_RE.sub("", cleaned)
    cleaned = _REPEAT_SUFFIX_RE.sub(" ", cleaned)
    return re.sub(r"[ \t]+", " ", cleaned).strip()


def _parse_lrc_lines(lyrics: Optional[str]) -> List[Tuple[int, str]]:
    """Parse optional LRC timestamped lyrics (`[mm:ss] text`) into sorted `(sec, text)` pairs."""
    if not lyrics or "[" not in lyrics:
        return []
    parsed: List[Tuple[int, str]] = []
    for raw_line in lyrics.splitlines():
        tags = list(_LRC_TAG_RE.finditer(raw_line))
        if not tags:
            continue
        clean_text = _strip_lyric_annotations(_LRC_TAG_RE.sub("", raw_line)).strip()
        if not clean_text:
            continue
        for match in tags:
            mins = int(match.group(1))
            secs = int(match.group(2))
            parsed.append((mins * 60 + secs, clean_text))
    parsed.sort(key=lambda item: item[0])
    return parsed


_COMPILED_LYRIC_PATTERNS: Dict[str, Tuple[re.Pattern[str], ...]] = {
    dim: tuple(re.compile(rf"\b{re.escape(kw)}\b") for kw in keywords)
    for dim, keywords in _LYRIC_KEYWORDS.items()
}


@dataclass
class AudioAnalysis:
    """Extracted global and frame-level audio descriptors for a track."""

    bpm: int
    duration_sec: int
    sonic_dna: SonicDNA
    sr: int
    hop_length: int
    beat_times: np.ndarray
    rms: np.ndarray
    onset_env: np.ndarray
    centroid: np.ndarray
    rolloff: np.ndarray
    mid_energy: np.ndarray
    low_energy: np.ndarray
    chroma: np.ndarray
    genre: str
    mood_summary: str
    energy_curve: List[float]
    lrc_lines: List[Tuple[int, str]] = field(default_factory=list)


def _clamp01(value: float, low: float = 0.05, high: float = 0.97) -> float:
    return round(float(np.clip(value, low, high)), 3)


def _contrast(value: float, gain: float = 1.45, center: float = 0.48) -> float:
    """Gently stretch mid-clustered scores away from 50% while staying smooth in [0.05, 0.97]."""
    stretched = center + (value - center) * gain
    return _clamp01(stretched)


def _norm(value: float, low: float, high: float) -> float:
    if high <= low:
        return 0.5
    return float(np.clip((value - low) / (high - low), 0.0, 1.0))


def find_ffmpeg() -> str:
    """Locate a working ffmpeg executable across PATH, WinGet, LocalAppData, and imageio."""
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
        import imageio_ffmpeg  # type: ignore

        return str(imageio_ffmpeg.get_ffmpeg_exe())
    except Exception:
        return "ffmpeg"


def load_audio(file_path: Path, sr: int = SAMPLE_RATE) -> Tuple[np.ndarray, int]:
    """Load an audio file as mono float32, falling back to FFmpeg if needed."""
    try:
        y, loaded_sr = librosa.load(str(file_path), sr=sr, mono=True)
        if y.size > 0:
            return y.astype(np.float32), loaded_sr
    except Exception:
        pass

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = Path(tmp.name)

    try:
        cmd = [
            find_ffmpeg(),
            "-y",
            "-i",
            str(file_path),
            "-ac",
            "1",
            "-ar",
            str(sr),
            "-vn",
            str(tmp_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg decode failed: {proc.stderr.strip()}")
        y, loaded_sr = sf.read(str(tmp_path), dtype="float32", always_2d=False)
        if y.ndim > 1:
            y = np.mean(y, axis=1)
        return y.astype(np.float32), int(loaded_sr)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def _estimate_minor_affinity(chroma: np.ndarray) -> float:
    """Return a [0, 1] score where 1 leans strongly minor and 0 leans major."""
    mean_chroma = np.mean(chroma, axis=1)
    if np.sum(mean_chroma) <= 1e-8:
        return 0.5

    major_corrs = [
        np.corrcoef(mean_chroma, np.roll(_MAJOR_PROFILE, shift))[0, 1]
        for shift in range(12)
    ]
    minor_corrs = [
        np.corrcoef(mean_chroma, np.roll(_MINOR_PROFILE, shift))[0, 1]
        for shift in range(12)
    ]
    best_major = float(np.nanmax(major_corrs))
    best_minor = float(np.nanmax(minor_corrs))
    diff = best_minor - best_major
    return float(np.clip(0.5 + diff * 1.4, 0.0, 1.0))


def _estimate_danceability(
    onset_env: np.ndarray,
    sr: int,
    hop_length: int,
    perc_norm: float,
    onset_norm: float,
) -> float:
    """Estimate rhythmic pulse clarity / groove lock regardless of major vs. minor mode."""
    if onset_env.size < 16:
        return float(0.5 * perc_norm + 0.5 * onset_norm)

    tempogram = librosa.feature.tempogram(
        onset_envelope=onset_env, sr=sr, hop_length=hop_length
    )
    mean_tg = np.mean(tempogram, axis=1)
    # Ignore lag 0 (DC) when measuring rhythmic periodicity
    ac_slice = mean_tg[2:]
    if ac_slice.size == 0 or float(np.mean(ac_slice)) <= 1e-8:
        pulse_clarity = 0.5
    else:
        peak_ratio = float(np.max(ac_slice) / (np.mean(ac_slice) + 1e-8))
        pulse_clarity = _norm(peak_ratio, 1.6, 5.2)

    return float(np.clip(0.45 * pulse_clarity + 0.30 * perc_norm + 0.25 * onset_norm, 0.0, 1.0))


def _estimate_harmonic_richness(chroma: np.ndarray) -> float:
    """Measure pitch-class entropy across frames (higher for jazz/complex chords vs. drones)."""
    if chroma.size == 0:
        return 0.5
    col_sums = np.sum(chroma, axis=0, keepdims=True) + 1e-9
    probs = chroma / col_sums
    entropies = -np.sum(probs * np.log(probs + 1e-9), axis=0) / np.log(12.0)
    return _norm(float(np.mean(entropies)), 0.45, 0.90)


def _compute_energy_curve(rms: np.ndarray, bins: int = 48) -> List[float]:
    """Downsample RMS energy envelope into normalized [0, 1] points for UI visuals."""
    if rms.size == 0:
        return [0.5] * bins
    lo = float(np.percentile(rms, 5))
    hi = float(np.percentile(rms, 95))
    normed = np.clip((rms - lo) / max(hi - lo, 1e-8), 0.05, 1.0)
    chunks = np.array_split(normed, min(bins, len(normed)))
    curve = [round(float(np.mean(c)), 3) for c in chunks]
    return curve


def _infer_genre_and_mood(
    bpm: int,
    dna: SonicDNA,
    danceability: float,
    harmonic_richness: float,
    bass_norm: float,
) -> Tuple[str, str]:
    """Generate a concise human-friendly sonic category and Romanian mood summary."""
    if dna.energy >= 0.78 and dna.euphoria >= 0.80 and dna.aggression >= 0.72:
        genre = "Hyper / Rave Bass"
        mood = f"Energie explozivă și drops rapide la {bpm} BPM — făcută pentru edit-uri virale, gaming și rave POV."
    elif harmonic_richness >= 0.56 and danceability >= 0.50 and dna.aggression < 0.68:
        genre = "Urban Pop / Groove"
        mood = f"Groove ritmic, armonie caldă și prezență vocală la {bpm} BPM — ideală pentru POV, lifestyle și clipuri virale."
    elif dna.aggression >= 0.58 and bass_norm >= 0.45:
        genre = "Trap / Urban 808"
        mood = f"Sub-bass pronunțat și atac ritmic intens la {bpm} BPM — ideal pentru edit-uri dinamice și street POV."
    elif dna.energy >= 0.68 and dna.euphoria >= 0.64:
        genre = "Electronic / Dance Pop"
        mood = f"Energie ridicată și textură luminoasă la {bpm} BPM — construită pentru drop-uri de festival și tranziții."
    elif dna.melancholy >= 0.58 and dna.energy <= 0.52:
        genre = "Indie / Acoustic Ballad"
        mood = f"Atmosferă intimă și melodică la {bpm} BPM — potrivită pentru storytelling, versuri și cadre nostalgice."
    elif dna.nostalgia >= 0.66:
        genre = "Synth-Pop / Melodic Nocturn"
        mood = f"Textură caldă și melancolie cinematografică la {bpm} BPM — ideală pentru late-night drive și POV."
    else:
        genre = "Alt-Pop / Crossover"
        mood = f"Echilibru versatil între groove și melodicitate la {bpm} BPM — ușor de adaptat pe mai multe nișe."
    return genre, mood


def _apply_lyrics_nudge(dna: Dict[str, float], lyrics: Optional[str]) -> Dict[str, float]:
    """Apply diacritic-aware whole-word lyric nudges without overriding audio acoustics."""
    if not lyrics or not lyrics.strip():
        return dna

    cleaned = _strip_lyric_annotations(_LRC_TAG_RE.sub(" ", lyrics))
    folded = _fold_diacritics(cleaned)
    updated = dict(dna)
    hit_counts: Dict[str, int] = {}

    for dim, patterns in _COMPILED_LYRIC_PATTERNS.items():
        hits = sum(1 for pat in patterns if pat.search(folded))
        hit_counts[dim] = hits
        if hits > 0:
            boost = min(0.16, 0.035 * hits)
            updated[dim] = _clamp01(updated[dim] + boost)

    # Gentle emotional contrast when lyrics strongly contradict euphoria/melancholy
    mel_hits = hit_counts.get("melancholy", 0)
    eup_hits = hit_counts.get("euphoria", 0)
    if mel_hits >= 2 and mel_hits > eup_hits:
        updated["euphoria"] = _clamp01(updated["euphoria"] - min(0.06, 0.015 * (mel_hits - eup_hits)))
    elif eup_hits >= 2 and eup_hits > mel_hits:
        updated["melancholy"] = _clamp01(updated["melancholy"] - min(0.06, 0.015 * (eup_hits - mel_hits)))

    return updated


def apply_lyrics_to_analysis(analysis: AudioAnalysis, lyrics: Optional[str]) -> AudioAnalysis:
    """Apply lyrics mood nudge and LRC timestamps onto an already-extracted AudioAnalysis."""
    if not lyrics or not lyrics.strip():
        return analysis

    updated_dna = SonicDNA(**_apply_lyrics_nudge(analysis.sonic_dna.model_dump(), lyrics))
    analysis.sonic_dna = updated_dna
    analysis.lrc_lines = _parse_lrc_lines(lyrics)
    return analysis


def extract_audio_features(
    file_path: Path, lyrics: Optional[str] = None
) -> AudioAnalysis:
    """Analyze an MP3/WAV track and return BPM, duration, Sonic DNA, and frame curves."""
    y, sr = load_audio(file_path, sr=SAMPLE_RATE)
    if y.size == 0:
        raise ValueError("Audio file contains no samples.")

    # Peak-normalize gently so quiet/loud masters are comparable while preserving dynamics
    peak = float(np.max(np.abs(y)))
    if peak > 1e-6:
        y = y / max(peak, 1e-6) * 0.9

    duration_float = float(librosa.get_duration(y=y, sr=sr))
    duration_sec = max(1, int(round(duration_float)))

    stft_mag = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP_LENGTH))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)

    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP_LENGTH)[0]
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP_LENGTH)
    centroid = librosa.feature.spectral_centroid(S=stft_mag, sr=sr)[0]
    rolloff = librosa.feature.spectral_rolloff(S=stft_mag, sr=sr)[0]
    flatness = librosa.feature.spectral_flatness(S=stft_mag)[0]
    zcr = librosa.feature.zero_crossing_rate(y=y, hop_length=HOP_LENGTH)[0]
    chroma = librosa.feature.chroma_stft(S=stft_mag ** 2, sr=sr)

    tempo_raw, beat_frames = librosa.beat.beat_track(
        onset_envelope=onset_env, sr=sr, hop_length=HOP_LENGTH
    )
    tempo_val = float(np.atleast_1d(tempo_raw)[0]) if tempo_raw is not None else 120.0
    if not np.isfinite(tempo_val) or tempo_val <= 0:
        tempo_val = 120.0
    bpm = int(round(np.clip(tempo_val, 55.0, 200.0)))
    beat_times = librosa.frames_to_time(beat_frames, sr=sr, hop_length=HOP_LENGTH)

    # Frequency band energies per frame
    low_mask = (freqs >= 25.0) & (freqs < 180.0)
    mid_mask = (freqs >= 180.0) & (freqs < 2800.0)
    high_mask = freqs >= 2800.0

    power = stft_mag ** 2
    total_band = np.sum(power, axis=0) + 1e-9
    low_energy = np.sum(power[low_mask], axis=0) / total_band
    mid_energy = np.sum(power[mid_mask], axis=0) / total_band
    high_energy = np.sum(power[high_mask], axis=0) / total_band

    # Harmonic vs. percussive balance on a fast excerpt (up to first 60s)
    hpss_slice = y[: min(len(y), sr * 60)]
    y_harm, y_perc = librosa.effects.hpss(hpss_slice)
    harm_rms = float(np.sqrt(np.mean(y_harm ** 2)))
    perc_rms = float(np.sqrt(np.mean(y_perc ** 2)))
    perc_ratio = perc_rms / (harm_rms + perc_rms + 1e-8)

    # Aggregate statistics mapped to Sonic DNA dimensions
    rms_mean = float(np.mean(rms))
    rms_p90 = float(np.percentile(rms, 90))
    rms_std = float(np.std(rms))
    onset_mean = float(np.mean(onset_env))
    onset_peak = float(np.percentile(onset_env, 95))
    centroid_mean = float(np.mean(centroid))
    rolloff_mean = float(np.mean(rolloff))
    flatness_median = float(np.median(flatness))
    zcr_median = float(np.median(zcr))
    low_mean = float(np.mean(low_energy))
    mid_mean = float(np.mean(mid_energy))
    high_mean = float(np.mean(high_energy))

    loudness_norm = _norm(rms_mean, 0.06, 0.28)
    peak_norm = _norm(rms_p90, 0.12, 0.44)
    dynamic_lift = _norm(rms_std, 0.025, 0.14)
    onset_norm = _norm(onset_mean, 0.5, 1.9)
    onset_punch = _norm(onset_peak, 2.0, 7.5)
    bright_norm = _norm(centroid_mean, 750.0, 2900.0)
    air_norm = _norm(rolloff_mean, 1500.0, 5800.0)
    grit_norm = _norm(flatness_median, 0.001, 0.020)
    zcr_norm = _norm(zcr_median, 0.025, 0.125)
    bass_norm = _norm(low_mean, 0.06, 0.44)
    warm_mid_norm = _norm(mid_mean, 0.30, 0.80)
    perc_norm = _norm(perc_ratio, 0.14, 0.54)
    minor_affinity = _estimate_minor_affinity(chroma)
    major_affinity = 1.0 - minor_affinity
    danceability = _estimate_danceability(onset_env, sr, HOP_LENGTH, perc_norm, onset_norm)
    # Gate harmonic richness by tonality (1 - grit) so distorted noise doesn't look like jazz chords
    harmonic_richness = _estimate_harmonic_richness(chroma) * (1.0 - 0.65 * grit_norm)

    # Half-time trap/dubstep guard: a 70-86 BPM track with dense percussive transients
    # feels twice as energetic as a slow ballad at the same tracked pulse.
    effective_tempo = tempo_val
    if tempo_val < 88.0 and (perc_norm >= 0.50 or onset_norm >= 0.52):
        subdivision_factor = float(np.clip(0.5 * perc_norm + 0.5 * onset_norm, 0.0, 1.0))
        effective_tempo = tempo_val * (1.0 + 0.85 * subdivision_factor)

    tempo_norm = _norm(effective_tempo, 72.0, 155.0)
    mid_tempo_warmth = float(np.exp(-((effective_tempo - 102.0) / 30.0) ** 2))
    # Minor-key tracks that groove heavily (Latin jazz, house, trap) shouldn't read purely sad,
    # while keeping subtle moody/noir character when brightness is moderate.
    melancholic_minor = minor_affinity * (1.0 - 0.38 * danceability)

    raw_dna = {
        "energy": _contrast(
            0.18 * loudness_norm
            + 0.18 * peak_norm
            + 0.24 * onset_norm
            + 0.20 * tempo_norm
            + 0.10 * perc_norm
            + 0.10 * danceability,
            gain=1.35,
            center=0.48,
        ),
        "melancholy": _contrast(
            0.34 * melancholic_minor
            + 0.24 * (1.0 - tempo_norm)
            + 0.22 * (1.0 - bright_norm)
            + 0.20 * (1.0 - danceability),
            gain=1.30,
            center=0.44,
        ),
        "nostalgia": _contrast(
            0.28 * warm_mid_norm
            + 0.28 * mid_tempo_warmth
            + 0.22 * (1.0 - grit_norm)
            + 0.12 * harmonic_richness
            + 0.10 * (0.5 * minor_affinity + 0.5 * (1.0 - bass_norm)),
            gain=1.35,
            center=0.50,
        ),
        "aggression": _contrast(
            0.22 * perc_norm
            + 0.16 * bass_norm
            + 0.26 * grit_norm
            + 0.16 * onset_punch
            + 0.20 * zcr_norm,
            gain=1.12,
            center=0.46,
        ),
        "euphoria": _contrast(
            0.24 * danceability
            + 0.24 * bright_norm
            + 0.16 * air_norm
            + 0.14 * dynamic_lift
            + 0.12 * major_affinity
            + 0.10 * tempo_norm,
            gain=1.35,
            center=0.48,
        ),
    }

    nudged_dna = _apply_lyrics_nudge(raw_dna, lyrics)
    sonic_dna = SonicDNA(**nudged_dna)
    energy_curve = _compute_energy_curve(rms, bins=48)
    lrc_lines = _parse_lrc_lines(lyrics)
    genre, mood_summary = _infer_genre_and_mood(
        bpm=bpm,
        dna=sonic_dna,
        danceability=danceability,
        harmonic_richness=harmonic_richness,
        bass_norm=bass_norm,
    )

    return AudioAnalysis(
        bpm=bpm,
        duration_sec=duration_sec,
        sonic_dna=sonic_dna,
        sr=sr,
        hop_length=HOP_LENGTH,
        beat_times=beat_times,
        rms=rms,
        onset_env=onset_env,
        centroid=centroid,
        rolloff=rolloff,
        mid_energy=mid_energy,
        low_energy=low_energy,
        chroma=chroma,
        genre=genre,
        mood_summary=mood_summary,
        energy_curve=energy_curve,
        lrc_lines=lrc_lines,
    )
