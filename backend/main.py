"""FastAPI entry point for Sonic DNA backend."""

import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.routers import analyze

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

STATIC_DIR = BACKEND_DIR / "static"
UPLOADS_DIR = STATIC_DIR / "uploads"
STORYBOARDS_DIR = STATIC_DIR / "storyboards"
EXPORTS_DIR = STATIC_DIR / "exports"
CACHE_DIR = BACKEND_DIR / "cache"

for directory in (UPLOADS_DIR, STORYBOARDS_DIR, EXPORTS_DIR, CACHE_DIR):
    directory.mkdir(parents=True, exist_ok=True)

DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
]
raw_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
allowed_origins = (
    [origin.strip().rstrip("/") for origin in raw_origins.split(",") if origin.strip()]
    if raw_origins
    else DEFAULT_ORIGINS
)
allow_wildcard = allowed_origins == ["*"]

app = FastAPI(title="Sonic DNA API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=not allow_wildcard,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.include_router(analyze.router, prefix="/api", tags=["analyze"])

# Optional router from Omul 3 (viral concepts) when present
try:
    from backend.routers import concepts  # type: ignore

    app.include_router(concepts.router, prefix="/api", tags=["concepts"])
except ImportError:
    pass


# Optional router for 9:16 MP4 export & TikTok OAuth / Drafts publish
try:
    from backend.routers import tiktok  # type: ignore

    app.include_router(tiktok.router, prefix="/api", tags=["tiktok"])
except ImportError:
    pass


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
