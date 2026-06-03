import librosa
import numpy as np
import math
from fastdtw import fastdtw
from scipy.spatial.distance import euclidean
from app.services.alignment.base import AlignmentStrategy


class MfccDtwStrategy(AlignmentStrategy):
    def __init__(self, sr=16000, n_mfcc=13, hop_length=160):
        self.sr = sr
        self.n_mfcc = n_mfcc
        self.hop_length = hop_length  # 160 samples = 10ms frames at 16kHz

    def _extract_features(self, audio: np.ndarray) -> np.ndarray:
        """
        Converts the 1D audio waveform into a normalized MFCC feature matrix.
        """
        mfccs = librosa.feature.mfcc(
            y=audio,
            sr=self.sr,
            n_mfcc=self.n_mfcc,
            hop_length=self.hop_length,
        )
        # Drop c0 (energy coefficient) — it varies with microphone gain
        # and recording volume, not with pronunciation quality
        mfccs = mfccs[1:, :]

        # Transpose to (Time_Frames, Features) for DTW comparison
        features = mfccs.T

        # Cepstral Mean Subtraction (CMS) — removes channel and speaker
        # bias so the comparison focuses on pronunciation shape, not voice
        features = features - np.mean(features, axis=0)

        return features

    def align(self, user_audio: np.ndarray, ref_audio: np.ndarray) -> dict:
        # 1. Convert both audio arrays to normalized feature matrices
        user_features = self._extract_features(user_audio)
        ref_features = self._extract_features(ref_audio)

        # 2. Compute the optimal warping path
        distance, path = fastdtw(user_features, ref_features, dist=euclidean)

        # 3. Exponential scoring
        avg_cost_per_frame = distance / len(path)
        score = 100.0 * math.exp(-avg_cost_per_frame / 50.0)
        score = round(min(100.0, max(0.0, score)), 2)

        # 4. Compute per-frame error regions from the DTW path
        error_regions = self._compute_error_regions(
            user_features, ref_features, path
        )

        return {
            "distance": round(distance, 2),
            "score": score,
            "path_length": len(path),
            "user_frames": len(user_features),
            "ref_frames": len(ref_features),
            "path": path,  # exposed for pitch alignment
            "error_regions": error_regions,
        }

    def _compute_error_regions(
        self,
        user_features: np.ndarray,
        ref_features: np.ndarray,
        path: list,
        threshold_percentile: int = 75,
    ) -> list:
        """
        Walk the DTW path, compute the Euclidean cost at each step,
        and group consecutive high-cost frames into error regions.
        """
        costs = []
        for u_idx, r_idx in path:
            cost = float(
                np.linalg.norm(user_features[u_idx] - ref_features[r_idx])
            )
            costs.append((u_idx, cost))

        if not costs:
            return []

        all_costs = [c for _, c in costs]
        threshold = float(np.percentile(all_costs, threshold_percentile))

        regions = []
        current = None
        frame_to_sec = self.hop_length / self.sr

        for u_idx, cost in costs:
            time = u_idx * frame_to_sec

            if cost > threshold:
                severity = min(1.0, (cost - threshold) / max(threshold, 1e-6))
                if current is None:
                    current = {
                        "start_time": round(time, 4),
                        "end_time": round(time, 4),
                        "severity": round(severity, 3),
                    }
                else:
                    current["end_time"] = round(time, 4)
                    current["severity"] = round(
                        max(current["severity"], severity), 3
                    )
            else:
                if current is not None:
                    # Pad the end by one frame
                    current["end_time"] = round(
                        current["end_time"] + frame_to_sec, 4
                    )
                    regions.append(current)
                    current = None

        if current is not None:
            current["end_time"] = round(
                current["end_time"] + frame_to_sec, 4
            )
            regions.append(current)

        # Filter out very tiny regions (< 50 ms)
        return [r for r in regions if r["end_time"] - r["start_time"] >= 0.05]