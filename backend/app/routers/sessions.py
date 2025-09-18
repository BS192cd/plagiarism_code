from fastapi import APIRouter, HTTPException, Depends
from app.database import get_database
from app.models import Session
from datetime import datetime
import uuid

router = APIRouter()


@router.get("/list")
async def list_sessions(db=Depends(get_database)):
    """Get list of all sessions for replay selection"""
    try:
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


@router.post("", response_model=dict)
async def create_session(request: dict, db=Depends(get_database)):
    """Create a new session with user consent"""
    consent = request.get("consent", False)
    session_id = str(uuid.uuid4())
    
    session = Session(
        session_id=session_id,
        user_consent=consent,
        start_time=datetime.utcnow()
    )
    
    try:
        result = await db.sessions.insert_one(session.model_dump())
        return {
            "session_id": session_id,
            "consent": consent,
            "message": "Session created successfully"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create session: {str(e)}")


@router.get("/{session_id}")
async def get_session(session_id: str, db=Depends(get_database)):
    """Get session details"""
    session = await db.sessions.find_one({"session_id": session_id})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Convert ObjectId to string for JSON serialization
    session["_id"] = str(session["_id"])
    return session


@router.put("/{session_id}/end")
async def end_session(session_id: str, db=Depends(get_database)):
    """End a session"""
    result = await db.sessions.update_one(
        {"session_id": session_id},
        {"$set": {"end_time": datetime.utcnow()}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Session not found")
    
    return {"message": "Session ended successfully"}