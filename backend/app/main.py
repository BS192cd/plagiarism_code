from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import os

from app.database import connect_to_mongo, close_mongo_connection
from app.routers import events, sessions


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await connect_to_mongo()
    yield
    # Shutdown
    await close_mongo_connection()


app = FastAPI(
    title="Plagiarism Detection API",
    description="API for capturing and analyzing coding behavior",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(events.router, prefix="/api/v1/events", tags=["events"])
app.include_router(sessions.router, prefix="/api/v1/sessions", tags=["sessions"])

# Import and include video router
from app.routers import videos
app.include_router(videos.router, prefix="/api/v1/videos", tags=["videos"])


@app.get("/")
async def root():
    return {"message": "Plagiarism Detection API is running"}


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/api/v1/all-sessions")
async def get_all_sessions():
    """Get list of all sessions for replay selection"""
    from app.database import get_database
    
    try:
        db = await get_database()
        sessions = []
        async for session in db.sessions.find().sort("start_time", -1):
            # Get event count for each session
            event_count = 0
            async for batch in db.event_batches.find({"session_id": session["session_id"]}):
                event_count += len(batch.get("events", []))
            
            sessions.append({
                "session_id": session["session_id"],
                "start_time": session["start_time"],
                "end_time": session.get("end_time"),
                "user_consent": session["user_consent"],
                "event_count": event_count
            })
        
        return {"sessions": sessions}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list sessions: {str(e)}")





