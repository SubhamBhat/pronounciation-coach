from app.services.dsp.standardizer import AudioStandardizer
from app.services.alignment.mfcc import MfccDtwStrategy
import numpy as np

def run_test():
    print("Loading Standardizer and Strategy Engine...")
    standardizer = AudioStandardizer()
    aligner = MfccDtwStrategy()
    
    # Load the audio you processed in Phase 1
    audio_path = "data/processed/clean_audio.wav"
    try:
        ref_audio = standardizer.process(audio_path)
    except FileNotFoundError:
        print("Run test_phase1.py first to generate clean_audio.wav")
        return

    # Simulate a user speaking the same thing, but stopping early
    # (We slice the array to simulate a shorter recording)
    user_audio_short = ref_audio[:int(len(ref_audio) * 0.75)]

    print("\n--- Test 1: Identical Audio ---")
    # Comparing the audio to itself should result in 0 distance and 100 score
    result_identical = aligner.align(ref_audio, ref_audio)
    print(f"Distance: {result_identical['distance']}")
    print(f"Score:    {result_identical['score']}/100")

    print("\n--- Test 2: Shortened Audio (Time Warping) ---")
    # Comparing full audio to short audio forces DTW to map the differences
    result_short = aligner.align(user_audio_short, ref_audio)
    print(f"Distance: {result_short['distance']}")
    print(f"Score:    {result_short['score']}/100")
    print(f"Path Length: {result_short['path_length']} frames connected")

if __name__ == "__main__":
    run_test()