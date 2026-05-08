import aiosqlite
import json
import os
from typing import Optional
from models.session import InterviewSession

# Ensure the database is always saved in the project root, regardless of where we start the server
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DB_PATH = os.path.join(BASE_DIR, "interview_system.db")

async def init_db():
    """
    Creates the 'sessions' table if it doesn't exist.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                data TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS resume_analyses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT,  -- Used to link analysis to a specific user/profile
                data TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.commit()

async def save_session(session: InterviewSession):
    """
    Serializes the InterviewSession object to JSON and saves/updates it in SQLite.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        session_json = session.model_dump_json()
        await db.execute(
            "INSERT OR REPLACE INTO sessions (session_id, data) VALUES (?, ?)",
            (session.session_id, session_json)
        )
        await db.commit()

async def get_session(session_id: str) -> Optional[InterviewSession]:
    """
    Retrieves a session from the database.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT data FROM sessions WHERE session_id = ?", (session_id,)) as cursor:
            row = await cursor.fetchone()
            if row:
                return InterviewSession.model_validate_json(row[0])
    return None

async def save_resume_analysis(email: str, analysis_data: dict):
    """
    Saves a resume analysis report to the database.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO resume_analyses (email, data) VALUES (?, ?)",
            (email, json.dumps(analysis_data))
        )
        await db.commit()

async def get_latest_resume_analysis(email: str) -> Optional[dict]:
    """
    Retrieves the most recent resume analysis for a given email.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT data FROM resume_analyses WHERE email = ? ORDER BY created_at DESC LIMIT 1",
            (email,)
        ) as cursor:
            row = await cursor.fetchone()
            if row:
                return json.loads(row[0])
    return None

async def delete_session(session_id: str) -> bool:
    """
    Deletes a specific session from the database.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,)) as cursor:
            await db.commit()
            return cursor.rowcount > 0
