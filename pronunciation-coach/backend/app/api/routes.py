from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from app.services.dsp.standardizer import AudioStandardizer
from app.services.dsp.pacing import PacingAnalyzer
from app.services.dsp.pitch import PitchExtractor
from app.services.alignment.mfcc import MfccDtwStrategy
from app.schemas.payload import AlignmentResponse, PacingMetrics, ErrorRegion
from pathlib import Path
import shutil
import os
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

# ── Initialize services once at startup ──────────────────
standardizer = AudioStandardizer()
aligner = MfccDtwStrategy()
pacer = PacingAnalyzer()
pitcher = PitchExtractor()

# Resolve reference file path relative to this file's location
# routes.py → app/api/routes.py  →  3 parents up = backend/
_BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
REFERENCE_AUDIO_PATH = str(
    _BACKEND_DIR / "data" / "processed" / "clean_audio.wav"
)


@router.get("/health")
async def health_check():
    """Quick connectivity & readiness check for the frontend."""
    ref_exists = os.path.exists(REFERENCE_AUDIO_PATH)
    return {
        "status": "ok",
        "reference_audio_loaded": ref_exists,
        "reference_path": REFERENCE_AUDIO_PATH,
    }


@router.get("/reference")
async def get_reference_audio():
    """Serve the reference WAV so users can listen to the target pronunciation."""
    if not os.path.exists(REFERENCE_AUDIO_PATH):
        raise HTTPException(status_code=404, detail="Reference audio not found")
    return FileResponse(
        REFERENCE_AUDIO_PATH,
        media_type="audio/wav",
        filename="reference.wav",
    )


@router.post("/analyze", response_model=AlignmentResponse)
async def analyze_audio(file: UploadFile = File(...)):
    """Full pronunciation analysis: alignment, pacing, error zones, and pitch."""
    allowed = (".wav", ".webm", ".ogg", ".mp4", ".mp3")
    if not file.filename.endswith(allowed):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format. Allowed: {allowed}",
        )

    raw_dir = _BACKEND_DIR / "data" / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    temp_path = str(raw_dir / f"temp_{file.filename}")

    with open(temp_path, "wb") as buf:
        shutil.copyfileobj(file.file, buf)

    try:
        # 1. Standardize both audio files to 16 kHz mono
        ref_array = standardizer.process(REFERENCE_AUDIO_PATH)
        user_array = standardizer.process(temp_path)

        # 2. DTW alignment → score, distance, error regions, raw path
        alignment = aligner.align(user_array, ref_array)

        # 3. Pacing / rhythm analysis
        pacing = pacer.compare(user_array, ref_array)

        # 4. Pitch contour extraction + DTW-based alignment
        user_pitch_raw = pitcher.extract(user_array)
        ref_pitch_raw = pitcher.extract(ref_array)
        user_pitch, ref_pitch, pitch_times = pitcher.align_contours(
            user_pitch_raw, ref_pitch_raw, alignment["path"]
        )

        return AlignmentResponse(
            distance=alignment["distance"],
            score=alignment["score"],
            path_length=alignment["path_length"],
            user_frames=alignment["user_frames"],
            ref_frames=alignment["ref_frames"],
            message=_get_feedback_message(alignment["score"]),
            pacing=PacingMetrics(**pacing),
            error_regions=[ErrorRegion(**r) for r in alignment["error_regions"]],
            user_pitch=user_pitch,
            ref_pitch=ref_pitch,
            pitch_times=pitch_times,
        )

    except Exception as e:
        logger.error("Analysis failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


def _get_feedback_message(score: float) -> str:
    """Return a human-friendly feedback string based on the similarity score."""
    if score >= 90:
        return "Excellent! Your pronunciation is nearly perfect — keep it up! 🎉"
    elif score >= 75:
        return (
            "Great job! Very close to native pronunciation. "
            "A little more practice and you'll nail it! 💪"
        )
    elif score >= 50:
        return "Good effort! Focus on matching the rhythm and intonation more closely. 🎯"
    elif score >= 25:
        return "Keep practicing! Try listening to the reference audio carefully before recording. 📚"
    else:
        return "Let's try again! Make sure you're speaking clearly into the microphone. 🎤"