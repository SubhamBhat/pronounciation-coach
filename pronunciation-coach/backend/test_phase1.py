from app.services.dsp.standardizer import AudioStandardizer
import numpy as np

def run_test():
    print("Initializing Audio Standardizer...")
    standardizer = AudioStandardizer()
    
    test_file = "data/raw/test_audio.wav"
    output_file = "data/processed/clean_audio.wav"
    
    try:
        # Process the audio
        clean_array = standardizer.process(test_file)
        
        # Verify output properties
        print(f"Success! Processed array shape: {clean_array.shape}")
        print(f"Max amplitude (should be 1.0): {np.max(np.abs(clean_array)):.2f}")
        
        # Save the standardized file
        standardizer.save_wav(clean_array, output_file)
        print(f"Standardized audio saved to: {output_file}")
        
    except FileNotFoundError:
        print(f"Please place a file named 'test_audio.wav' in the data/raw/ directory to test.")

if __name__ == "__main__":
    run_test()