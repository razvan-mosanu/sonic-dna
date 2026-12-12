import type {
  ConceptsResponse,
  GenerateConceptsRequest,
  ViralConcept,
} from "@/types/sonic";
import { formatSeconds } from "@/lib/utils";

interface NicheBlueprint {
  formatTypes: [string, string, string];
  palettes: [string[], string[], string[]];
  images: [string, string, string];
  buildConcepts: (ctx: {
    track: string;
    genre: string;
    bpm: number;
    start: string;
    end: string;
    reason: string;
    community: string;
  }) => ViralConcept[];
}

const IMG = {
  nightCar: "/storyboards/late-night-car.jpg",
  streetTrap: "/storyboards/street-trap-bass.jpg",
  rave: "/storyboards/festival-rave-drop.jpg",
  rain: "/storyboards/heartbreak-rain.jpg",
  rooftop: "/storyboards/rooftop-sunset.jpg",
  studio: "/storyboards/studio-session.jpg",
};

const NICHE_LIBRARY: Record<string, NicheBlueprint> = {
  "late-night": {
    formatTypes: ["POV Cinematic Drive", "Audio Color-Shift", "02:00 Studio Confessional"],
    palettes: [
      ["#0ea5e9", "#f59e0b", "#0f172a"],
      ["#38bdf8", "#a855f7", "#020617"],
      ["#6366f1", "#22d3ee", "#111827"],
    ],
    images: [IMG.nightCar, IMG.streetTrap, IMG.studio],
    buildConcepts: ({ track, bpm, start, end }) => [
      {
        id: "late-night-1",
        title: "POV: Ultimul drum prin oraș la 02:00 cu geamul întredeschis",
        format_type: "POV Cinematic Drive",
        retention_score: 94,
        difficulty: "Easy (Telefon)",
        color_palette: ["#0ea5e9", "#f59e0b", "#0f172a"],
        audio_cue: `Fade-in ambient 0–2.5s → intrare beat ${start} (${bpm} BPM)`,
        trend_angle: "Anamorphic car-window bokeh + minimal lyric captions",
        hook_overlay: `„${track}” nu e o piesă de zi. Dă-i play la ${start} după miezul nopții.`,
        script: `0–3s: Cadru fix din interiorul mașinii, stâlpii de iluminat trec în bokeh peste geamul cu stropi de ploaie (sunet ușor înfundat). 3–10s: Pe intrarea hook-ului (${start}), audio devine full-stereo și camera pan-ează lent spre oglinda retrovizoare + vers cheie centrat. 10–15s: Cadru larg pe bulevardul gol + titlul „${track}” și CTA Save Sound.`,
        caption: `Cine mai conduce fără destinație pe repeat la 2 dimineața? 🌃🎧`,
        hashtags: ["#latenightdrive", "#bucurestinoaptea", "#sonicdna", "#newmusic", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Handheld Passenger POV · 24fps",
            lighting: "Cyan & Sodium Amber Bokeh",
            description: "Geam lateral cu reflexii neon calde și ploaie fină, atmosferă de pre-drop.",
            image_url: IMG.nightCar,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 10.0s",
            camera_move: "Slow Whip Pan pe Beat Drop",
            lighting: "High-Contrast Headlights",
            description: "Tăietură sincronizată la intrarea basului spre asfaltul umed și luminile roșii din trafic.",
            image_url: IMG.streetTrap,
          },
          {
            frame: 3,
            timestamp_cue: "10.0s – 15.0s",
            camera_move: "Static Wide + Subtle Zoom Out",
            lighting: "Deep Violet Rim Light",
            description: "Artistul în studio/mașină în siluetă cu cardul piesei și CTA Pre-Save.",
            image_url: IMG.studio,
          },
        ],
      },
      {
        id: "late-night-2",
        title: "Realitate vs. Film — cum schimbă secunda 3 tot vibe-ul",
        format_type: "Audio Color-Shift",
        retention_score: 91,
        difficulty: "Medium (Gimbal/Edit)",
        color_palette: ["#38bdf8", "#a855f7", "#020617"],
        audio_cue: `Sunet stradă crud 0–3s → hard cut pe ${start}`,
        trend_angle: "Raw phone footage → Teal & Orange cinematic LUT transition",
        hook_overlay: `Același bulevard. Diferența e secunda ${start} în căști.`,
        script: `0–3s: Filmare crudă, fără filtru, zgomot de trafic real în timp ce mergi pe trotuar. 3–11s: Hard-cut pe beat (${start}–${end}) cu slow-motion 60fps, color-grade cyan/violet și stabilizare lină. 11–15s: Privire scurtă spre cameră + sticker cu numele piesei.`,
        caption: `Salvează sunetul pentru următorul drum singur cu căștile. ✨🌙`,
        hashtags: ["#cinematicedit", "#nightwalk", "#muzicaromaneasca", "#reelsro"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Raw Walking Handheld",
            lighting: "Unfiltered Street Ambient",
            description: "Cadru realist, desaturat, pregătind contrastul de la secunda 3.",
            image_url: IMG.rain,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 11.0s",
            camera_move: "60fps Slow-Mo Gimbal Track",
            lighting: "Teal & Neon Cyan Grade",
            description: "Explozie vizuală sincronizată cu drop-ul, reflexii pe asfalt și bokeh urban.",
            image_url: IMG.nightCar,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Push-In Portrait",
            lighting: "Studio Backlight Glow",
            description: "Cadru final curat cu titlul „${track}” și îndemn la Save Sound.",
            image_url: IMG.studio,
          },
        ],
      },
      {
        id: "late-night-3",
        title: "Behind the 02:00 Mix: cum am scris partea de la " + start,
        format_type: "02:00 Studio Confessional",
        retention_score: 88,
        difficulty: "Easy (Telefon)",
        color_palette: ["#6366f1", "#22d3ee", "#111827"],
        audio_cue: `Loop instrumental curat ${start}–${end}`,
        trend_angle: "Dark studio intimacy + 3-beat text storytelling",
        hook_overlay: `Am scris refrenul de la ${start} într-o singură noapte, fără lumină în studio.`,
        script: `0–4s: Studio întunecat, doar consolă și rim-light violet pe siluetă. 4–11s: Apar pe rând 3 replici scurte sincronizate pe măsură în timp ce se aude hook-ul. 11–15s: Întrebare directă în comentarii: „Cui i-ai trimite piesa asta fără explicații?”`,
        caption: `Tag cuiva cu care ai asculta asta acum. 🎹🌌`,
        hashtags: ["#studiovibes", "#behindthemusic", "#tiktokromania", "#indiepop"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 4.0s",
            camera_move: "Tripod Locked · Shallow DoF",
            lighting: "Purple & Teal Rim Light",
            description: "Siluetă lângă microfonul condenser, atmosferă intimă de studio noaptea.",
            image_url: IMG.studio,
          },
          {
            frame: 2,
            timestamp_cue: "4.0s – 11.0s",
            camera_move: "Slow Dolly Over Console",
            lighting: "Warm Console LEDs",
            description: "Text minimalist centrat pe ritmul piesei peste b-roll atmosferic.",
            image_url: IMG.nightCar,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Gentle Pull Back",
            lighting: "Blue Hour Window Glow",
            description: "Final contemplativ cu link Pre-Save și prompt de comentarii.",
            image_url: IMG.rain,
          },
        ],
      },
    ],
  },

  "street-cypher": {
    formatTypes: ["Low-Angle Car Bass Flex", "Rapid 808 Cut-Edit", "Raw Performance One-Take"],
    palettes: [
      ["#ef4444", "#22d3ee", "#09090b"],
      ["#fb7185", "#facc15", "#09090b"],
      ["#dc2626", "#a855f7", "#09090b"],
    ],
    images: [IMG.streetTrap, IMG.studio, IMG.rave],
    buildConcepts: ({ track, bpm, start }) => [
      {
        id: "street-1",
        title: "Subwoofer Test: când intră 808-ul la " + start,
        format_type: "Low-Angle Car Bass Flex",
        retention_score: 96,
        difficulty: "Medium (Gimbal/Edit)",
        color_palette: ["#ef4444", "#22d3ee", "#09090b"],
        audio_cue: `Pre-drop vocal chop 0–2s → 808 slam la ${start} (${bpm} BPM)`,
        trend_angle: "Wide-angle 0.5x lens + bass-shake camera sync",
        hook_overlay: `Nu testa „${track}” pe boxe mici. Așteaptă secunda ${start}.`,
        script: `0–2.5s: Cadru ultra-wide (0.5x) foarte jos, aproape de asfaltul ud, farurile se aprind în ceață. 2.5–10s: La intrarea 808-ului (${start}), micro-zoom + camera shake subtil pe fiecare kick, tăieturi rapide la 2 măsuri. 10–15s: Freeze-frame cu flash roșu + titlul bold al piesei.`,
        caption: `De la 1 la 10, cât de tare rupe basul la ${start}? 🔥🔊`,
        hashtags: ["#trapromania", "#carbass", "#808", "#streetedit", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 2.5s",
            camera_move: "Ultra-Wide 0.5x Ground Level",
            lighting: "Crimson Taillights + Cyan Fog",
            description: "Cadru jos pe asfalt umed cu faruri aprinse în ceață, tensiune înainte de 808.",
            image_url: IMG.streetTrap,
          },
          {
            frame: 2,
            timestamp_cue: "2.5s – 10.0s",
            camera_move: "Whip-Zoom + Beat Shake",
            lighting: "Strobe Red & Violet Rim",
            description: "Tăieturi rapide sincronizate pe snare și kick cu energie agresivă.",
            image_url: IMG.rave,
          },
          {
            frame: 3,
            timestamp_cue: "10.0s – 15.0s",
            camera_move: "Handheld Close Performance",
            lighting: "High-Contrast Studio Backlight",
            description: "Performance direct la microfon + grafica de release.",
            image_url: IMG.studio,
          },
        ],
      },
      {
        id: "street-2",
        title: "One-Take Performance în parcare subterană",
        format_type: "Raw Performance One-Take",
        retention_score: 92,
        difficulty: "Easy (Telefon)",
        color_palette: ["#fb7185", "#facc15", "#09090b"],
        audio_cue: `Direct din hook ${start} fără intro`,
        trend_angle: "High-energy 0.5x handheld tracking shot",
        hook_overlay: `15 secunde, un singur take, zero edit.`,
        script: `0–3s: Artistul intră direct în cadru mergând spre cameră cu atitudine. 3–12s: Cameramanul merge cu spatele urmărind mișcarea pe beat la ${bpm} BPM. 12–15s: Palmă peste lentilă / blackout cut cu numele piesei.`,
        caption: `Să scoatem piesa asta vineri sau o mai ținem în vault? 🔒🔥`,
        hashtags: ["#newdrop", "#romaniantrap", "#onetake", "#hiphopro"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Backward Tracking 0.5x",
            lighting: "Harsh Urban Neon",
            description: "Intrare agresivă în cadru, contact vizual direct cu camera.",
            image_url: IMG.streetTrap,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 12.0s",
            camera_move: "Dynamic Orbit + Punch-In",
            lighting: "Rim Backlight + Haze",
            description: "Mișcare rapidă de cameră sincronizată cu flow-ul și percuția.",
            image_url: IMG.studio,
          },
          {
            frame: 3,
            timestamp_cue: "12.0s – 15.0s",
            camera_move: "Crash Cut Blackout",
            lighting: "Laser Flash Accent",
            description: "Final brusc cu titlu minimalist și dată de lansare.",
            image_url: IMG.rave,
          },
        ],
      },
      {
        id: "street-3",
        title: "Velocity Beat-Sync pentru Gym & Night Riders",
        format_type: "Rapid 808 Cut-Edit",
        retention_score: 90,
        difficulty: "Medium (Gimbal/Edit)",
        color_palette: ["#dc2626", "#a855f7", "#09090b"],
        audio_cue: `Speed-ramp 200% → 40% pe drop la ${start}`,
        trend_angle: "CapCut velocity template gata de replicat de fani (UGC)",
        hook_overlay: `Template-ul de velocity pentru „${track}” — folosește sunetul.`,
        script: `0–3s: 6 cadre fulger (0.5s fiecare) din antrenament / mașină / stradă. 3–11s: Speed-ramp lin pe drop-ul de la ${start}, sincronizat perfect pe fiecare beat. 11–15s: „Use this sound” CTA pentru UGC.`,
        caption: `Vreau să văd cele mai tari edit-uri ale voastre pe sunetul ăsta. ⚡🚗`,
        hashtags: ["#velocityedit", "#gymmotivation", "#caredits", "#viralsound"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "6-Frame Staccato Flash Cuts",
            lighting: "High Contrast Red/Blue",
            description: "Montaj alert pe build-up pregătind explozia pe drop.",
            image_url: IMG.streetTrap,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 11.0s",
            camera_move: "Speed-Ramp 200% → 40%",
            lighting: "Deep Cyan Strobe",
            description: "Peak de energie sincronizat la milisecundă cu basul.",
            image_url: IMG.nightCar,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Punch-Out + Template CTA",
            lighting: "Neon Crowd Energy",
            description: "Card final de UGC care invită fanii să refolosească sunetul.",
            image_url: IMG.rave,
          },
        ],
      },
    ],
  },

  "festival-euphoria": {
    formatTypes: ["Crowd Drop POV", "DJ Booth Laser Build-Up", "Friends Hands-Up Loop"],
    palettes: [
      ["#c084fc", "#22d3ee", "#09061a"],
      ["#facc15", "#f43f5e", "#09061a"],
      ["#38bdf8", "#e879f9", "#09061a"],
    ],
    images: [IMG.rave, IMG.rooftop, IMG.studio],
    buildConcepts: ({ track, bpm, start }) => [
      {
        id: "fest-1",
        title: "POV: 10.000 de oameni așteaptă drop-ul de la " + start,
        format_type: "Crowd Drop POV",
        retention_score: 97,
        difficulty: "Easy (Telefon)",
        color_palette: ["#c084fc", "#22d3ee", "#09061a"],
        audio_cue: `Build-up cu tensiune 0–4s → mainstage drop la ${start} (${bpm} BPM)`,
        trend_angle: "Over-the-crowd phone POV + laser reveal on drop",
        hook_overlay: `Imaginează-ți drop-ul ăsta la 02:00 pe mainstage. 🔥`,
        script: `0–4s: Cameră ridicată deasupra mulțimii în penumbră, luminile pulsează din ce în ce mai rapid pe build-up. 4–12s: Explozie totală de lasere turcoaz și violet exact pe ${start}, camera prinde mâinile în aer și energia mulțimii. 12–15s: Text curat: „${track} — out now”.`,
        caption: `La ce festival din România ar trebui să bubuie piesa asta vara asta? 🎪⚡`,
        hashtags: ["#festivalvibes", "#untold", "#neversea", "#rave", "#drop"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 4.0s",
            camera_move: "Elevated Crowd POV",
            lighting: "Pre-Drop Atmospheric Haze",
            description: "Tensiune maximă în mulțime înainte de drop, siluete și fum de scenă.",
            image_url: IMG.studio,
          },
          {
            frame: 2,
            timestamp_cue: "4.0s – 12.0s",
            camera_move: "Wide Handheld + Laser Sweep",
            lighting: "Violet & Electric Turquoise Lasers",
            description: "Momentul de euforie maximă cu laserele tăind fumul deasupra publicului.",
            image_url: IMG.rave,
          },
          {
            frame: 3,
            timestamp_cue: "12.0s – 15.0s",
            camera_move: "Slow-Mo Afterglow Pan",
            lighting: "Golden Sunset / Stage Wash",
            description: "Cadru de comunitate/prieteni cu titlul piesei și link Spotify/TikTok.",
            image_url: IMG.rooftop,
          },
        ],
      },
      {
        id: "fest-2",
        title: "De la studio la club în 3 secunde (Transition)",
        format_type: "DJ Booth Laser Build-Up",
        retention_score: 93,
        difficulty: "Medium (Gimbal/Edit)",
        color_palette: ["#facc15", "#f43f5e", "#09061a"],
        audio_cue: `EQ filter sweep 0–3s → full club bass ${start}`,
        trend_angle: "Match-cut hand on mixer → live crowd explosion",
        hook_overlay: `Cum sună în studio vs. cum rupe live la 03:00.`,
        script: `0–3s: Close-up pe mâna artistului care rotește filtrul pe sintetizator în studio. 3–11s: Match-cut direct într-un club plin cu lasere și bass plin pe ${start}. 11–15s: Reacție live + CTA Save.`,
        caption: `Cine e team 03:00 în față la boxe? 🔊💜`,
        hashtags: ["#melodictechno", "#clubbing", "#producerlife", "#djset"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Macro Push on Synth Knob",
            lighting: "Dark Purple Studio Rim",
            description: "Artistul ridică filtrul pe build-up, sunetul crește progresiv.",
            image_url: IMG.studio,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 11.0s",
            camera_move: "Match-Cut to Wide Stage Drop",
            lighting: "Laser Strobe Explosion",
            description: "Tranziție instantanee în explozia de club cu mulțimea în extaz.",
            image_url: IMG.rave,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Crowd Reaction Pan",
            lighting: "Cyan & Magenta Wash",
            description: "Final plin de adrenalină cu call-to-action pentru playlist.",
            image_url: IMG.nightCar,
          },
        ],
      },
      {
        id: "fest-3",
        title: "Summer Recap cu gașca pe refren",
        format_type: "Friends Hands-Up Loop",
        retention_score: 89,
        difficulty: "Easy (Telefon)",
        color_palette: ["#38bdf8", "#e879f9", "#09061a"],
        audio_cue: `Cut la fiecare 1.5s pe tempo de ${bpm} BPM`,
        trend_angle: "Fast nostalgic montage pentru UGC de grup",
        hook_overlay: `Trimite asta grupului vostru cu care nu mai dormiți vara asta.`,
        script: `0–3s: Cadru cald de apus pe rooftop cu prietenii. 3–12s: Montaj ritmic de 6 clipuri scurte sincronizate pe ${bpm} BPM trecând de la apus la noapte și festival. 12–15s: Titlul piesei + „Save for summer”.`,
        caption: `Tag celor 3 prieteni din primul rând! 🌅🎉`,
        hashtags: ["#summervibes", "#festivalcrew", "#rooftop", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Golden Hour Backlit Pan",
            lighting: "Warm Amber & Magenta Sunset",
            description: "Prieteni pe rooftop la apus înainte de plecarea spre festival.",
            image_url: IMG.rooftop,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 12.0s",
            camera_move: "Beat-Synced Montage Cuts",
            lighting: "Neon Laser Night",
            description: "Trecere energică direct în mulțimea luminată de lasere.",
            image_url: IMG.rave,
          },
          {
            frame: 3,
            timestamp_cue: "12.0s – 15.0s",
            camera_move: "Car Window After-Party",
            lighting: "City Lights Bokeh",
            description: "Drumul spre casă la răsărit cu hook-ul în fundal.",
            image_url: IMG.nightCar,
          },
        ],
      },
    ],
  },

  "heartbreak-pov": {
    formatTypes: ["Rainy Window Lyric POV", "35mm Memory Photo Dump", "Unsent Message Story"],
    palettes: [
      ["#60a5fa", "#f59e0b", "#0f172a"],
      ["#94a3b8", "#c084fc", "#0b1120"],
      ["#38bdf8", "#fb7185", "#090d16"],
    ],
    images: [IMG.rain, IMG.studio, IMG.rooftop],
    buildConcepts: ({ track, start }) => [
      {
        id: "hb-1",
        title: "POV: Mesajul pe care l-ai scris de 4 ori și nu l-ai trimis",
        format_type: "Rainy Window Lyric POV",
        retention_score: 95,
        difficulty: "Easy (Telefon)",
        color_palette: ["#60a5fa", "#f59e0b", "#0f172a"],
        audio_cue: `Intrare direct pe vocal break-ul intim de la ${start}`,
        trend_angle: "Static cinematic rain frame + slow typewriter lyrics",
        hook_overlay: `Unele piese nu le asculți. Doar le simți la ${start}.`,
        script: `0–4s: Cadru static, hipnotic, pe picăturile de ploaie de pe geam la ora albastră, lumină caldă reflectată din cameră. 4–11s: Versul cel mai vulnerabil apare cuvânt cu cuvânt cu font serif curat, lăsând muzica să respire. 11–15s: Fade discret spre titlul „${track}”.`,
        caption: `La cine te-ai gândit în primele 3 secunde? 🌧️💔`,
        hashtags: ["#heartbreakpov", "#sadromanianmusic", "#indiepop", "#35mm", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 4.0s",
            camera_move: "Locked Macro Tripod · Shallow DoF",
            lighting: "Blue Hour + Warm Lamp Reflection",
            description: "Focus pe picăturile de ploaie de pe geam, luminile orașului în bokeh moale.",
            image_url: IMG.rain,
          },
          {
            frame: 2,
            timestamp_cue: "4.0s – 11.0s",
            camera_move: "Subtle 2% Slow Push-In",
            lighting: "Soft Studio Silhouette",
            description: "Versul central sincronizat cu vocea + textură de film 35mm.",
            image_url: IMG.studio,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Gentle Crossfade",
            lighting: "Muted Dusk Glow",
            description: "Amintire de apus desaturată cu titlul piesei în josul ecranului.",
            image_url: IMG.rooftop,
          },
        ],
      },
      {
        id: "hb-2",
        title: "35mm Photo Dump: 5 poze care au rămas în galerie",
        format_type: "35mm Memory Photo Dump",
        retention_score: 91,
        difficulty: "Easy (Telefon)",
        color_palette: ["#94a3b8", "#c084fc", "#0b1120"],
        audio_cue: `Schimbare de fotografie la fiecare 2.5s din ${start}`,
        trend_angle: "TikTok Carousel / Photo Mode cu retenție mare pe swipe",
        hook_overlay: `5 cadre pe care încă nu le-am șters din telefon.`,
        script: `0–3s: Slide 1 (geam cu ploaie + titlu poetic). 3–12s: 4 fotografii cu granulație 35mm care construiesc o micro-poveste emoțională pe acordurile de la ${start}. 12–15s: Ultimul slide cu „Ascultă ${track} integral”.`,
        caption: `Carousel-urile pe piesa asta lovesc diferit. 🎞️🖤`,
        hashtags: ["#photodump", "#35mmfilm", "#nostalgie", "#aesthetic"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "Slide 1–2",
            camera_move: "Static 35mm Still",
            lighting: "Natural Blue Hour",
            description: "Deschidere melancolică cu granulație de film și spațiu negativ pentru text.",
            image_url: IMG.rain,
          },
          {
            frame: 2,
            timestamp_cue: "Slide 3–4",
            camera_move: "Ken Burns Slow Drift",
            lighting: "Golden Hour Nostalgia",
            description: "Contrast cald de amintire de vară care amplifică nostalgia versului.",
            image_url: IMG.rooftop,
          },
          {
            frame: 3,
            timestamp_cue: "Slide 5 (Outro)",
            camera_move: "Slow Fade to Track Card",
            lighting: "Night Car Bokeh",
            description: "Cadru final nocturn + îndemn subtil la Save Sound.",
            image_url: IMG.nightCar,
          },
        ],
      },
      {
        id: "hb-3",
        title: "Acoustic Live Mic — doar vocea și camera",
        format_type: "Unsent Message Story",
        retention_score: 89,
        difficulty: "Easy (Telefon)",
        color_palette: ["#38bdf8", "#fb7185", "#090d16"],
        audio_cue: `Stripped vocal feel pe fragmentul ${start}`,
        trend_angle: "Raw intimate vocal performance fără artificii",
        hook_overlay: `Partea din „${track}” pe care nu pot să o cânt fără să închid ochii.`,
        script: `0–4s: Close-up intim în studio semideschis, lumină caldă laterală. 4–12s: Artistul interpretează exact cele 15s cu subtitrare curată. 12–15s: Tăcere de 0.5s la final pentru impact emoțional.`,
        caption: `Vreți și varianta acoustic full? Scrieți în comentarii. 🎙️🌧️`,
        hashtags: ["#acoustic", "#singer", "#newmusic", "#emotional"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 4.0s",
            camera_move: "Intimate Close-Up",
            lighting: "Soft Purple & Warm Key",
            description: "Artistul aproape de microfon, expresie autentică.",
            image_url: IMG.studio,
          },
          {
            frame: 2,
            timestamp_cue: "4.0s – 12.0s",
            camera_move: "Subtle Handheld Breath",
            lighting: "Window Twilight Contrast",
            description: "Subtitrare curată în treimea inferioară, focus 100% pe emoție.",
            image_url: IMG.rain,
          },
          {
            frame: 3,
            timestamp_cue: "12.0s – 15.0s",
            camera_move: "Hold Frame on Silence",
            lighting: "Fade to Deep Navy",
            description: "Final curat cu link spre piesă.",
            image_url: IMG.nightCar,
          },
        ],
      },
    ],
  },

  "sunset-rooftop": {
    formatTypes: ["Golden Hour Lifestyle", "Rooftop Walk-Up", "Weekend City Vlog"],
    palettes: [
      ["#fb923c", "#e879f9", "#1e1b4b"],
      ["#facc15", "#38bdf8", "#0f172a"],
      ["#f472b6", "#fb923c", "#18181b"],
    ],
    images: [IMG.rooftop, IMG.nightCar, IMG.rave],
    buildConcepts: ({ track, bpm, start }) => [
      {
        id: "roof-1",
        title: "Golden Hour la 20:15 — soundtrack-ul oficial de weekend",
        format_type: "Golden Hour Lifestyle",
        retention_score: 93,
        difficulty: "Easy (Telefon)",
        color_palette: ["#fb923c", "#e879f9", "#1e1b4b"],
        audio_cue: `Groove cald de la ${start} (${bpm} BPM)`,
        trend_angle: "Backlit sunset silhouette + effortless summer aesthetic",
        hook_overlay: `Dacă apusul ar avea un sunet, ar fi secunda ${start} din „${track}”.`,
        script: `0–3s: Cadru larg spre orizontul portocaliu-magenta de pe terasă, siluete luminate din spate. 3–10s: Trecere lină spre prieteni care ciocnesc pahare în slow-motion pe groove-ul de la ${start}. 10–15s: Lens flare cald + titlul piesei.`,
        caption: `Salvează sunetul pentru următorul apus cu gașca. 🌇🥂`,
        hashtags: ["#goldenhour", "#rooftopvibes", "#sunset", "#weekendmood", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Slow Lateral Dolly",
            lighting: "Warm Backlit Sunset Flare",
            description: "Siluete pe terasa de deasupra orașului, cer portocaliu-magenta.",
            image_url: IMG.rooftop,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 10.0s",
            camera_move: "Dreamy 60fps Handheld",
            lighting: "String Lights + Dusk Glow",
            description: "Energie pozitivă, zâmbete și cadre fluide sincronizate cu groove-ul.",
            image_url: IMG.rave,
          },
          {
            frame: 3,
            timestamp_cue: "10.0s – 15.0s",
            camera_move: "Blue-Hour Transition",
            lighting: "City Lights Reflection",
            description: "Trecere din apus spre noapte cu titlul „${track}” și Pre-Save.",
            image_url: IMG.nightCar,
          },
        ],
      },
      {
        id: "roof-2",
        title: "Outfit Check & Main Character Walk pe terasă",
        format_type: "Rooftop Walk-Up",
        retention_score: 90,
        difficulty: "Easy (Telefon)",
        color_palette: ["#facc15", "#38bdf8", "#0f172a"],
        audio_cue: `Beat drop walk-in la secunda 3 (${start})`,
        trend_angle: "GRWM + confidence transition pe refren",
        hook_overlay: `Energia cu care intrăm în weekend.`,
        script: `0–3s: Pregătire rapidă în oglindă / lift. 3–11s: Deschiderea ușii spre terasă direct în lumina de apus pe beat drop-ul de la ${start}. 11–15s: Întoarcere spre cameră cu zâmbet.`,
        caption: `Care e piesa voastră #1 de pregătit pentru ieșit în oraș? ✨`,
        hashtags: ["#grwm", "#maincharacter", "#outfitcheck", "#reelsro"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 3.0s",
            camera_move: "Quick Cut Indoor Setup",
            lighting: "Cool Indoor Ambient",
            description: "Momentul de pregătire chiar înainte de tranziția spre apus.",
            image_url: IMG.studio,
          },
          {
            frame: 2,
            timestamp_cue: "3.0s – 11.0s",
            camera_move: "Smooth Reveal Tracking",
            lighting: "Golden Hour Backlight",
            description: "Reveal spectaculos pe terasă în lumină caldă sincronizat cu refrenul.",
            image_url: IMG.rooftop,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Slow-Mo Hero Turn",
            lighting: "Magenta Horizon Glow",
            description: "Cadru final cu titlul piesei și CTA.",
            image_url: IMG.nightCar,
          },
        ],
      },
      {
        id: "roof-3",
        title: "Mini-Vlog: 6 ore din București în 15 secunde",
        format_type: "Weekend City Vlog",
        retention_score: 88,
        difficulty: "Easy (Telefon)",
        color_palette: ["#f472b6", "#fb923c", "#18181b"],
        audio_cue: `Montaj de 5 clipuri a câte 3s pe ${start}`,
        trend_angle: "Hyper-local city diary care declanșează comentarii",
        hook_overlay: `Bucureștiul la 20:00 când pornește „${track}”.`,
        script: `0–12s: 4 clipuri scurte din oraș (cafea, bulevard, rooftop, lumini de seară) montate curat pe ritm. 12–15s: Întrebare locală: „În ce oraș sună cel mai bine piesa asta?”`,
        caption: `Lasă orașul tău în comentarii 👇🌇`,
        hashtags: ["#bucuresti", "#cityvlog", "#muzicanoua", "#summer"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: "0.0s – 5.0s",
            camera_move: "Handheld City Clips",
            lighting: "Warm Afternoon Sun",
            description: "Cadre autentice de oraș în lumină caldă.",
            image_url: IMG.rooftop,
          },
          {
            frame: 2,
            timestamp_cue: "5.0s – 11.0s",
            camera_move: "Match-Cut Night Lights",
            lighting: "Neon Evening Reflections",
            description: "Trecere lină spre seară, trafic și lumini urbane.",
            image_url: IMG.nightCar,
          },
          {
            frame: 3,
            timestamp_cue: "11.0s – 15.0s",
            camera_move: "Wide Party Finale",
            lighting: "Stage Violet Glow",
            description: "Final de seară cu energie ridicată și CTA comentarii.",
            image_url: IMG.rave,
          },
        ],
      },
    ],
  },
};

function resolveBlueprintKey(communityId: string, genre: string): string {
  if (NICHE_LIBRARY[communityId]) return communityId;
  if (["gym-adrenaline", "gaming-montage", "street-cypher"].includes(communityId)) {
    return "street-cypher";
  }
  if (["underground-club", "festival-euphoria", "jury-3"].includes(communityId)) {
    return "festival-euphoria";
  }
  if (["heartbreak-pov", "indie-art-house", "couple-edits", "nostalgic-2000s"].includes(communityId)) {
    return "heartbreak-pov";
  }
  if (["sunset-rooftop", "roadtrip-crew", "coffee-focus", "main-character", "jury-1"].includes(communityId)) {
    return "sunset-rooftop";
  }
  if (genre.toLowerCase().includes("trap") || genre.toLowerCase().includes("hip-hop")) {
    return "street-cypher";
  }
  if (genre.toLowerCase().includes("techno") || genre.toLowerCase().includes("edm")) {
    return "festival-euphoria";
  }
  if (genre.toLowerCase().includes("ballad") || genre.toLowerCase().includes("indie")) {
    return "heartbreak-pov";
  }
  return "late-night";
}

export function generateRichLocalConcepts(
  req: GenerateConceptsRequest,
  videoKeyframes?: string[]
): ConceptsResponse {
  const genre = req.track_genre || "Pop / Electronic";
  const bpm = req.track_bpm || 124;
  const start = formatSeconds(req.hook.start_sec);
  const end = formatSeconds(req.hook.end_sec);
  const dur = Math.max(4, req.hook.end_sec - req.hook.start_sec);

  // VIDEO REPURPOSE MODE: When the user uploaded an existing MP4/WebM video,
  // build practical short-form packaging & cut concepts around THAT real clip
  // using real extracted keyframes (never hallucinating unrelated scenes!).
  if (req.is_video) {
    const mood = req.visual_mood || "Vizual Dinamic";
    const f1 = videoKeyframes?.[0] || IMG.rooftop;
    const f2 = videoKeyframes?.[1] || f1;
    const f3 = videoKeyframes?.[2] || f1;
    const tagSlug = `#${req.community_id.replace(/[^a-z0-9]/gi, "").toLowerCase()}`;

    const videoConcepts: ViralConcept[] = [
      {
        id: `${req.community_id}-vid-1`,
        title: `Cut 9:16 Direct (${start}–${end}) + Hook Overlay pentru ${req.community_label}`,
        format_type: "9:16 Video Cut · Auto-Reframe",
        retention_score: 94,
        difficulty: "Easy (Telefon)",
        color_palette: ["#38bdf8", "#a855f7", "#0f172a"],
        audio_cue: `Secvență originală ${start}–${end} (${dur}s · ${mood})`,
        trend_angle: `${req.community_label} · Repurpose clip existent cu hook în primele 3s`,
        hook_overlay: `Urmărește momentul de la ${start} — vibe pur de ${req.community_label}.`,
        script: `0–3s (Deschidere din clipul tău): Pornește direct pe frame-ul de la ${start} cu crop vertical 9:16 centrat pe subiect + Hook Overlay mare în treimea de sus. 3–${Math.max(6, dur - 3)}s (Nucleul secvenței): Lasă clipul real să curgă curat, fără texte aglomerate, cu micro-zoom 105% pe accentul audio. ${Math.max(6, dur - 3)}–${dur}s (Final): Badge cu „${req.track_title}” + CTA „Save Sound”.`,
        caption: `Cum vi se pare secvența asta (${start}–${end}) din „${req.track_title}”? 🎬✨`,
        hashtags: [tagSlug, "#reels", "#tiktokedit", "#clipcut", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: `Keyframe · ${start}`,
            camera_move: "9:16 Center Crop · +Hook Text",
            lighting: mood,
            description: `Cadru real extras la ${start} — ideal ca thumbnail & primele 3 secunde de retenție.`,
            image_url: f1,
          },
          {
            frame: 2,
            timestamp_cue: `Keyframe · ${formatSeconds(req.hook.start_sec + Math.round(dur * 0.48))}`,
            camera_move: "105% Smooth Push-In pe ritm",
            lighting: mood,
            description: `Mijlocul secvenței tale (${req.hook.reason}) — lăsat curat pentru impact vizual maxim.`,
            image_url: f2,
          },
          {
            frame: 3,
            timestamp_cue: `Keyframe · ${end}`,
            camera_move: "Outro Card + Save Sound CTA",
            lighting: mood,
            description: `Cadru final la ${end} cu titlul „${req.track_title}” și invitație la comentarii.`,
            image_url: f3,
          },
        ],
      },
      {
        id: `${req.community_id}-vid-2`,
        title: `Format „Așteaptă secunda 4” (Retention Loop pe clipul tău)`,
        format_type: "Retention Loop · Comment Trigger",
        retention_score: 91,
        difficulty: "Easy (Telefon)",
        color_palette: ["#22d3ee", "#fbbf24", "#090d14"],
        audio_cue: `Loop fără tăietură pe ${start}–${end} (${bpm} BPM)`,
        trend_angle: `${req.community_label} · Curiozitate în primele 2.5s`,
        hook_overlay: `90% dau scroll înainte de partea cea mai bună din clipul ăsta 👀`,
        script: `0–3s: Păstrează secvența originală de la ${start}, dar pune un text scurt de curiozitate sus ca să oprești scroll-ul. 3–${Math.max(6, dur - 2)}s: Sincronizează o tranziție de contrast sau flash discret exact pe peak-ul audio din clip. Ultimele 2s: Întrebare polarizantă în comentarii pentru watch-time + loop.`,
        caption: `Tu ai rămas până la final? Scrie minutul tău preferat din „${req.track_title}” 👇`,
        hashtags: [tagSlug, "#watchtilltheend", "#viralsound", "#fyp"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: `Start · ${start}`,
            camera_move: "Curiosity Hook Banner",
            lighting: mood,
            description: `Intrare rapidă din clipul încărcat, oprind scroll-ul cu un hook de curiozitate.`,
            image_url: f1,
          },
          {
            frame: 2,
            timestamp_cue: `Mid · ${formatSeconds(req.hook.start_sec + Math.round(dur * 0.5))}`,
            camera_move: "Subtle Beat Flash / Cut",
            lighting: mood,
            description: `Punctul central din videoclip sincronizat cu dinamica sunetului.`,
            image_url: f2,
          },
          {
            frame: 3,
            timestamp_cue: `Loop · ${end}`,
            camera_move: "Seamless Loop Outro",
            lighting: mood,
            description: `Trecere lină înapoi spre ${start} pentru a crește rata de replay.`,
            image_url: f3,
          },
        ],
      },
      {
        id: `${req.community_id}-vid-3`,
        title: `Teaser Dinamic cu Subtitrări + Kinetic Captions (${dur}s)`,
        format_type: "Captioned Teaser · Shareable",
        retention_score: 89,
        difficulty: "Medium (Gimbal/Edit)",
        color_palette: ["#c084fc", "#34d399", "#0f172a"],
        audio_cue: `Audio original din clip (${start}–${end}) + subtitrări ritmice`,
        trend_angle: `${req.community_label} · Optimizat și pentru vizionare fără sunet`,
        hook_overlay: `POV: Vibe-ul exact de ${req.community_label} în ${dur} secunde.`,
        script: `Folosește exact fereastra ${start}–${end} din videoclipul tău. Adaugă subtitrări mari, centrate, câte 2–3 cuvinte pe ecran (funcționează excelent și pentru cei care dau scroll pe mute). Închide cu un îndemn direct de share către un prieten.`,
        caption: `Trimite asta cuiva care are nevoie de vibe-ul ăsta azi. 🚀🎵`,
        hashtags: [tagSlug, "#shortform", "#videocut", "#trending"],
        storyboard_frames: [
          {
            frame: 1,
            timestamp_cue: `Frame 1 · ${start}`,
            camera_move: "Bold Kinetic Title",
            lighting: mood,
            description: `Cadru real din clip cu titlu clar pentru primele 3 secunde (chiar și pe mute).`,
            image_url: f1,
          },
          {
            frame: 2,
            timestamp_cue: `Frame 2 · ${formatSeconds(req.hook.start_sec + Math.round(dur * 0.48))}`,
            camera_move: "Word-by-Word Captions",
            lighting: mood,
            description: `Secvența principală din clipul tău, susținută de subtitrări dinamice.`,
            image_url: f2,
          },
          {
            frame: 3,
            timestamp_cue: `Frame 3 · ${end}`,
            camera_move: "Share & Save Prompt",
            lighting: mood,
            description: `Final din clip cu call-to-action de share pentru comunitatea ${req.community_label}.`,
            image_url: f3,
          },
        ],
      },
    ];

    return {
      community_id: req.community_id,
      concepts: videoConcepts,
    };
  }

  const key = resolveBlueprintKey(req.community_id, genre);
  const blueprint = NICHE_LIBRARY[key];
  const baseConcepts = blueprint.buildConcepts({
    track: req.track_title,
    genre,
    bpm,
    start,
    end,
    reason: req.hook.reason,
    community: req.community_label,
  });

  // Personalize titles/tags cleanly when mapped from a sibling niche
  const tailored = baseConcepts.map((c, idx) => ({
    ...c,
    id: `${req.community_id}-c${idx + 1}`,
    trend_angle: `${req.community_label} · ${c.trend_angle}`,
    hashtags: Array.from(
      new Set([
        `#${req.community_id.replace(/[^a-z0-9]/gi, "").toLowerCase()}`,
        ...c.hashtags,
      ])
    ).slice(0, 5),
  }));

  return {
    community_id: req.community_id,
    concepts: tailored,
  };
}
