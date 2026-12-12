# Sonic DNA — Sync & Integration Checklist (pentru agenții AI Backend & Pitch)

Acest fișier conține ultimele fix-uri și task-uri de integrare înainte de demo-ul live.  
**Regulă strictă:** fiecare agent lucrează exclusiv în zona lui (`backend/` și `pitch/`). **Nu modificați `frontend/`** — fix-ul de frontend (`video_url` în `frontend/src/lib/api.ts`) este deja aplicat pe `main`.

---

## Status curent pe `main`
- ✅ **Frontend (`Răzvan`):**
  - `frontend/src/lib/api.ts` rezolvă acum atât `track.audio_url`, cât și `track.video_url` către `http://localhost:8000/static/...` în modul **Live Backend**.
  - Partea 3D a fost scoasă complet și înlocuită cu **Harta de Rezonanță (stil Obsidian)** cu inele concentrice, slider de **Prag (`≥40%–92%`)**, toggle `#Tags` / `Juriu` și buton **`+ Jurat`** live.
  - Suport complet pentru upload **`.mp3` / `.wav` / `.mp4` / `.webm`**, **Hook Editor interactiv** (drag/resize pe waveform), **Preview live 9:16 TikTok/Reels** (redă clipul video real de 15s + keyframe-uri extrase) și **Copiază Brief**.

---

## Task-uri de rezolvat acum (Backend + Pitch)

### 1. [URGENT] Dependențe lipsă în `backend/requirements.txt` & `backend/.env.example` (Omul 2 / Omul 3)
- **Problema:** `backend/ai/viral_engine.py` importă `google.genai`, iar `backend/ai/storyboard.py` importă `PIL` (`pillow`), dar niciuna nu este trecută în `backend/requirements.txt`. Deoarece `backend/main.py` face `try: from backend.routers import concepts except ImportError: pass`, dacă aceste 2 pachete lipsesc, endpoint-ul `POST /api/generate-concepts` nu se montează deloc (404 silențios).
- **Ce trebuie făcut:**
  1. Adăugați în `backend/requirements.txt`:
     ```txt
     google-genai>=1.0.0
     pillow>=10.0.0
     ```
  2. Creați `backend/.env.example` (fără chei secrete reale!) cu variabilele necesare:
     ```env
     GEMINI_API_KEY=your_gemini_api_key_here
     GEMINI_TEXT_MODEL=gemini-2.5-flash
     GEMINI_IMAGE_MODEL=imagen-3.0-generate-002
     ```
     *(Verificați și numele modelelor default din `backend/ai/viral_engine.py` linia 25 și `backend/ai/storyboard.py` linia 26 — asigurați-vă că sunt ID-uri valide și active în Gemini API pentru cheia voastră!)*
  3. Verificați pornirea backend-ului și confirmați în logs / Swagger (`http://localhost:8000/docs`) că apar toate cele 4 rute:
     - `GET /api/health`
     - `GET /api/demos`
     - `POST /api/analyze`
     - `POST /api/generate-concepts`

---

### 2. Pre-calculare Cache „Instant Demo” pentru 3 piese contrastante (Omul 2 + Omul 3)
- **Stare actuală:** în `backend/cache/` există doar `demo-noapte-alba.json`.
- **Ce trebuie făcut:**
  1. Rulați `backend/audio/build_demo_cache.py` (sau `POST /api/analyze`) pe **3 piese reale total diferite** (ex. Trap/Drill agresiv, Baladă Pop/Indie melancolică, Electronic/Dance euforic) astfel încât toate 3 să fie returnate de `GET /api/demos` cu răspuns instant din `backend/cache/`.
  2. Rulați cel puțin o dată `POST /api/generate-concepts` pe top 2 comunități ale fiecărei piese demo, astfel încât imaginile de storyboard să fie deja salvate în `backend/static/storyboards/` (zero risc dacă pică Wi-Fi-ul în sală).
  3. Testați `POST /api/analyze` și pe un fișier `.mp4` real ca să verificați că `ffmpeg` extrage corect `.wav`-ul și că atât `audio_url`, cât și `video_url` răspund cu `200 OK` la `http://localhost:8000/static/uploads/...`.

---

### 3. Actualizare `pitch/PITCH_3MIN.md` ca să se potrivească 100% cu aplicația actuală (Omul 3)
- **Problema:** `pitch/PITCH_3MIN.md` menționează încă **„graf 3D interactiv”** și **„rotim graful 3D”**, dar partea 3D a fost eliminată pentru claritate pe proiector.
- **Ce trebuie actualizat în `pitch/PITCH_3MIN.md`:**
  - Înlocuiți referințele la „graf 3D” cu **Hartă de Rezonanță interactivă (stil Obsidian)** cu inele concentrice (`Hero Match ≥ 85%`, `Strong Fit ≥ 70%`) și **slider de Prag (Threshold)** care filtrează live zgomotul.
  - Evidențiați cele 4 funcționalități noi cu impact maxim la juriu:
    1. **Upload MP3/WAV sau Music Video MP4:** la `.mp4`, aplicația extrage audio-ul, taie automat secvența video de 15s și capturează 3 keyframe-uri reale.
    2. **Hook Editor interactiv:** artistul poate asculta în loop cele 15s (`Space` / `H`) sau poate trage/redimensiona direct pe waveform (`10s / 15s / 30s`).
    3. **Simulator live TikTok / Reels 9:16:** redă direct clipul video real de 15s (sau storyboard-ul) sincronizat cu audio, Hook Overlay animat și CTA.
    4. **„+ Jurat” Live pe scenă:** putem adăuga pe loc un membru real din juriul Hackstage ca nod auriu pe hartă și vedem imediat scorul lui de compatibilitate cu piesa.

---

## Verificare finală înainte de Sync 2 (pe laptopul de prezentare)
```powershell
# Terminal 1 — Backend
cd backend
pip install -r requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8000

# Terminal 2 — Frontend
cd frontend
npm.cmd run dev
```
1. Deschide `http://localhost:3000` și comută header-ul pe **Live Backend** (`API :8000` verde).
2. Testează 1 demo din cache (`GET /api/demos`), 1 upload `.mp3` și 1 upload `.mp4`.
3. Verifică că nu apar erori în consola browser-ului și că **Preview 9:16** + **Stop Hook** merg fluent.
