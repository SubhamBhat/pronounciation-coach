import librosa
import numpy as np


class PacingAnalyzer:
    """Analyzes rhythm and pacing by comparing speech/silence ratios."""

    def __init__(self, sr: int = 16000, top_db: int = 20):
        self.sr = sr
        self.top_db = top_db

    def analyze(self, audio: np.ndarray) -> dict:
        """Return pacing metrics for a single audio signal."""
        total_duration = len(audio) / self.sr
        intervals = librosa.effects.split(audio, top_db=self.top_db)

        speech_duration = sum(
            (end - start) / self.sr for start, end in intervals
        )
        silence_duration = total_duration - speech_duration
        pause_ratio = (
            silence_duration / total_duration if total_duration > 0 else 0.0
        )

        return {
            "total_duration": round(total_duration, 3),
            "speech_duration": round(speech_duration, 3),
            "silence_duration": round(silence_duration, 3),
            "pause_ratio": round(pause_ratio, 3),
            "num_segments": len(intervals),
        }

    def compare(self, user_audio: np.ndarray, ref_audio: np.ndarray) -> dict:
        """Compare user pacing against reference and generate a tip."""
        user = self.analyze(user_audio)
        ref = self.analyze(ref_audio)

        # Pace difference as a percentage of the reference
        if ref["speech_duration"] > 0:
            pace_diff = (
                (user["speech_duration"] - ref["speech_duration"])
                / ref["speech_duration"]
            ) * 100
        else:
            pace_diff = 0.0

        tip = self._generate_tip(
            pace_diff, user["pause_ratio"], ref["pause_ratio"]
        )

        return {
            "user_speech_duration": user["speech_duration"],
            "ref_speech_duration": ref["speech_duration"],
            "user_pause_ratio": user["pause_ratio"],
            "ref_pause_ratio": ref["pause_ratio"],
            "pace_diff_percent": round(pace_diff, 1),
            "tip": tip,
        }

    @staticmethod
    def _generate_tip(
        pace_diff: float, user_pause: float, ref_pause: float
    ) -> str:
        tips = []

        if pace_diff < -25:
            tips.append(
                f"You spoke {abs(pace_diff):.0f}% slower than the reference. "
                "Try blending your words closer together for a more natural flow."
            )
        elif pace_diff < -10:
            tips.append(
                f"You're about {abs(pace_diff):.0f}% slower — close! "
                "Pick up the tempo just slightly."
            )
        elif pace_diff > 25:
            tips.append(
                f"You spoke {pace_diff:.0f}% faster than the reference. "
                "Slow down for clearer articulation."
            )
        elif pace_diff > 10:
            tips.append(
                f"You're about {pace_diff:.0f}% faster — "
                "try relaxing your pace a bit."
            )
        else:
            tips.append(
                "Your speaking speed closely matches the reference — great pacing! 👏"
            )

        pause_diff = user_pause - ref_pause
        if pause_diff > 0.15:
            tips.append(
                "You're pausing significantly more than the native speaker."
            )
        elif pause_diff < -0.10:
            tips.append(
                "Try adding slightly more natural pauses between phrases."
            )

        return " ".join(tips)
