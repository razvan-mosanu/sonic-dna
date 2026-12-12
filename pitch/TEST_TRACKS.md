# Ghid Piese de Test & Calibrare (Sprint 2)

Pentru a demonstra că **Sonic DNA** mapează corect piese total diferite pe micro-comunități distincte, folosiți 3 piese românești contrastante (MP3 local, ~30-180s):

## 1. Piesa Agresivă / Trap / Drill
- **Profil Sonic DNA așteptat:** `energy > 0.85`, `aggression > 0.75`, `melancholy < 0.25`.
- **Comunități țintă în graf 3D:** `gym-pr` (*Gym / PR Mode*), `gaming-phonk` (*Gaming & Drift Edits*), `underground-rave` (*Underground Rave*).
- **Ce verificăm la demo:** Hook-ul de 15s pică pe drop-ul principal / intrarea de 808; conceptele generate au unghi de energie, PR/sală sau tranziție rapidă pe beat.

## 2. Piesa Melancolică / Baladă Pop / Indie
- **Profil Sonic DNA așteptat:** `melancholy > 0.70`, `nostalgia > 0.70`, `aggression < 0.25`.
- **Comunități țintă în graf 3D:** `late-night` (*Late-Night Drive*), `sad-boy-hours` (*3 AM Overthinking*), `acoustic-campfire` (*Acoustic & Storytelling*).
- **Ce verificăm la demo:** Hook-ul prinde refrenul emotiv sau bridge-ul; conceptele generează scenarii POV nocturne, mașină sau storytelling intim.

## 3. Piesa Euforică / Dance / Electronic / Summer Pop
- **Profil Sonic DNA așteptat:** `euphoria > 0.80`, `energy > 0.75`, `melancholy < 0.30`.
- **Comunități țintă în graf 3D:** `festival-mainstage` (*Festival Mainstage*), `summer-rooftop` (*Golden Hour Rooftop*), `roadtrip-singalong` (*Roadtrip Singalong*).
- **Ce verificăm la demo:** Hook-ul prinde refrenul exploziv; conceptele propun cadre cu prieteni, apus, concert și singalong.

---

## Checklist înainte de urcarea pe scenă
- [ ] Toate cele 3 piese au răspunsurile pre-calculate salvate în `backend/cache/` pentru modul **Instant Demo**.
- [ ] `POST /api/generate-concepts` a fost rulat cel puțin o dată pentru comunitățile principale, astfel încât imaginile din `backend/static/storyboards/` să fie deja pe disc (răspuns instant din cache).
- [ ] `NEXT_PUBLIC_USE_MOCK=false` și backend-ul pornit pe `http://localhost:8000` cu `http://localhost:3000` deschis.
