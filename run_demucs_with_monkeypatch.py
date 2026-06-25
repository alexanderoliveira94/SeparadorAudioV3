import sys
import os
import torchaudio
import soundfile as sf

def custom_save(uri, src, sample_rate, channels_first=True, **kwargs):
    # Print custom log for parsing
    print(f"[MONKEYPATCH] Saving audio to {uri} using soundfile...")
    # Convert PyTorch tensor to numpy
    data = src.detach().cpu().numpy()
    if channels_first:
        data = data.T
    
    # Ensure directory exists
    os.makedirs(os.path.dirname(uri), exist_ok=True)
    sf.write(uri, data, sample_rate)

# Apply monkeypatch
torchaudio.save = custom_save

# Import demucs separate and run
import demucs.separate

if __name__ == '__main__':
    # Forward all arguments to demucs main
    demucs.separate.main()
