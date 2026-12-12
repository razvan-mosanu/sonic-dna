"""Optional zero-key lyrics & synced LRC auto-lookup via LRCLIB (https://lrclib.net)."""

import json
import re
from typing import Any, Dict, List, Optional
from urllib import parse, request

from backend.audio.extractor import _fold_diacritics

LRCLIB_SEARCH_URL = "https://lrclib.net/api/search"
USER_AGENT = "SonicDNA/1.0 (https://github.com/razvan-mosanu/sonic-dna)"

_GENERIC_PREFIXES = (
    "whatsapp",
    "demo",
    "track",
    "audio",
    "recording",
    "voice",
    "video",
    "clip",
    "piesa ta",
    "piesa demo",
    "test",
    "untitled",
    "new recording",
    "screen recording",
)
_WORD_RE = re.compile(r"[a-z0-9]{2,}")
_STOPWORDS = {"the", "and", "feat", "ft", "official", "video", "audio", "remix", "edit", "version"}


def _is_generic_title(title: str) -> bool:
    folded = _fold_diacritics(title).strip()
    if len(re.findall(r"[a-z]", folded)) < 3:
        return True
    for prefix in _GENERIC_PREFIXES:
        if folded == prefix or folded.startswith(f"{prefix} ") or folded.startswith(f"{prefix}-") or folded.startswith(f"{prefix}_"):
            return True
    return False


def _clean_query(title: str) -> str:
    cleaned = re.sub(r"[\[\(\{][^\]\)\}]{1,40}[\]\)\}]", " ", title)
    cleaned = re.sub(r"[_\-]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _meaningful_tokens(text: str) -> set[str]:
    folded = _fold_diacritics(text)
    return {tok for tok in _WORD_RE.findall(folded) if tok not in _STOPWORDS}


def search_lrclib_candidates(title: str, timeout: float = 2.5) -> List[Dict[str, Any]]:
    """Query LRCLIB search endpoint with short timeout; returns [] on any error or generic title."""
    if not title or _is_generic_title(title):
        return []

    query = _clean_query(title)
    if not query or _is_generic_title(query):
        return []

    url = f"{LRCLIB_SEARCH_URL}?{parse.urlencode({'q': query})}"
    req = request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return []
            payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
            return payload if isinstance(payload, list) else []
    except Exception:
        return []


def select_best_lyrics(
    candidates: List[Dict[str, Any]],
    title: str,
    duration_sec: int,
    max_duration_diff_sec: float = 22.0,
) -> Optional[str]:
    """Pick the best synced (.lrc) or plain lyrics matching title tokens and track duration."""
    if not candidates or duration_sec < 25:
        return None

    query_tokens = _meaningful_tokens(_clean_query(title))
    if not query_tokens:
        return None

    best_lyrics: Optional[str] = None
    best_rank = -1e9

    for item in candidates:
        if not isinstance(item, dict) or item.get("instrumental"):
            continue

        synced = (item.get("syncedLyrics") or "").strip()
        plain = (item.get("plainLyrics") or "").strip()
        chosen_text = synced or plain
        if not chosen_text:
            continue

        cand_dur = item.get("duration")
        dur_penalty = 0.0
        if duration_sec >= 25 and isinstance(cand_dur, (int, float)) and cand_dur > 0:
            diff = abs(float(cand_dur) - float(duration_sec))
            if diff > max_duration_diff_sec:
                continue
            dur_penalty = diff / max_duration_diff_sec

        cand_label = f"{item.get('artistName') or ''} {item.get('trackName') or ''}"
        cand_tokens = _meaningful_tokens(cand_label)
        if not cand_tokens:
            continue

        overlap_ratio = len(query_tokens & cand_tokens) / len(query_tokens)
        if overlap_ratio < 0.5:
            continue

        # Strongly prefer synced LRC lyrics and tight duration/title matches
        rank = overlap_ratio * 2.0 + (0.6 if synced else 0.0) - dur_penalty * 0.8
        if rank > best_rank:
            best_rank = rank
            best_lyrics = chosen_text

    return best_lyrics
