from pydantic import BaseModel
from typing import Optional


class PacingMetrics(BaseModel):
    user_speech_duration: float
    ref_speech_duration: float
    user_pause_ratio: float
    ref_pause_ratio: float
    pace_diff_percent: float
    tip: str


class ErrorRegion(BaseModel):
    start_time: float
    end_time: float
    severity: float


class AlignmentResponse(BaseModel):
    # Core alignment metrics
    distance: float
    score: float
    path_length: int
    user_frames: int
    ref_frames: int
    message: str
    # Rhythm & pacing
    pacing: PacingMetrics
    # Time-aligned error highlighting
    error_regions: list[ErrorRegion]
    # Pitch contour (DTW-aligned)
    user_pitch: list[Optional[float]]
    ref_pitch: list[Optional[float]]
    pitch_times: list[float]