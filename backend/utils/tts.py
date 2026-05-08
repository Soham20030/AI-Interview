import os
import soundfile as sf
from kokoro_onnx import Kokoro
import hashlib

# Paths to model files (Expected in the backend folder)
MODEL_PATH = "backend/model.onnx"
VOICES_PATH = "backend/voices.bin"
CACHE_DIR = "backend/static/audio"

# Ensure cache directory exists
os.makedirs(CACHE_DIR, exist_ok=True)

# Initialize Kokoro (Lazy loading)
_kokoro = None

def get_kokoro():
    global _kokoro
    if _kokoro is None:
        if not os.path.exists(MODEL_PATH) or not os.path.exists(VOICES_PATH):
            print(f"--- WARNING: TTS Model files missing at {MODEL_PATH} ---")
            return None
        _kokoro = Kokoro(MODEL_PATH, VOICES_PATH)
    return _kokoro

def text_to_speech(text: str, voice: str = "af_sky") -> str:
    """
    Converts text to speech and returns the path to the generated WAV file.
    Uses hashing to cache common phrases.
    """
    kokoro = get_kokoro()
    if not kokoro:
        return ""

    # Create a unique filename based on the text
    text_hash = hashlib.md5(text.encode()).hexdigest()
    file_path = os.path.join(CACHE_DIR, f"{text_hash}.wav")

    # If already cached, return it
    if os.path.exists(file_path):
        return file_path

    # Generate audio
    print(f"--- TTS: Generating voice for '{text[:30]}...' ---")
    samples, sample_rate = kokoro.create(text, voice=voice, speed=1.0, lang="en-us")
    
    # Save to file
    sf.write(file_path, samples, sample_rate)
    
    return file_path
