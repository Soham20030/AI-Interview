import os
import io
import re
from faster_whisper import WhisperModel
from pydub import AudioSegment

# Load the smallest, fastest model for real-time responsiveness
# We use "tiny.en" for English-only speed or "tiny" for multilingual
model_size = "tiny.en"
model = WhisperModel(model_size, device="cpu", compute_type="int8")

# List of common filler words to track
FILLERS = ["um", "uh", "like", "actually", "basically", "you know", "i mean", "sort of"]

class StreamingTranscriber:
    def __init__(self):
        self.audio_buffer = io.BytesIO()
        self.last_transcript = ""

    def append_audio(self, chunk_bytes: bytes):
        """Adds new audio data to the buffer."""
        self.audio_buffer.write(chunk_bytes)

    def transcribe_latest(self):
        """Transcribes the current buffer and detects fillers."""
        self.audio_buffer.seek(0)
        
        try:
            audio = AudioSegment.from_file(self.audio_buffer)
            wav_io = io.BytesIO()
            audio.export(wav_io, format="wav", parameters=["-ar", "16000", "-ac", "1"])
            wav_io.seek(0)
            
            # Use an initial_prompt to encourage the model to include 'um' and 'uh'
            # without it, Whisper often 'cleans' the speech automatically.
            segments, info = model.transcribe(
                wav_io, 
                beam_size=1,
                initial_prompt="Umm, uhh, like, actually, basically, you know..."
            )
            full_text = " ".join([s.text for s in list(segments)]).strip()
            
            # Detect NEW fillers by comparing with the previous transcript
            # We look at the last few words specifically for better accuracy
            new_text = full_text[len(self.last_transcript):].strip()
            fillers_found = self._detect_fillers(new_text)
            
            self.last_transcript = full_text
            return {
                "text": full_text,
                "new_words": new_text,
                "fillers": fillers_found
            }
        except Exception as e:
            print(f"Streaming Transcribe Error: {e}")
            return {"text": "", "new_words": "", "fillers": []}

    def _detect_fillers(self, text: str):
        """Detects filler words using contextual regex."""
        if not text:
            return []
            
        found = []
        clean_text = text.lower()
        
        # More aggressive regex for 'um' and 'uh'
        if re.search(r"\b(um+h?|uh+h?|eh+)\b", clean_text):
            found.append("um/uh")

        for filler in ["like", "actually", "basically", "you know"]:
            if filler == "like":
                # Matches 'like' if it's not a verb or if it's in a 'like, uh' pattern
                if re.search(r"(,\s*like\b|\blike\b[,.]|\blike\s+(um|uh))", clean_text):
                    found.append(filler)
            elif filler == "actually":
                if re.search(r"(^\s*actually\b|\bactually\b\s*,)", clean_text):
                    found.append(filler)
            elif filler in clean_text:
                found.append(filler)
        
        return found

    def reset(self):
        self.audio_buffer = io.BytesIO()
        self.last_transcript = ""
