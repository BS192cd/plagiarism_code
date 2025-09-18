from fastapi import APIRouter, HTTPException, Depends
from app.database import get_database
from app.models import EventBatch, StoredEventBatch
from typing import List
from datetime import datetime

router = APIRouter()


@router.post("/batch")
async def store_event_batch(batch: EventBatch, db=Depends(get_database)):
    """Store a batch of keystroke events"""
    try:
        # Verify session exists
        session = await db.sessions.find_one({"session_id": batch.session_id})
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        
        if not session.get("user_consent", False):
            raise HTTPException(status_code=403, detail="User consent required")
        
        # Store the event batch
        stored_batch = StoredEventBatch(**batch.model_dump())
        result = await db.event_batches.insert_one(stored_batch.model_dump())
        
        return {
            "message": "Event batch stored successfully",
            "batch_id": str(result.inserted_id),
            "events_count": len(batch.events)
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to store events: {str(e)}")



@router.get("/{session_id}")
async def get_session_events(session_id: str, db=Depends(get_database)):
    """Get all events for a session"""
    try:
        events = []
        async for batch in db.event_batches.find({"session_id": session_id}):
            batch["_id"] = str(batch["_id"])
            events.append(batch)
        
        return {
            "session_id": session_id,
            "batches": events,
            "total_batches": len(events)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to retrieve events: {str(e)}")


@router.get("/{session_id}/stats")
async def get_session_stats(session_id: str, db=Depends(get_database)):
    """Get statistics for a session"""
    try:
        pipeline = [
            {"$match": {"session_id": session_id}},
            {"$unwind": "$events"},
            {"$group": {
                "_id": "$events.event_type",
                "count": {"$sum": 1}
            }}
        ]
        
        stats = {}
        async for result in db.event_batches.aggregate(pipeline):
            stats[result["_id"]] = result["count"]
        
        return {
            "session_id": session_id,
            "event_stats": stats,
            "total_events": sum(stats.values())
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get stats: {str(e)}")


@router.get("/{session_id}/replay")
async def get_session_replay_data(session_id: str, db=Depends(get_database)):
    """Get all events for a session formatted for replay"""
    try:
        # Get session info
        session = await db.sessions.find_one({"session_id": session_id})
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        
        # Get all event batches and flatten events
        all_events = []
        async for batch in db.event_batches.find({"session_id": session_id}).sort("batch_timestamp", 1):
            for event in batch["events"]:
                all_events.append(event)
        
        # Sort events by timestamp
        all_events.sort(key=lambda x: x["timestamp"])
        
        return {
            "session_id": session_id,
            "session_info": {
                "start_time": session["start_time"],
                "end_time": session.get("end_time"),
                "user_consent": session["user_consent"]
            },
            "events": all_events,
            "total_events": len(all_events)
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get replay data: {str(e)}")


@router.get("/{session_id}/debug")
async def debug_session_events(session_id: str, db=Depends(get_database)):
    """Debug endpoint to analyze event ordering and timing"""
    try:
        # Get session info
        session = await db.sessions.find_one({"session_id": session_id})
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        
        # Get flattened events
        all_events = []
        batch_count = 0
        async for batch in db.event_batches.find({"session_id": session_id}).sort("batch_timestamp", 1):
            batch_count += 1
            for event in batch["events"]:
                all_events.append({
                    "timestamp": str(event["timestamp"]),
                    "event_type": event["event_type"],
                    "key": event.get("key"),
                    "batch_index": batch_count
                })
        
        # Sort events by timestamp (as strings for now)
        all_events.sort(key=lambda x: x["timestamp"])
        
        # Analyze key types
        key_types = {}
        event_types = {}
        for event in all_events:
            key = event.get("key", "unknown")
            event_type = event.get("event_type", "unknown")
            key_types[key] = key_types.get(key, 0) + 1
            event_types[event_type] = event_types.get(event_type, 0) + 1
        
        return {
            "session_id": session_id,
            "total_batches": batch_count,
            "total_events": len(all_events),
            "key_distribution": key_types,
            "event_type_distribution": event_types,
            "first_10_events": all_events[:10],
            "last_10_events": all_events[-10:] if len(all_events) > 10 else []
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Debug failed: {str(e)}")
