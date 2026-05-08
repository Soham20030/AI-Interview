import sys
import os
# Add the backend directory to the Python path
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(project_root, "backend"))

import asyncio
from core.database import init_db, get_session, save_session
from core.interview_flow import interview_app
import uuid

async def run_terminal_interview():
    # 1. Initialize the DB
    await init_db()
    
    # 2. Get a session ID 
    # (In a real app, we'd get this from the /sessions endpoint)
    # For this test, we'll try to find the last one or you can paste one here
    session_id = input("Enter your Session ID (or press Enter to start a dummy one): ").strip()
    
    if not session_id:
        print("No Session ID provided. Please run test_resume_pipeline.py first and copy the ID.")
        return

    session = await get_session(session_id)
    if not session:
        print(f"Session {session_id} not found in database.")
        return

    print(f"\n=== STARTING INTERVIEW FOR: {session.profile.name} ===")
    print(f"Target Role: {session.profile.target_role}")
    print("==============================================\n")

    # 3. Start the LangGraph Loop
    # We initialize last_action to "start" so the router knows to ask the first question
    state = {"session": session, "last_action": "start", "last_answer": ""}

    while state["last_action"] != "completed":
        # RUN: Ask Question (or Evaluate previous)
        result = await interview_app.ainvoke(state)
        state.update(result)
        
        if state["last_action"] == "completed":
            break
            
        # If we just asked a question, we must wait for the user to answer
        if state["last_action"] == "asked":
            user_answer = ""
            while not user_answer.strip():
                user_answer = input("\nYOUR ANSWER: ")
                if not user_answer.strip():
                    print(">> Please provide an answer before continuing...")
            
            state["last_answer"] = user_answer
            # After getting the answer, we run it again to evaluate
            result = await interview_app.ainvoke(state)
            state.update(result)
        
        # Save progress to DB after every cycle
        await save_session(state["session"])

    print("\n==============================================")
    print("INTERVIEW COMPLETE!")
    print(f"Check your {session.session_id} in the DB for full scores.")

if __name__ == "__main__":
    asyncio.run(run_terminal_interview())
