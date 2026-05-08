from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    """
    Application settings managed by Pydantic. 
    Values can be overridden by Environment Variables or a .env file.
    """
    
    # The base URL where your local Ollama instance is running
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    
    # The specific model name you want to use (e.g., mistral, llama3, phi3)
    OLLAMA_MODEL: str = "phi3:mini"

    
    class Config:
        # Tells Pydantic to look for a file named ".env" to load settings from
        env_file = ".env"

# Create a single instance of settings to be used across the entire application
settings = Settings()
