# Sonic DNA — Ghid de Start & Arhitectură Echipă (Hackstage 24h)

**Repo:** `https://github.com/razvan-mosanu/sonic-dna`  
**Track:** Fans & Audience  
**Ideea pe scurt:** Platformă AI în care un artist încarcă o piesă (MP3), vede amprenta emoțională (*Sonic DNA*) mapată într-un graf 3D peste micro-comunități de fani, dă click pe o nișă, ascultă instant hook-ul optim de 15 secunde și primește 3 concepte de TikTok/Reels gata de filmat (script, caption, storyboard).

---

## 1. Împărțirea pe roluri (3 persoane în paralel, 0 conflicte)

Regula de aur: **1 om = 1 zonă de cod**. Nu ne atingem de folderele altuia și nu schimbăm formatul JSON fără să anunțăm pe toată lumea.

| Persoană | Rol | Branch Git | Foldere deținute exclusiv | Ce livrează |
|---|---|---|---|---|
| **Răzvan (Omul 1)** | **Frontend & Vizualizare 3D** | `feat/frontend` | `frontend/` | Next.js + Tailwind + `shadcn/ui`, upload MP3, player `wavesurfer.js` (cu regiuni 15s), graf 3D (`react-force-graph-3d`), panou concepte TikTok & storyboard. Pornește pe date mock (`NEXT_PUBLIC_USE_MOCK=true`). |
| **Colegul 2 (Omul 2)** | **Backend Audio & Sonic DNA** | `feat/audio-dna` | `backend/routers/analyze.py`, `backend/audio/` | `POST /api/analyze` (+ `GET /api/demos` pt. backup cache): procesare MP3 cu `librosa` + FFmpeg, detectare hook-uri 15s, extragere Sonic DNA, cosine similarity și coordonate 3D. |
| **Colegul 3 (Omul 3)** | **AI Viral Engine, Date & Pitch** | `feat/viral-concepts` | `backend/routers/concepts.py`, `backend/ai/`, `shared/communities.json`, `pitch/` | `POST /api/generate-concepts` (LLM JSON strict -> 3 scripturi TikTok + imagini storyboard), lista cu 15–20 micro-comunități + 2–3 profiluri simulate de juriu, 3 piese românești de test și pitch-ul de 3 minute. |

> **Notă dacă unul dintre voi este pe Design / Produs / Non-tech:**  
> Omul 3 se ocupă de UI/UX feedback, definirea celor 15–20 de micro-comunități, ingineria de prompturi (testate direct în Gemini/AI Studio), alegerea celor 3 piese de test și deck-ul de pitch, iar Omul 2 preia și endpoint-ul `/api/generate-concepts` după ce primește promptul și schema de la Omul 3.

---

## 2. Structura Repo-ului

```text
sonic-dna/
├── TEAM_ONBOARDING.md          # Acest ghid (context și pentru agenții AI)
├── .gitignore                  # Ignoră node_modules, .next, .venv, .env, __pycache__
├── shared/
│   ├── communities.json        # 15-20 micro-comunități + vectori/descrieri (Omul 3)
│   ├── mock_analyze.json       # Contract + date mock pentru /api/analyze
│   └── mock_concepts.json      # Contract + date mock pentru /api/generate-concepts
├── frontend/                   # DOAR Răzvan (Next.js App Router + TypeScript)
└── backend/                    # Python + FastAPI
    ├── main.py                 # App FastAPI + CORS + mount static + import routere
    ├── schemas.py              # Modele Pydantic comune (aliniate cu shared/)
    ├── requirements.txt
    ├── routers/
    │   ├── analyze.py          # DOAR Omul 2
    │   └── concepts.py         # DOAR Omul 3
    ├── audio/                  # DOAR Omul 2 (librosa, embeddings, matcher 3D)
    ├── ai/                     # DOAR Omul 3 (viral_engine, storyboard)
    └── cache/                  # Răspunsuri pre-calculate pentru demo-ul de backup
```

---

## 3. Contractul API & JSON (înghețat din minutul 45)

Backend-ul rulează pe `http://localhost:8000` (cu CORS deschis pentru `http://localhost:3000`).  
Frontend-ul rulează pe `http://localhost:3000`.

### Endpoint 1 — `POST /api/analyze` (Omul 2)
- **Request:** `multipart/form-data`
  - `file`: fișier `.mp3` / `.wav` (opțional dacă se trimite `demo_id`)
  - `title`: string (opțional)
  - `lyrics`: string (opțional)
  - `demo_id`: string (opțional, pentru mod Instant Demo din cache)
- **Response (`200 OK`):**

```json
{
  "track": {
    "id": "piesa-demo",
    "title": "Piesa Demo",
    "bpm": 124,
    "duration_sec": 195,
    "audio_url": "/static/uploads/piesa-demo.mp3"
  },
  "sonic_dna": {
    "energy": 0.82,
    "melancholy": 0.35,
    "nostalgia": 0.61,
    "aggression": 0.40,
    "euphoria": 0.74
  },
  "graph_nodes": [
    {
      "id": "track",
      "label": "Piesa Ta",
      "type": "track",
      "score": 1.0,
      "x": 0,
      "y": 0,
      "z": 0
    },
    {
      "id": "late-night",
      "label": "Late-Night Drive",
      "type": "community",
      "score": 0.91,
      "x": 12,
      "y": -5,
      "z": 8
    },
    {
      "id": "jury-1",
      "label": "Profil Juriu #1",
      "type": "jury",
      "score": 0.84,
      "x": -8,
      "y": 6,
      "z": 10
    }
  ],
  "graph_links": [
    { "source": "track", "target": "late-night", "weight": 0.91 },
    { "source": "track", "target": "jury-1", "weight": 0.84 }
  ],
  "hooks_by_community": {
    "late-night": {
      "start_sec": 48,
      "end_sec": 63,
      "reason": "Drop atmosferic + vers introspectiv"
    }
  }
}
```

### Endpoint 2 — `POST /api/generate-concepts` (Omul 3)
Se apelează când utilizatorul dă click pe o micro-comunitate din graful 3D (în timp ce `wavesurfer.js` sare deja la `start_sec`–`end_sec`).

- **Request (`application/json`):**

```json
{
  "track_title": "Piesa Demo",
  "sonic_dna": {
    "energy": 0.82,
    "melancholy": 0.35,
    "nostalgia": 0.61,
    "aggression": 0.40,
    "euphoria": 0.74
  },
  "community_id": "late-night",
  "community_label": "Late-Night Drive",
  "hook": {
    "start_sec": 48,
    "end_sec": 63,
    "reason": "Drop atmosferic + vers introspectiv"
  }
}
```

- **Response (`200 OK`):**

```json
{
  "community_id": "late-night",
  "concepts": [
    {
      "id": "concept-1",
      "title": "POV: Orașul la 02:00 după ce ai închis tot",
      "trend_angle": "Slow-motion car window + lyric overlay",
      "hook_overlay": "Piesa asta sună a ultimul drum spre casă.",
      "script": "Sec 0-3: Cadru din mașină cu luminile orașului în blur. Sec 3-10: Trecere pe beat drop spre oglinda retrovizoare. Sec 10-15: Text cu titlul piesei + call-to-action.",
      "caption": "Cine mai ascultă asta pe repeat la 2 noaptea? 🌃🎧",
      "hashtags": ["#latenightdrive", "#muzicaromaneasca", "#fyp", "#newmusic"],
      "storyboard_frames": [
        {
          "frame": 1,
          "description": "Interior mașină noaptea, lumini neon reflectate pe geam",
          "image_url": "/static/storyboards/late-night-c1-f1.png"
        },
        {
          "frame": 2,
          "description": "Close-up pe volan și bord la intrarea pe refren",
          "image_url": "/static/storyboards/late-night-c1-f2.png"
        },
        {
          "frame": 3,
          "description": "Cadru larg cu bulevardul gol și titlul piesei centrat",
          "image_url": "/static/storyboards/late-night-c1-f3.png"
        }
      ]
    }
  ]
}
```

### Endpoint-uri utilitare (în `backend/main.py` / `analyze.py`)
- `GET /api/health` -> `{"status": "ok"}`
- `GET /api/demos` -> listă cu cele 2–3 piese pre-procesate pentru butonul **Instant Demo** (plasă de siguranță pentru prezentarea live).

---

## 4. Reguli pentru Git & Agenți AI (Antigravity)

1. **Lucrați pe branch-uri separate:** `feat/frontend`, `feat/audio-dna`, `feat/viral-concepts`. Facem merge în `main` doar la punctele de sincronizare.
2. **Prompt obligatoriu pentru agenții voștri AI:**  
   > *„Lucrezi exclusiv în folderul tău (`frontend/` sau `backend/routers/analyze.py` + `backend/audio/` sau `backend/routers/concepts.py` + `backend/ai/`). Nu modifica fișierele colegilor și nu redenumi cheile din contractul JSON fără aprobare.”*
3. **Verificare rapidă în primele 30 de minute pe fiecare laptop:**
   - **Frontend (Răzvan):** Node 20+, `npm install` funcțional.
   - **Backend (Omul 2 & 3):** Python 3.11+, `ffmpeg -version` funcțional în terminal, `GEMINI_API_KEY` valid în `backend/.env`.

---

## 5. Checklist & Ritm pe ore

- [ ] **Ora 0–1 (Toți 3):** Clone repo, verificare Node / Python / FFmpeg, stabilire exactă a celor 15–20 micro-comunități și înghețarea `mock_analyze.json` + `mock_concepts.json`.
- [ ] **Ora 1–5 (Sprint 1):**
  - Răzvan: Upload UI + `wavesurfer.js` + graf 3D + panou concepte (pe mock).
  - Omul 2: `POST /api/analyze` funcțional pe un MP3 real.
  - Omul 3: `POST /api/generate-concepts` returnează 3 concepte + imagini storyboard.
- [ ] **Ora 5–6 (Sync 1):** Merge în `main`, dezactivare `NEXT_PUBLIC_USE_MOCK`, test cap-coadă pe o piesă reală.
- [ ] **Ora 6–12 (Sprint 2 – Calibrare):**
  - Testare pe 3 piese total diferite (ex. trap agresiv, baladă pop, electronic/dance).
  - Ajustare scoruri ca graful 3D să fie echilibrat vizual.
  - Salvare rezultate în `backend/cache/` pentru modul **Instant Demo**.
  - Loader cu pași în UI (*„Extracting Sonic DNA...”*, *„Mapping micro-communities...”*).
- [ ] **Ora 12–15 (Code Freeze & Demo Prep):** Fără feature-uri noi. Test complet pe laptopul care urcă pe scenă + repetiție pitch de 3 minute.
