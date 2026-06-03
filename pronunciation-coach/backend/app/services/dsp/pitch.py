import librosa
import numpy as np


class PitchExtractor:
    """Extracts fundamental frequency (F0) contour using the YIN algorithm."""

    def __init__(
        self,
        sr: int = 16000,
        hop_length: int = 160,
        fmin: float = 50.0,
        fmax: float = 300.0,
    ):
        self.sr = sr
        self.hop_length = hop_length
        self.fmin = fmin
        self.fmax = fmax

    def extract(self, audio: np.ndarray) -> list:
        """
        Return a list of pitch values (Hz).
        Unvoiced / unreliable frames are represented as None.
        """
        f0 = librosa.yin(
            audio,
            fmin=self.fmin,
            fmax=self.fmax,
            sr=self.sr,
            hop_length=self.hop_length,
        )

        # Values near the boundaries are unreliable — mark as unvoiced
        cleaned = []
        for val in f0:
            if val <= self.fmin * 1.05 or val >= self.fmax * 0.95:
                cleaned.append(None)
            else:
                cleaned.append(round(float(val), 1))

        return cleaned

    def align_contours(
        self,
        user_pitch: list,
        ref_pitch: list,
        path: list,
    ) -> tuple:
        """
        Use the DTW path to warp both pitch arrays into alignment.
        Returns (aligned_user, aligned_ref, aligned_times_seconds).
        """
        aligned_user = []
        aligned_ref = []
        times = []
        frame_to_sec = self.hop_length / self.sr

        for u_idx, r_idx in path:
            u_val = user_pitch[u_idx] if u_idx < len(user_pitch) else None
            r_val = ref_pitch[r_idx] if r_idx < len(ref_pitch) else None
            aligned_user.append(u_val)
            aligned_ref.append(r_val)
            times.append(round(u_idx * frame_to_sec, 3))

        # Down-sample to ≤ 250 points for frontend performance
        total = len(aligned_user)
        if total > 250:
            step = max(1, total // 250)
            aligned_user = aligned_user[::step]
            aligned_ref = aligned_ref[::step]
            times = times[::step]

        return aligned_user, aligned_ref, times
