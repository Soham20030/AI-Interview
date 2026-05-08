from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from api.routes import router as api_router
from core.database import init_db
from contextlib import asynccontextmanager
import uvicorn

@asynccontextmanager
async def lifespan(app: FastAPI):
    # This block executes when the FastAPI server starts
    print("--- SYSTEM: Initializing Database ---")
    await init_db()
    yield
    # This block executes when the server is shutting down
    print("--- SYSTEM: Shutting Down ---")

# Create the main FastAPI application instance
app = FastAPI(title="AI Interview System", lifespan=lifespan)

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all origins for local dev
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register the API routes from the /api folder
# All routes will start with the prefix /api/v1
app.include_router(api_router, prefix="/api/v1")

# Mount the static directory so the frontend can access generated audio files
app.mount("/static", StaticFiles(directory="backend/static"), name="static")

@app.get("/ping")
async def ping():
    """
    Health check endpoint to verify the server is running.
    """
    return {"status": "ok", "message": "AI Interview System is running"}

if __name__ == "__main__":
    # Start the Uvicorn server
    # reload=True: Auto-restarts the server when code changes are detected
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
