import sys
import os
# Add the backend directory to the Python path
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(project_root, "backend"))

import requests
import json
import os

# The base URL for the FastAPI backend
BASE_URL = "http://localhost:8000/api/v1"

def run_pipeline_test(resume_path):
    """
    Tests the full Week 1 pipeline:
    1. Uploads a resume and verifies extraction.
    2. Generates interview questions based on the profile.
    """
    if not os.path.exists(resume_path):
        print(f"Error: Could not find the file at {resume_path}")
        return

    # --- STEP 1: Test Resume Parsing ---
    print(f"--- 1. Testing Resume Parsing: {resume_path} ---")
    with open(resume_path, "rb") as f:
        files = {"file": f}
        response = requests.post(f"{BASE_URL}/upload-resume", files=files)
    
    if response.status_code != 200:
        print(f"FAIL: Extraction failed with status {response.status_code}")
        print(response.text)
        return

    profile = response.json()
    print("SUCCESS: Profile extracted successfully.")
    # Print the name and skills found to verify
    print(f"Name Found: {profile.get('name')}")
    print(f"Skills Found: {len(profile.get('skills', []))}")

    # --- STEP 2: Test Question Generation ---
    print("\n--- 2. Testing Question Generation ---")
    gen_response = requests.post(
        f"{BASE_URL}/generate-questions", 
        json=profile,
        params={"interview_type": "technical"}
    )

    if gen_response.status_code == 200:
        questions = gen_response.json()
        print(f"SUCCESS: Generated {len(questions['questions'])} questions.")
        
        # --- STEP 3: Create a Session ---
        print("\n--- 3. Creating Interview Session ---")
        session_data = {
            "profile": profile,
            "questions": questions["questions"]
        }
        sess_response = requests.post(f"{BASE_URL}/sessions", json=session_data)
        if sess_response.status_code == 200:
            session = sess_response.json()
            print(f"SUCCESS! Session Created.")
            print(f"YOUR SESSION ID: {session['session_id']}")
            print("\nCopy this ID to run the interview loop test!")
        else:
            print("FAIL: Could not create session.")
    else:
        print(f"FAIL: Question generation failed with status {gen_response.status_code}")

if __name__ == "__main__":
    # Ensure you have a file named 'resume.pdf' in your project root
    # or update this path to point to your test resume!
    TARGET_RESUME = "resume.pdf" 
    run_pipeline_test(TARGET_RESUME)
