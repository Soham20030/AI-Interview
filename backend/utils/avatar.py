import os
import subprocess
import hashlib
import glob
import shutil

# Paths
SADTALKER_DIR = "backend/avatar"
INTERVIEWER_IMAGE = "backend/static/images/interviewer.png"
OUTPUT_DIR = "backend/static/videos"

# Ensure output directory exists
os.makedirs(OUTPUT_DIR, exist_ok=True)

def generate_avatar_video(audio_path: str) -> str:
    """
    Runs SadTalker to animate the interviewer's headshot with the given audio.
    Returns the URL to the generated MP4.
    """
    # Create a unique filename for the video based on the audio
    audio_hash = hashlib.md5(audio_path.encode()).hexdigest()
    final_video_path = os.path.join(OUTPUT_DIR, f"{audio_hash}.mp4")

    # If already cached, return it
    if os.path.exists(final_video_path):
        return final_video_path

    print(f"--- AVATAR: Generating video for audio '{audio_path}' ---")
    
    python_exe = os.path.abspath("venv/Scripts/python.exe")
    temp_results = os.path.join(OUTPUT_DIR, "temp_" + audio_hash)
    os.makedirs(temp_results, exist_ok=True)
    
    cmd = [
        python_exe,
        os.path.join(SADTALKER_DIR, "inference.py"),
        "--driven_audio", os.path.abspath(audio_path),
        "--source_image", os.path.abspath(INTERVIEWER_IMAGE),
        "--result_dir", os.path.abspath(temp_results),
        "--preprocess", "full",
        "--still",
        "--enhancer", "gfpgan"
    ]

    try:
        # Run SadTalker
        subprocess.run(cmd, check=True)
        
        # SadTalker usually saves in temp_results/<timestamp>/*.mp4
        # We find that file and move it to our final_video_path
        generated_files = glob.glob(os.path.join(temp_results, "**", "*.mp4"), recursive=True)
        if generated_files:
            shutil.move(generated_files[0], final_video_path)
            # Cleanup temp folder
            shutil.rmtree(temp_results)
            return final_video_path
            
        return ""
    except Exception as e:
        print(f"--- AVATAR ERROR: {e} ---")
        return ""
