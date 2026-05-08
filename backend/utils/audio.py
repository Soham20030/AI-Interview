import subprocess
import os

def convert_to_wav(input_path: str, output_path: str):
    """
    Uses FFmpeg to convert recorded audio (webm, m4a, etc.) into 
    the specific format Whisper loves: WAV, 16kHz, Mono.
    """
    command = [
        "ffmpeg", "-y",         # Overwrite output file if it exists
        "-i", input_path,       # Input file path
        "-ar", "16000",         # Set audio sampling rate to 16000 Hz
        "-ac", "1",             # Set audio channels to 1 (Mono)
        output_path             # Output file path
    ]
    
    # Run the command silently in the background
    subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
