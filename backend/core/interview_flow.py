from typing import TypedDict, List, Annotated
from langgraph.graph import StateGraph, END
from models.session import InterviewSession
from core.llm import call_ollama_json, call_ollama_text
from prompts.templates import EVALUATION_PROMPT, INTERVIEW_MODES, FOLLOW_UP_GEN_PROMPT
from utils.analytics import analyze_filler_words, get_filler_coaching_tip
import json
import random

class InterviewState(TypedDict):
    session: InterviewSession
    last_answer: str
    last_action: str 

async def ask_question_node(state: InterviewState):
    session = state["session"]
    if session.current_index < len(session.questions):
        question = session.questions[session.current_index]
        print(f"\nAI INTERVIEWER: {question.question}")
        return {"session": session, "last_action": "asked"}
    return {"session": session, "last_action": "completed"}

async def evaluate_answer_node(state: InterviewState):
    session = state["session"]
    answer = state["last_answer"]
    
    # Only evaluate if there's actually an answer to grade
    if answer.strip():
        question = session.questions[session.current_index].question
        
        # Get Mode Data (Defensive fallback to medium)
        mode_data = INTERVIEW_MODES.get(session.interview_mode, INTERVIEW_MODES.get("medium"))
        
        prompt = EVALUATION_PROMPT.format(
            question=question, 
            answer=answer,
            persona=mode_data["persona"],
            focus=mode_data["focus"],
            rubric=mode_data["rubric"]
        )
        try:
            raw_score_json = await call_ollama_json(prompt)
            
            # --- ROBUST JSON CLEANING ---
            raw_score_json = raw_score_json.replace("```json", "").replace("```", "").strip()
            try:
                import json_repair
                score_data = json_repair.repair_json(raw_score_json, return_objects=True)
            except:
                score_data = json.loads(raw_score_json)

            # Ensure all required fields exist
            score_data["technical"] = score_data.get("technical", 70)
            score_data["communication"] = score_data.get("communication", 70)
            score_data["confidence"] = score_data.get("confidence", 70)
            score_data["overall"] = score_data.get("overall", 70)
            score_data["feedback"] = score_data.get("feedback", "Good explanation.")
            score_data["improvement_tips"] = score_data.get("improvement_tips", [])
            
            # --- FILLER DETECTION ---
            filler_counts = analyze_filler_words(answer)
            score_data["filler_stats"] = filler_counts
            if sum(filler_counts.values()) > 3:
                score_data["improvement_tips"].append(get_filler_coaching_tip(filler_counts))
            
            session.answers.append(answer)
            session.scores.append(score_data)
            print(f"--- SCORE: {score_data.get('overall', 0)}/100 ---")
        except Exception as e:
            print(f"ERROR evaluating answer: {e}")
            session.answers.append(answer)
            session.scores.append({
                "overall": 50, 
                "technical": 50, 
                "communication": 50, 
                "confidence": 50,
                "feedback": f"Could not generate detailed score: {str(e)}",
                "improvement_tips": ["Try to be more concise.", "Ensure technical terms are clear."],
                "filler_stats": {}
            })
        
        # Move to the next question index ONLY after evaluation
        
        # --- FOLLOW-UP LOGIC ---
        mode_data = INTERVIEW_MODES.get(session.interview_mode, INTERVIEW_MODES["medium"])
        
        # If the current question was a MAIN question, initialize follow-ups
        if not session.questions[session.current_index].is_follow_up:
            if session.interview_mode == "easy":
                session.follow_ups_remaining = 0
            elif session.interview_mode == "medium":
                session.follow_ups_remaining = random.randint(1, 2)
            elif session.interview_mode == "hard":
                session.follow_ups_remaining = random.randint(2, 3)
            else:
                session.follow_ups_remaining = 0
            
            if session.follow_ups_remaining > 0:
                print(f"--- BRAIN: Initialized {session.follow_ups_remaining} follow-ups for this topic ---")

        # If we have follow-ups left to ask, generate one
        if session.follow_ups_remaining > 0:
            try:
                print(f"--- BRAIN: Generating Follow-up ({session.follow_ups_remaining} left) ---")
                prompt = FOLLOW_UP_GEN_PROMPT.format(
                    original_question=question,
                    last_answer=answer
                )
                follow_up_text = await call_ollama_text(prompt)
                
                # Create a new Question object for the follow-up
                from models.schemas import Question
                new_q = Question(
                    question=follow_up_text,
                    category="Follow-up Drill Down",
                    difficulty=session.questions[session.current_index].difficulty,
                    follow_up="",
                    is_follow_up=True
                )
                
                # Insert the follow-up into the list right after the current position
                session.questions.insert(session.current_index + 1, new_q)
                session.follow_ups_remaining -= 1
            except Exception as e:
                print(f"--- ERROR: Follow-up generation failed: {str(e)} ---")
                session.follow_ups_remaining = 0 # Stop follow-ups on error
        else:
            print("--- BRAIN: No follow-ups remaining. Moving to next main topic. ---")
        
        session.current_index += 1

    return {"session": session, "last_action": "evaluated"}

def router(state: InterviewState):
    """Decides where to start or continue."""
    if state["last_action"] == "start":
        return "ask_question"
    if state["last_action"] == "asked":
        return "evaluate_answer"
    if state["last_action"] == "evaluated":
        return "ask_question"
    return END

# --- Build the Graph ---
workflow = StateGraph(InterviewState)

workflow.add_node("ask_question", ask_question_node)
workflow.add_node("evaluate_answer", evaluate_answer_node)

workflow.set_conditional_entry_point(
    router,
    {
        "ask_question": "ask_question",
        "evaluate_answer": "evaluate_answer",
        "end": END
    }
)

# After asking, we ALWAYS stop to wait for the user
workflow.add_conditional_edges("ask_question", lambda x: "end", {"end": END})

# IMPORTANT: After evaluating, we automatically move to ask the next question!
workflow.add_edge("evaluate_answer", "ask_question")

interview_app = workflow.compile()
