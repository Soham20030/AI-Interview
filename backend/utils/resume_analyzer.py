from core.llm import call_ollama_json
import json

RESUME_ANALYSIS_PROMPT = """
You are a Senior Technical Recruiter at a FAANG company. 
Evaluate the following parsed resume profile.

PROFILE:
{profile_json}

Provide a harsh but constructive critique. Return ONLY a JSON object:
{{
    "resume_score": int,        // 0-100 score
    "ats_compatibility": int,    // 0-100 score
    "impact_score": int,         // 0-100 (based on metrics/numbers)
    "strengths": ["string"],     // Top 3 strengths
    "weaknesses": ["string"],    // Top 3 weaknesses
    "quick_fixes": ["string"],   // 3 actionable things to change right now
    "missing_keywords": ["string"] // Keywords relevant to the target role that are missing
}}

CRITICAL:
- Be strict. Most resumes are a 60-70. Only world-class resumes are 90+.
- Focus on quantifiable metrics. If they don't have numbers (%, $, time saved), the impact_score MUST be low.
- Ensure the JSON is valid.
"""

async def analyze_resume(profile_json: str):
    """
    Calls the local LLM to perform a deep analysis of the parsed resume.
    """
    prompt = RESUME_ANALYSIS_PROMPT.format(profile_json=profile_json)
    try:
        raw_json = await call_ollama_json(prompt)
        # Robust JSON cleaning
        raw_json = raw_json.replace("```json", "").replace("```", "").strip()
        start_idx = raw_json.find('{')
        end_idx = raw_json.rfind('}')
        if start_idx != -1 and end_idx != -1:
            raw_json = raw_json[start_idx:end_idx+1]
            
        import json_repair
        return json_repair.loads(raw_json)
    except Exception as e:
        return {
            "resume_score": 0,
            "error": f"Analysis failed: {str(e)}"
        }
