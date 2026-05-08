from fastapi import APIRouter, UploadFile, File, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from core.database import save_session, get_session
from utils.parsers import extract_text_from_pdf, extract_text_from_docx
from core.llm import call_ollama_json
from prompts.templates import RESUME_EXTRACTION_PROMPT, QUESTION_GEN_PROMPT
from models.schemas import ResumeProfile, QuestionList
from models.session import InterviewSession, SessionCreate
from core.database import save_session, get_session
from core.interview_flow import interview_app
from utils.audio import convert_to_wav
from utils.tts import text_to_speech
from utils.avatar import generate_avatar_video
from utils.pdf_generator import generate_interview_pdf
from utils.resume_analyzer import analyze_resume
from core.streaming_processor import StreamingTranscriber
from faster_whisper import WhisperModel
import json
import os
import shutil

# Load the faster-whisper model on CPU to avoid cuDNN errors on Windows
stt_model = WhisperModel("base", device="cpu", compute_type="int8")

# Initialize the router to be included in the main FastAPI app
router = APIRouter()

# -----------------------------------------------------------------------------
# ENDPOINT: Upload Resume
# Purpose: Handles file upload, text extraction, and AI-driven parsing.
# -----------------------------------------------------------------------------
@router.post("/upload-resume", response_model=ResumeProfile)
async def upload_resume(file: UploadFile = File(...)):
    """
    Endpoint to upload a resume file (PDF/DOCX), extract its text, 
    and use the local LLM to parse it into a structured JSON profile.
    """
    content = await file.read()
    
    # 1. Choose the correct parser based on file extension
    if file.filename.endswith(".pdf"):
        text = extract_text_from_pdf(content)
    elif file.filename.endswith(".docx"):
        text = extract_text_from_docx(content)
    else:
        raise HTTPException(status_code=400, detail="Unsupported file type")

    # 2. Prepare the prompt and call Ollama
    prompt = RESUME_EXTRACTION_PROMPT.format(text=text[:4000])
    try:
        raw_json = await call_ollama_json(prompt)
        print(f"DEBUG: Raw LLM Output: {raw_json[:200]}...") # Log start of output
        
        # --- ROBUSTNESS FIXES ---
        raw_json = raw_json.replace("```json", "").replace("```", "").strip()
        
        # Extract only the JSON part in case the LLM added conversational text
        start_idx = raw_json.find('{')
        end_idx = raw_json.rfind('}')
        if start_idx != -1 and end_idx != -1:
            raw_json = raw_json[start_idx:end_idx+1]
            
        import json_repair
        parsed_data = json_repair.loads(raw_json)
        
        def clean_quotes(data):
            """Recursively removes extra single/double quotes from string values."""
            if isinstance(data, str):
                return data.strip("'\"")
            if isinstance(data, list):
                return [clean_quotes(x) for x in data]
            if isinstance(data, dict):
                return {k: clean_quotes(v) for k, v in data.items()}
            return data
            
        # Clean raw JSON
        cleaned_data = clean_quotes(parsed_data)
        
        # --- VALIDATION CHECK (BEFORE SCHEMA) ---
        # We check this first so that if it's NOT a resume, we don't crash on 
        # Pydantic validation (e.g. invalid email format in a non-resume).
        if not cleaned_data.get("is_resume", True):
            error_msg = cleaned_data.get("error_message") or "The uploaded document does not appear to be a resume."
            print(f"DEBUG: Rejected non-resume upload: {error_msg}")
            raise HTTPException(status_code=400, detail=error_msg)

        # Now it's safe to validate against the schema
        profile = ResumeProfile(**cleaned_data)
        print("DEBUG: Successfully parsed resume profile.")
        return profile
    except HTTPException as he:
        # Re-raise HTTPExceptions (like our 400 validation error) so they aren't caught as 500s
        raise he
    except Exception as e:
        print(f"ERROR during resume parsing: {str(e)}")
        raise HTTPException(status_code=500, detail=f"LLM Processing Error: {str(e)}")

# -----------------------------------------------------------------------------
# ENDPOINT: Generate Questions
# Purpose: Creates a personalized set of interview questions from a profile.
# -----------------------------------------------------------------------------
@router.post("/generate-questions", response_model=QuestionList)
async def generate_questions(profile: ResumeProfile, interview_type: str = "medium"):
    """
    Endpoint to take a structured ResumeProfile and generate a list of 
    5 personalized, project-focused interview questions.
    """
    print(f"DEBUG: Generating questions for {profile.name}, Mode: {interview_type}")
    
    # 1. Fill the template with the profile data and desired interview type
    prompt = QUESTION_GEN_PROMPT.format(
        profile_json=profile.model_dump_json(),
        interview_type=interview_type
    )
    
    try:
        # 2. Call Ollama and handle potential JSON formatting issues
        raw_json = await call_ollama_json(prompt)
        print(f"DEBUG: Raw Question Gen Output: {raw_json[:500]}...") # Log first 500 chars
        
        # --- ROBUSTNESS FIXES ---
        raw_json = raw_json.replace("```json", "").replace("```", "").strip()
        
        # Use json-repair if possible or standard json
        try:
            import json_repair
            parsed_data = json_repair.repair_json(raw_json, return_objects=True)
        except Exception as e:
            print(f"DEBUG: json-repair failed, falling back to standard json: {e}")
            parsed_data = json.loads(raw_json)
        
        def clean_quotes(data):
            """Recursively removes extra single/double quotes from string values."""
            if isinstance(data, str):
                return data.strip("'\"")
            if isinstance(data, list):
                return [clean_quotes(x) for x in data]
            if isinstance(data, dict):
                return {k: clean_quotes(v) for k, v in data.items()}
            return data
            
        # Clean and validate against the QuestionList schema
        cleaned_data = clean_quotes(parsed_data)
        
        # Ensure we have a list to work with
        if isinstance(cleaned_data, list):
            cleaned_data = {"questions": cleaned_data}
        elif isinstance(cleaned_data, dict) and "questions" in cleaned_data:
            # Filter out any non-question garbage the LLM might have leaked into the array
            if isinstance(cleaned_data["questions"], list):
                valid_qs = []
                for q in cleaned_data["questions"]:
                    if isinstance(q, dict) and ("question" in q or "q" in q):
                        valid_qs.append(q)
                cleaned_data["questions"] = valid_qs

        elif isinstance(cleaned_data, dict) and "questions" not in cleaned_data:
            # Maybe it returned a dict of questions like {"1": {...}, "2": {...}}
            possible_questions = [v for k, v in cleaned_data.items() if isinstance(v, dict) and ("question" in v or "q" in v)]
            if possible_questions:
                cleaned_data = {"questions": possible_questions}
            else:
                # Fallback: if we have a dict that looks like a single question
                if "question" in cleaned_data:
                    cleaned_data = {"questions": [cleaned_data]}

        print(f"DEBUG: Cleaned Data for QuestionList: {json.dumps(cleaned_data)[:500]}...")
        return QuestionList.model_validate(cleaned_data)
    except Exception as e:
        import traceback
        print(f"ERROR during question generation: {str(e)}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"LLM Generation Error: {str(e)}")

@router.post("/analyze-resume")
async def analyze_resume_endpoint(profile: ResumeProfile):
    """
    Performs a deep AI analysis of the candidate's profile and saves it.
    """
    analysis = await analyze_resume(profile.model_dump_json())
    
    # Ensure analysis is a dict (LLM sometimes returns a list of one object)
    if isinstance(analysis, list) and len(analysis) > 0:
        analysis = analysis[0]
    elif not isinstance(analysis, dict):
        # Fallback for completely malformed output
        analysis = {"error": "Malformed analysis received", "resume_score": 0}

    # Enrich the analysis with profile info for the history view
    analysis["name"] = profile.name
    analysis["target_role"] = profile.target_role
    
    # Save the analysis to the database for future retrieval
    try:
        from core.database import save_resume_analysis
        await save_resume_analysis(profile.email or "anonymous", analysis)
        print("--- SYSTEM: Successfully saved resume analysis to DB ---")
    except Exception as e:
        print(f"--- DATABASE ERROR: Failed to save analysis: {e} ---")
        
    return analysis

@router.get("/resume-analysis/{email}")
async def fetch_resume_analysis(email: str):
    """
    Retrieves the latest saved resume analysis for a candidate.
    """
    from core.database import get_latest_resume_analysis
    analysis = await get_latest_resume_analysis(email)
    if not analysis:
        raise HTTPException(status_code=404, detail="No resume analysis found for this email.")
    return analysis


@router.get("/resume-analyses/all")
async def list_all_resume_analyses():
    """
    Retrieves ALL saved resume analyses from the database, regardless of candidate.
    Used for the master Resume History tab.
    """
    from core.database import DB_PATH
    import aiosqlite
    import json
    
    analyses = []
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT id, email, data, created_at FROM resume_analyses ORDER BY created_at DESC"
        ) as cursor:
            async for row in cursor:
                data = json.loads(row[2])
                data["id"] = row[0]
                data["email"] = row[1]
                data["created_at"] = row[3]
                analyses.append(data)
    return analyses

@router.get("/resume-analyses/{email}")
async def list_resume_analyses(email: str):
    """
    Retrieves all saved resume analyses for a candidate, ordered by date.
    """
    from core.database import DB_PATH
    import aiosqlite
    import json
    
    analyses = []
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT id, data, created_at FROM resume_analyses WHERE email = ? ORDER BY created_at DESC", 
            (email,)
        ) as cursor:
            async for row in cursor:
                data = json.loads(row[1])
                data["id"] = row[0]
                data["created_at"] = row[2]
                analyses.append(data)
    return analyses

@router.delete("/resume-analyses/all")
async def delete_all_resume_analyses():
    """
    Clears all saved resume analyses from the database.
    """
    from core.database import DB_PATH
    import aiosqlite
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM resume_analyses")
        await db.commit()
    return {"message": "All resume analyses deleted successfully"}

@router.delete("/resume-analyses/{analysis_id}")
async def delete_resume_analysis(analysis_id: int):
    """
    Deletes a specific resume analysis by ID.
    """
    from core.database import DB_PATH
    import aiosqlite
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM resume_analyses WHERE id = ?", (analysis_id,))
        await db.commit()
    return {"message": f"Analysis {analysis_id} deleted successfully"}


# -----------------------------------------------------------------------------
# ENDPOINT: Create Session
# Purpose: Starts a new interview session and saves it to the database.
# -----------------------------------------------------------------------------
@router.post("/sessions", response_model=InterviewSession)
async def create_session(data: SessionCreate):
    """
    Creates a new interview session from a profile and a list of questions.
    """
    session = InterviewSession(
        profile=data.profile, 
        questions=data.questions,
        interview_mode=data.interview_mode
    )
    await save_session(session)
    return session

@router.post("/sessions/{session_id}/skip")
async def skip_question(session_id: str):
    """
    Skips the current question and moves to the next one.
    """
    session = await get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Add a dummy score/answer for the skipped question
    session.answers.append("[SKIPPED]")
    session.scores.append({"overall": 0, "feedback": "Question was skipped by the user.", "technical": 0, "communication": 0, "confidence": 0})
    session.current_index += 1
    
    await save_session(session)
    return session

@router.post("/sessions/{session_id}/end")
async def end_session(session_id: str):
    """
    Finalizes the session immediately by jumping to the end.
    """
    session = await get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    session.current_index = len(session.questions)
    await save_session(session)
    return session

@router.post("/sessions/{session_id}/retry")
async def retry_question(session_id: str):
    """
    Generates a variation of the current question.
    """
    session = await get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    current_q = session.questions[session.current_index]
    
    # LLM Prompt to rephrase/vary the question
    prompt = f"""
    You are a Senior Technical Interviewer. 
    The candidate wants to rephrase this question: "{current_q.question}"
    
    Task: Provide ONE SHORT technical variation of this question.
    
    STRICT RULES:
    1. Return ONLY the question text.
    2. DO NOT provide an answer. DO NOT write "Your Response" or "Answer".
    3. ADDRESS the candidate as "you".
    4. LIMIT: Maximum 25 words. Be punchy and direct.
    5. NO introductory text, NO markdown, NO quotes.
    6. NO LOCATIONS: Do not mention geographic locations, cities, or countries.
    """
    
    try:
        new_q_text = await call_ollama_json(prompt)
        
        # --- SURGICAL CLEANUP ---
        # 1. Remove markdown and JSON leftovers
        new_q_text = new_q_text.replace("```json", "").replace("```", "").strip()
        new_q_text = new_q_text.strip('"\' \n')
        
        # 2. Kill hallucinations (cut off if it starts answering itself)
        for marker in ["Your Response", "Answer:", "Response:", "Output:", "{"]:
            if marker in new_q_text:
                new_q_text = new_q_text.split(marker)[0].strip()
        
        # 3. Final Sentence Truncation (Ensure it's not a paragraph)
        # We take the first two sentences at most
        import re
        sentences = re.split(r'(?<=[.!?]) +', new_q_text)
        if len(sentences) > 2:
            new_q_text = ' '.join(sentences[:2])
            
        # 4. If it's still empty or too weird, fallback to original (just in case)
        if len(new_q_text) < 10:
            new_q_text = current_q.question # Don't overwrite with garbage

        session.questions[session.current_index].question = new_q_text
        await save_session(session)
        return session
    except Exception as e:
        print(f"ERROR in retry: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to retry question: {str(e)}")

@router.get("/sessions")
async def list_sessions():
    """
    Retrieves all interview sessions from the database.
    """
    from core.database import DB_PATH
    import aiosqlite
    
    sessions = []
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT data FROM sessions ORDER BY updated_at DESC") as cursor:
            async for row in cursor:
                sessions.append(json.loads(row[0]))
    return sessions

@router.delete("/sessions")
async def clear_all_sessions():
    """
    DANGER ZONE: Wipes all interview sessions and scores from the database.
    """
    from core.database import DB_PATH
    import aiosqlite
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute("DELETE FROM sessions")
            await db.commit()
        return {"message": "All session data has been wiped successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Wipe failed: {str(e)}")

@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    """
    Deletes a specific interview session by ID.
    """
    from core.database import delete_session as db_delete_session
    success = await db_delete_session(session_id)
    if not success:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"message": f"Session {session_id} deleted successfully"}

@router.get("/sessions/{session_id}", response_model=InterviewSession)
async def fetch_session(session_id: str):
    """
    Retrieves a session from the database. Useful for resuming interviews.
    """
    session = await get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session

@router.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    """
    RECEIVES: An audio file (webm/m4a/wav) from the microphone.
    PROCESS: Converts to 16kHz WAV -> Runs local Whisper STT.
    RETURNS: A text transcript and a confidence score.
    """
    temp_input = f"temp_{file.filename}"
    temp_wav = "temp_output.wav"
    
    with open(temp_input, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    try:
        # Convert to WAV (16kHz mono)
        convert_to_wav(temp_input, temp_wav)
        
        # Run Whisper (Faster-Whisper API returns a generator)
        segments, info = stt_model.transcribe(temp_wav, beam_size=5)
        transcript = " ".join([segment.text for segment in segments]).strip()
        
        return {
            "transcript": transcript,
            "confidence": 0.95 # Faster-Whisper doesn't easily expose a single score
        }
    finally:
        # Cleanup temporary files
        if os.path.exists(temp_input): os.remove(temp_input)
        if os.path.exists(temp_wav): os.remove(temp_wav)
@router.post("/sessions/{session_id}/next")
async def next_step(session_id: str, last_answer: str = ""):
    """
    Advances the interview state. 
    If last_answer is provided, it evaluates it first.
    Then it asks the next question.
    """
    session = await get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Determine if we are starting fresh or responding to an answer
    if not last_answer.strip():
        # No answer provided? We are either starting or just fetching the current question
        initial_action = "start" if session.current_index == 0 and not session.answers else "evaluated"
    else:
        # Answer provided? We must evaluate it first
        initial_action = "asked"
    
    state = {
        "session": session,
        "last_answer": last_answer,
        "last_action": initial_action
    }
    
    # Run the brain!
    result = await interview_app.ainvoke(state)
    
    # Save the updated session (with new scores or current_index)
    await save_session(result["session"])
    
    return result["session"]

@router.get("/speak")
async def speak(text: str):
    """
    Converts text to speech and returns the URL to play the audio.
    """
    # Generate Voice (Fast)
    audio_path = text_to_speech(text)
    if not audio_path:
        raise HTTPException(status_code=500, detail="TTS Engine failed")
    
    audio_url = f"http://localhost:8000{audio_path.replace('backend/', '/')}"
    
    return {
        "audio_url": audio_url
    }
@router.get("/sessions/{session_id}/report")
async def get_report(session_id: str):
    """
    Generates and returns the PDF report for a session.
    """
    session = await get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    pdf_path = generate_interview_pdf(session)
    if not pdf_path:
        raise HTTPException(status_code=500, detail="PDF generation failed.")
        
    return FileResponse(
        path=pdf_path,
        filename=f"Interview_Report_{session_id}.pdf",
        media_type="application/pdf"
    )

# -----------------------------------------------------------------------------
# POST: Full Audio Transcription (Final Answer)
# -----------------------------------------------------------------------------
@router.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    """
    Accepts a recorded audio blob and returns its full transcription.
    Used to submit the final answer after the user stops recording.
    """
    try:
        audio_bytes = await file.read()
        
        # Write to a temp file for processing
        import tempfile, os
        with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        try:
            from faster_whisper import WhisperModel
            model = WhisperModel("tiny.en", device="cpu", compute_type="int8")
            segments, _ = model.transcribe(
                tmp_path,
                beam_size=1,
                initial_prompt="This is a technical interview answer."
            )
            transcript = " ".join([s.text for s in list(segments)]).strip()
        finally:
            os.unlink(tmp_path)
        
        print(f"--- TRANSCRIBE: '{transcript[:80]}...' ---")
        return {"transcript": transcript}
        
    except Exception as e:
        print(f"--- TRANSCRIBE ERROR: {e} ---")
        # Return empty transcript rather than crashing
        return {"transcript": ""}

# -----------------------------------------------------------------------------
# WEBSOCKET: Real-time Streaming Transcription
# -----------------------------------------------------------------------------
@router.websocket("/ws/stream/{session_id}")
async def websocket_stream(websocket: WebSocket, session_id: str):
    """
    Handles real-time audio streaming and transcription.
    """
    await websocket.accept()
    transcriber = StreamingTranscriber()
    
    try:
        while True:
            # Receive audio chunk (binary bytes)
            data = await websocket.receive_bytes()
            
            if not data:
                continue
                
            # Append to buffer and transcribe
            transcriber.append_audio(data)
            result = transcriber.transcribe_latest()
            
            # Send back JSON with text and filler alerts
            await websocket.send_json(result)
            
    except WebSocketDisconnect:
        print(f"--- STREAM: WebSocket disconnected for session {session_id} ---")
    except Exception as e:
        print(f"--- STREAM ERROR: {e} ---")
        try:
            await websocket.close()
        except:
            pass
