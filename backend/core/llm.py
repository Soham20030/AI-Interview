import httpx
from langchain_community.llms import Ollama
from core.config import settings

# --- METHOD A: Direct HTTPX (Used for Structured Data Extraction) ---
# This is the most reliable way to force Ollama to return valid JSON.
async def call_ollama_json(prompt: str, retries: int = 2) -> str:
    """
    Sends a prompt to the local Ollama API.
    Retries automatically on empty or failed responses.
    """
    url = f"{settings.OLLAMA_BASE_URL}/api/generate"
    
    for attempt in range(retries + 1):
        async with httpx.AsyncClient(timeout=180.0) as client:
            try:
                print(f"--- LLM: Calling Ollama ({settings.OLLAMA_MODEL}), attempt {attempt + 1} ---")
                response = await client.post(
                    url,
                    json={
                        "model": settings.OLLAMA_MODEL,
                        "prompt": prompt,
                        "stream": False
                    }
                )
                response.raise_for_status()
                result = response.json().get("response", "")
                
                if not result or not result.strip():
                    print(f"--- LLM WARNING: Empty response from Ollama on attempt {attempt + 1} ---")
                    if attempt < retries:
                        continue  # Retry
                    raise ValueError("Ollama returned an empty response after all retries.")
                
                print("--- LLM: Response Received ---")
                return result
                
            except Exception as e:
                print(f"--- LLM ERROR (attempt {attempt + 1}): {type(e).__name__}: {str(e)} ---")
                if hasattr(e, 'response') and e.response is not None:
                    print(f"--- LLM RESPONSE BODY: {e.response.text} ---")
                if attempt < retries:
                    print("--- LLM: Retrying... ---")
                    continue
                raise e

async def call_ollama_text(prompt: str):
    """
    Sends a prompt to the local Ollama API and returns the raw text response.
    """
    url = f"{settings.OLLAMA_BASE_URL}/api/generate"
    async with httpx.AsyncClient(timeout=180.0) as client:
        try:
            print(f"--- LLM: Calling Ollama (Text Mode) ---")
            response = await client.post(
                url,
                json={
                    "model": settings.OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False
                }
            )
            response.raise_for_status()
            return response.json()["response"].strip()
        except Exception as e:
            print(f"--- LLM ERROR: {str(e)} ---")
            raise e


# --- METHOD B: LangChain (Used for Conversation Flow) ---
# This will be used in Week 2 for LangGraph-based interview state management.
def get_langchain_ollama():
    """
    Returns a LangChain-compatible Ollama object.
    """
    return Ollama(
        base_url=settings.OLLAMA_BASE_URL,
        model=settings.OLLAMA_MODEL
    )
