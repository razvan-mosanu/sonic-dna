"""FastAPI router for 9:16 MP4 export and TikTok OAuth 2.0 + Drafts Push (Content Posting API v2)."""

from __future__ import annotations

import base64
import hashlib
import json
import os
from pathlib import Path
import secrets
import time
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
import requests
from starlette.concurrency import run_in_threadpool

from backend.services.video_exporter import export_vertical_tiktok_mp4

router = APIRouter(prefix="/tiktok", tags=["tiktok"])

BACKEND_DIR = Path(__file__).resolve().parents[1]
TOKEN_PATH = BACKEND_DIR / "cache" / "tiktok_token.json"

TIKTOK_AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/"
TIKTOK_TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/"
TIKTOK_USER_INFO_URL = "https://open.tiktokapis.com/v2/user/info/"
TIKTOK_INBOX_INIT_URL = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"
TIKTOK_STUDIO_UPLOAD_URL = "https://www.tiktok.com/tiktokstudio/upload"

# In-memory PKCE state map: state -> { code_verifier, created_at }
_OAUTH_STATES: Dict[str, Dict[str, Any]] = {}


def _get_config() -> dict:
    client_key = os.getenv("TIKTOK_CLIENT_KEY", "").strip()
    client_secret = os.getenv("TIKTOK_CLIENT_SECRET", "").strip()
    redirect_uri = os.getenv(
        "TIKTOK_REDIRECT_URI", "http://localhost:8000/api/tiktok/callback"
    ).strip()
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000").strip().rstrip("/")
    return {
        "client_key": client_key,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "frontend_url": frontend_url,
        "configured": bool(client_key and client_secret),
    }


def _load_token() -> Optional[Dict[str, Any]]:
    if not TOKEN_PATH.exists():
        return None
    try:
        return json.loads(TOKEN_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None


def _save_token(data: Dict[str, Any]) -> None:
    TOKEN_PATH.parent.mkdir(parents=True, exist_ok=True)
    TOKEN_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _refresh_token_if_needed(token: Dict[str, Any], cfg: dict) -> Dict[str, Any]:
    now = time.time()
    if token.get("expires_at", 0) > now + 60:
        return token

    refresh_tok = token.get("refresh_token")
    if not refresh_tok or not cfg["configured"]:
        return token

    resp = requests.post(
        TIKTOK_TOKEN_URL,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        data={
            "client_key": cfg["client_key"],
            "client_secret": cfg["client_secret"],
            "grant_type": "refresh_token",
            "refresh_token": refresh_tok,
        },
        timeout=15,
    )
    if resp.ok:
        payload = resp.json()
        if payload.get("access_token"):
            token["access_token"] = payload["access_token"]
            token["refresh_token"] = payload.get("refresh_token", refresh_tok)
            token["expires_at"] = now + int(payload.get("expires_in", 86400))
            _save_token(token)
    return token


class ExportClipRequest(BaseModel):
    track_title: str
    start_sec: float = Field(..., ge=0.0)
    end_sec: float = Field(..., gt=0.0)
    audio_url: Optional[str] = None
    video_url: Optional[str] = None
    hook_overlay: str = ""
    caption: str = ""
    hashtags: List[str] = Field(default_factory=list)
    storyboard_urls: List[str] = Field(default_factory=list)


@router.get("/status")
def tiktok_status() -> dict:
    """Return TikTok OAuth configuration & current user connection status."""
    cfg = _get_config()
    token = _load_token()
    connected = bool(cfg["configured"] and token and token.get("access_token"))
    return {
        "configured": cfg["configured"],
        "connected": connected,
        "username": token.get("display_name") if connected and token else None,
        "avatar_url": token.get("avatar_url") if connected and token else None,
        "redirect_uri": cfg["redirect_uri"],
    }


@router.get("/auth-url")
def tiktok_auth_url() -> dict:
    """Generate TikTok OAuth 2.0 + PKCE login URL (connect once, stay logged in)."""
    cfg = _get_config()
    if not cfg["configured"]:
        raise HTTPException(
            status_code=400,
            detail=(
                "TikTok API nu este configurat încă în backend/.env "
                "(setează TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET și TIKTOK_REDIRECT_URI)."
            ),
        )

    state = secrets.token_urlsafe(24)
    code_verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")

    _OAUTH_STATES[state] = {
        "code_verifier": code_verifier,
        "created_at": time.time(),
    }

    query = urlencode(
        {
            "client_key": cfg["client_key"],
            "scope": "user.info.basic,video.upload",
            "response_type": "code",
            "redirect_uri": cfg["redirect_uri"],
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
    )
    return {"auth_url": f"{TIKTOK_AUTH_URL}?{query}"}


@router.get("/callback")
def tiktok_callback(
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
) -> RedirectResponse:
    """Handle TikTok OAuth redirect, store persistent access/refresh token, and return to app."""
    cfg = _get_config()
    frontend = cfg["frontend_url"]

    if error or not code or not state:
        return RedirectResponse(f"{frontend}/?tiktok=error&reason={error or 'missing_code'}")

    saved_state = _OAUTH_STATES.pop(state, None)
    if not saved_state:
        return RedirectResponse(f"{frontend}/?tiktok=error&reason=invalid_state")

    token_resp = requests.post(
        TIKTOK_TOKEN_URL,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        data={
            "client_key": cfg["client_key"],
            "client_secret": cfg["client_secret"],
            "code": code,
            "grant_type": "authorization_code",
            "redirect_uri": cfg["redirect_uri"],
            "code_verifier": saved_state["code_verifier"],
        },
        timeout=20,
    )
    if not token_resp.ok:
        return RedirectResponse(f"{frontend}/?tiktok=error&reason=token_exchange_failed")

    payload = token_resp.json()
    access_token = payload.get("access_token")
    if not access_token:
        return RedirectResponse(f"{frontend}/?tiktok=error&reason=no_access_token")

    display_name = "Cont TikTok"
    avatar_url = None
    try:
        info_resp = requests.get(
            TIKTOK_USER_INFO_URL,
            params={"fields": "open_id,display_name,avatar_url"},
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        if info_resp.ok:
            user_data = info_resp.json().get("data", {}).get("user", {})
            display_name = user_data.get("display_name") or display_name
            avatar_url = user_data.get("avatar_url")
    except Exception:
        pass

    _save_token(
        {
            "open_id": payload.get("open_id"),
            "access_token": access_token,
            "refresh_token": payload.get("refresh_token"),
            "expires_at": time.time() + int(payload.get("expires_in", 86400)),
            "display_name": display_name,
            "avatar_url": avatar_url,
        }
    )

    return RedirectResponse(f"{frontend}/?tiktok=connected")


@router.post("/disconnect")
def tiktok_disconnect() -> dict:
    """Forget the saved TikTok OAuth token."""
    TOKEN_PATH.unlink(missing_ok=True)
    return {"connected": False}


@router.post("/export")
async def export_clip(payload: ExportClipRequest) -> dict:
    """Render and return a downloadable 9:16 H.264/AAC MP4 ready for TikTok/Reels."""
    try:
        result = await run_in_threadpool(
            export_vertical_tiktok_mp4,
            track_title=payload.track_title,
            start_sec=payload.start_sec,
            end_sec=payload.end_sec,
            audio_url=payload.audio_url,
            video_url=payload.video_url,
            hook_overlay=payload.hook_overlay,
            storyboard_urls=payload.storyboard_urls,
        )
        return {
            "export_url": result["export_url"],
            "filename": result["filename"],
            "size_bytes": result["size_bytes"],
            "duration_sec": result["duration_sec"],
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Export 9:16 eșuat: {exc}") from exc


def _upload_mp4_to_tiktok_drafts(file_path: Path, access_token: str) -> dict:
    video_bytes = file_path.read_bytes()
    video_size = len(video_bytes)

    init_resp = requests.post(
        TIKTOK_INBOX_INIT_URL,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json; charset=UTF-8",
        },
        json={
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": video_size,
                "chunk_size": video_size,
                "total_chunk_count": 1,
            }
        },
        timeout=25,
    )
    init_json = init_resp.json() if init_resp.content else {}
    err_obj = init_json.get("error", {})
    if not init_resp.ok or (err_obj and err_obj.get("code") not in (None, "ok")):
        raise RuntimeError(
            err_obj.get("message") or f"TikTok init failed ({init_resp.status_code})"
        )

    data = init_json.get("data", {})
    upload_url = data.get("upload_url")
    publish_id = data.get("publish_id")
    if not upload_url:
        raise RuntimeError("TikTok API nu a returnat upload_url.")

    put_resp = requests.put(
        upload_url,
        headers={
            "Content-Type": "video/mp4",
            "Content-Length": str(video_size),
            "Content-Range": f"bytes 0-{video_size - 1}/{video_size}",
        },
        data=video_bytes,
        timeout=90,
    )
    if put_resp.status_code not in (200, 201, 204):
        raise RuntimeError(f"TikTok video binary upload failed ({put_resp.status_code})")

    return {"publish_id": publish_id}


@router.post("/publish")
async def publish_to_tiktok(payload: ExportClipRequest) -> dict:
    """
    1. Render real 9:16 MP4 via FFmpeg.
    2. If TikTok OAuth is connected -> push directly to TikTok Drafts/Inbox (git-push style!).
    3. Otherwise -> return ready-to-download MP4 + TikTok Studio fallback URL.
    """
    try:
        exported = await run_in_threadpool(
            export_vertical_tiktok_mp4,
            track_title=payload.track_title,
            start_sec=payload.start_sec,
            end_sec=payload.end_sec,
            audio_url=payload.audio_url,
            video_url=payload.video_url,
            hook_overlay=payload.hook_overlay,
            storyboard_urls=payload.storyboard_urls,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Randarea MP4 9:16 a eșuat: {exc}") from exc

    cfg = _get_config()
    token = _load_token()

    if cfg["configured"] and token and token.get("access_token"):
        token = await run_in_threadpool(_refresh_token_if_needed, token, cfg)
        try:
            upload_res = await run_in_threadpool(
                _upload_mp4_to_tiktok_drafts,
                Path(exported["file_path"]),
                token["access_token"],
            )
            return {
                "status": "uploaded_to_drafts",
                "publish_id": upload_res["publish_id"],
                "export_url": exported["export_url"],
                "filename": exported["filename"],
                "username": token.get("display_name"),
                "message": "Clipul 9:16 a fost trimis direct în TikTok Drafts / Inbox!",
            }
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Upload-ul către TikTok API a eșuat: {exc}",
            ) from exc

    if cfg["configured"] and not token:
        return {
            "status": "auth_required",
            "export_url": exported["export_url"],
            "filename": exported["filename"],
            "message": "Conectează-ți contul TikTok o singură dată pentru upload direct în Drafts.",
        }

    return {
        "status": "export_ready",
        "export_url": exported["export_url"],
        "filename": exported["filename"],
        "size_bytes": exported["size_bytes"],
        "duration_sec": exported["duration_sec"],
        "tiktok_upload_url": TIKTOK_STUDIO_UPLOAD_URL,
        "message": "Clipul MP4 9:16 a fost generat! Îl descarci automat și îl poți trage în TikTok Studio (sau adaugă cheile TikTok API în backend/.env pentru push direct).",
    }
