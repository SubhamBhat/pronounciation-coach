import librosa
import numpy as np
import soundfile as sf
import os

class AudioStandardizer:
    def __init__(self, target_sr=16000):
        self.target_sr = target_sr

    def process(self, file_path: str) -> np.ndarray:
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"Audio file not found: {file_path}")

        # librosa handles resampling and mono-conversion automatically
        audio_array, _ = librosa.load(file_path, sr=self.target_sr, mono=True)
        return self._peak_normalize(audio_array)

    def _peak_normalize(self, audio: np.ndarray) -> np.ndarray:
        max_amp = np.max(np.abs(audio))
        if max_amp == 0:
            return audio
        return audio / max_amp

    def save_wav(self, audio: np.ndarray, output_path: str):
        sf.write(output_path, audio, self.target_sr)