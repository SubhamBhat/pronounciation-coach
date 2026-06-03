<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-0.100+-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" />
  <img src="https://img.shields.io/badge/librosa-0.11-FF6F00?style=for-the-badge" />
</p>

<h1 align="center">🎯 Pronunciation Coach</h1>

<p align="center">
  <strong>AI-powered pronunciation analysis tool</strong> that records your speech, compares it against a native reference using advanced signal processing, and provides instant visual feedback on <em>accuracy</em>, <em>rhythm</em>, and <em>melody</em>.
</p>

<p align="center">
  <a href="#-features">Features</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-tech-stack">Tech Stack</a> •
  <a href="#-getting-started">Getting Started</a> •
  <a href="#-api-reference">API Reference</a> •
  <a href="#-how-it-works">How It Works</a>
</p>

---

## ✨ Features

### 🧠 DTW-Based Pronunciation Scoring
Extracts **MFCC features** (Mel-Frequency Cepstral Coefficients) from both the user's recording and a native reference, then uses **Dynamic Time Warping (FastDTW)** to compute an optimal alignment path. An exponential scoring function produces a **0–100 match score** with grade labels (Excellent / Great / Good / Fair / Needs Work).

### 🔴🟢 Time-Aligned Error Highlighting
The DTW alignment path reveals **exactly which segments** of your recording deviate from the reference. The waveform lights up:
- **Green zones** → Good pronunciation match
- **Red zones** → Segments needing improvement (intensity scales with severity)

Uses the **WaveSurfer.js Regions plugin** to overlay color-coded zones directly on your audio waveform.

### ⏱️ Rhythm & Pacing Analysis
Pronunciation isn't just sounds — it's also **flow, rhythm, and pauses**. The app uses `librosa.effects.split()` to detect speech vs. silence intervals and compares:
- **Speaking duration** (you vs. reference)
- **Pause ratio** (silence-to-total ratio)
- **Pace difference** (percentage faster/slower)
- Actionable **pacing tips** based on the comparison

### 🎵 Pitch Contour Matching (Melody)
Every language has a specific **intonation melody** (prosody). The app extracts the fundamental frequency (F0) using the **YIN algorithm** (`librosa.yin()`) and displays both pitch contours as overlapping line charts — so you can visually see where your voice went "down" when the native speaker went "up."

The pitch arrays are **time-aligned using the DTW path**, ensuring the comparison is frame-accurate even when recordings differ in length.

### 🎯 Reference Audio Playback
Listen to the native reference pronunciation **before** recording so you know exactly what to mimic. Served directly from the backend via the `/api/reference` endpoint.

### 🎨 Premium Dark UI
Glassmorphism design with animated gradient backgrounds, SVG score rings, micro-animations, and full mobile responsiveness.

---

## 🏗 Architecture

```
pronounciation-coach/
├── pronunciation-coach/
│   └── backend/                    # FastAPI Backend
│       ├── main.py                 # App entry point + CORS config
│       ├── app/
│       │   ├── api/
│       │   │   └── routes.py       # API endpoints (/health, /reference, /analyze)
│       │   ├── schemas/
│       │   │   └── payload.py      # Pydantic response models
│       │   └── services/
│       │       ├── alignment/
│       │       │   ├── base.py     # Abstract AlignmentStrategy
│       │       │   └── mfcc.py     # MFCC + FastDTW + error region detection
│       │       └── dsp/
│       │           ├── standardizer.py  # Audio normalization (16kHz, mono, peak norm)
│       │           ├── pacing.py        # Rhythm & pacing analysis
│       │           ├── pitch.py         # YIN pitch extraction + DTW alignment
│       │           └── annotator.py     # TextGrid phoneme parsing (future)
│       ├── data/
│       │   ├── raw/                # Temporary uploaded files
│       │   └── processed/          # Reference audio (clean_audio.wav)
│       └── venv/                   # Python virtual environment
│
├── frontend/                       # React + Vite Frontend
│   ├── index.html                  # Entry HTML (Google Fonts, SEO meta)
│   ├── src/
│   │   ├── main.jsx                # React root
│   │   ├── App.jsx                 # Main app (recording, analysis, charts)
│   │   ├── App.css                 # Glassmorphism styles + animations
│   │   └── index.css               # Design system (CSS variables, resets)
│   ├── package.json
│   └── vite.config.js
│
├── .gitignore
└── README.md
```

---

## 🔧 Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Backend** | [FastAPI](https://fastapi.tiangolo.com/) | Async REST API with automatic OpenAPI docs |
| **Audio DSP** | [librosa](https://librosa.org/) 0.11 | MFCC extraction, YIN pitch, silence detection |
| **Alignment** | [FastDTW](https://github.com/slaypni/fastdtw) | Dynamic Time Warping with linear complexity |
| **Normalization** | [SoundFile](https://pysoundfile.readthedocs.io/) | WAV reading/writing |
| **Frontend** | [React](https://react.dev/) 19 + [Vite](https://vite.dev/) 8 | Component-based SPA with HMR |
| **Waveform** | [WaveSurfer.js](https://wavesurfer.xyz/) 7 | Audio waveform visualization + Regions plugin |
| **Charts** | [Recharts](https://recharts.org/) | Pitch contour line charts |
| **HTTP** | [Axios](https://axios-http.com/) | Frontend-to-backend requests |

---

## 🚀 Getting Started

### Prerequisites

- **Python 3.10+** with `pip`
- **Node.js 18+** with `npm`
- **FFmpeg** (recommended for broader audio format support)

### 1. Clone the Repository

```bash
git clone https://github.com/SubhamBhat/pronounciation-coach.git
cd pronounciation-coach
```

### 2. Backend Setup

```bash
cd pronunciation-coach/backend

# Create and activate virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install fastapi uvicorn librosa soundfile numpy scipy fastdtw pydantic

# Start the server (with hot-reload)
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

The API will be available at `http://localhost:8000`. Docs at `http://localhost:8000/docs`.

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`.

### 4. Usage

1. **Listen** — Click the play button on the "Reference Audio" card to hear the target pronunciation
2. **Record** — Click "Record" and speak the phrase into your microphone
3. **Stop** — Click "Stop" when finished
4. **Analyze** — Click "Analyze" to run the full pronunciation analysis
5. **Review** — Examine your score, waveform error zones, pacing bars, and pitch contour

---

## 📡 API Reference

### `GET /api/health`
Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "reference_audio_loaded": true,
  "reference_path": "/path/to/clean_audio.wav"
}
```

### `GET /api/reference`
Returns the reference WAV audio file for playback.

**Response:** `audio/wav` binary file

### `POST /api/analyze`
Full pronunciation analysis. Accepts audio via multipart form upload.

**Request:** `multipart/form-data` with field `file` (`.wav`, `.webm`, `.ogg`, `.mp4`, `.mp3`)

**Response:**
```json
{
  "distance": 4521.37,
  "score": 72.45,
  "path_length": 612,
  "user_frames": 589,
  "ref_frames": 595,
  "message": "Great job! Very close to native pronunciation. 💪",
  "pacing": {
    "user_speech_duration": 3.21,
    "ref_speech_duration": 3.68,
    "user_pause_ratio": 0.085,
    "ref_pause_ratio": 0.072,
    "pace_diff_percent": -12.8,
    "tip": "You're about 13% slower — close! Pick up the tempo just slightly."
  },
  "error_regions": [
    { "start_time": 0.42, "end_time": 0.78, "severity": 0.65 },
    { "start_time": 2.10, "end_time": 2.35, "severity": 0.43 }
  ],
  "user_pitch": [142.3, 145.1, null, 138.7, "..."],
  "ref_pitch":  [148.5, 150.2, 147.8, 144.1, "..."],
  "pitch_times": [0.0, 0.01, 0.02, 0.03, "..."]
}
```

---

## 🔬 How It Works

### Audio Pipeline

```
Raw Audio (.webm) ──► Browser WAV Conversion ──► FastAPI Upload
                                                      │
                                          ┌───────────┴───────────┐
                                          ▼                       ▼
                                   User Audio              Reference Audio
                                          │                       │
                                    ┌─────┴─────┐          ┌─────┴─────┐
                                    │Standardize│          │Standardize│
                                    │16kHz Mono │          │16kHz Mono │
                                    │Peak Norm  │          │Peak Norm  │
                                    └─────┬─────┘          └─────┬─────┘
                                          │                       │
                          ┌───────────────┼───────────────────────┤
                          ▼               ▼                       ▼
                    ┌──────────┐   ┌────────────┐          ┌──────────┐
                    │  Pacing  │   │ MFCC + DTW │          │ YIN F0   │
                    │ Analysis │   │ Alignment  │          │ Pitch    │
                    └────┬─────┘   └─────┬──────┘          └────┬─────┘
                         │               │                      │
                         │         ┌─────┴──────┐              │
                         │         ▼             ▼              │
                         │    Score +       Error            Aligned
                         │    Distance     Regions       Pitch Contours
                         │                                (via DTW path)
                         ▼                   ▼                  ▼
                    ┌─────────────────────────────────────────────┐
                    │           JSON Response to Frontend         │
                    └─────────────────────────────────────────────┘
```

### Key Algorithms

| Algorithm | Library Call | Purpose |
|-----------|-------------|---------|
| **MFCC** | `librosa.feature.mfcc(n_mfcc=13)` | Convert audio to 13-dim acoustic feature vectors (drop c0, apply CMS) |
| **FastDTW** | `fastdtw(user, ref, dist=euclidean)` | Find optimal time-warped alignment between feature sequences |
| **YIN** | `librosa.yin(fmin=50, fmax=300)` | Extract fundamental frequency (pitch) contour |
| **VAD** | `librosa.effects.split(top_db=20)` | Detect speech vs. silence intervals for pacing |
| **CMS** | `features -= mean(features, axis=0)` | Cepstral Mean Subtraction to remove speaker/channel bias |

### Scoring Formula

```python
avg_cost = dtw_distance / path_length
score = 100 × e^(-avg_cost / 50)
```

The exponential curve produces meaningful differentiation:
- **avg_cost ≈ 5** → Score ~90 (excellent match)
- **avg_cost ≈ 20** → Score ~67 (good effort)
- **avg_cost ≈ 50** → Score ~37 (needs work)

---

## 📝 License

This project is open source and available under the [MIT License](LICENSE).

---

<p align="center">
  Built with 💜 using FastAPI, React, librosa, and Dynamic Time Warping
</p>
