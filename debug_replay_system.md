# Video Replay System Debugging Guide

## Current Issues Identified

### 1. Event Ordering and Timing
- Events stored in batches but need proper chronological ordering
- Client vs server timestamp inconsistencies
- Potential race conditions in event batching

### 2. Event Application Logic
- Complex cursor positioning logic
- Backspace handling edge cases
- Paste event reconstruction issues

### 3. Code Quality Issues
- Unused functions causing confusion
- Multiple playback implementations
- Inconsistent state management

## Debugging Steps

### Step 1: Verify Event Data Integrity

1. **Check Raw Event Data**
   ```bash
   # Connect to MongoDB and inspect events
   docker exec -it plagiarism_db mongosh -u admin -p password123 --authenticationDatabase admin
   ```
   
   ```javascript
   use plagiarism_db
   
   // Find a session with events
   db.sessions.find().limit(5)
   
   // Check event batches for a specific session
   db.event_batches.find({"session_id": "YOUR_SESSION_ID"}).sort({"batch_timestamp": 1})
   
   // Count total events
   db.event_batches.aggregate([
     {"$match": {"session_id": "YOUR_SESSION_ID"}},
     {"$unwind": "$events"},
     {"$count": "total_events"}
   ])
   ```

2. **Verify Event Timestamps**
   ```javascript
   // Check for timestamp ordering issues
   db.event_batches.aggregate([
     {"$match": {"session_id": "YOUR_SESSION_ID"}},
     {"$unwind": "$events"},
     {"$project": {
       "batch_timestamp": 1,
       "event_timestamp": "$events.timestamp",
       "event_type": "$events.event_type"
     }},
     {"$sort": {"event_timestamp": 1}}
   ])
   ```

### Step 2: Add Debug Logging

Add these debug endpoints to your backend:

```python
# Add to backend/app/routers/events.py

@router.get("/{session_id}/debug")
async def debug_session_events(session_id: str, db=Depends(get_database)):
    """Debug endpoint to analyze event ordering and timing"""
    try:
        # Get all batches with timing info
        batches = []
        async for batch in db.event_batches.find({"session_id": session_id}).sort("batch_timestamp", 1):
            batch_info = {
                "batch_id": str(batch["_id"]),
                "batch_timestamp": batch["batch_timestamp"],
                "event_count": len(batch["events"]),
                "first_event_time": batch["events"][0]["timestamp"] if batch["events"] else None,
                "last_event_time": batch["events"][-1]["timestamp"] if batch["events"] else None
            }
            batches.append(batch_info)
        
        # Get flattened events with gaps
        all_events = []
        async for batch in db.event_batches.find({"session_id": session_id}).sort("batch_timestamp", 1):
            for event in batch["events"]:
                all_events.append({
                    "timestamp": event["timestamp"],
                    "event_type": event["event_type"],
                    "key": event.get("key"),
                    "batch_id": str(batch["_id"])
                })
        
        all_events.sort(key=lambda x: x["timestamp"])
        
        # Calculate timing gaps
        gaps = []
        for i in range(1, len(all_events)):
            prev_time = datetime.fromisoformat(all_events[i-1]["timestamp"].replace('Z', '+00:00'))
            curr_time = datetime.fromisoformat(all_events[i]["timestamp"].replace('Z', '+00:00'))
            gap = (curr_time - prev_time).total_seconds()
            if gap > 5:  # Gaps longer than 5 seconds
                gaps.append({
                    "gap_seconds": gap,
                    "before_event": all_events[i-1],
                    "after_event": all_events[i]
                })
        
        return {
            "session_id": session_id,
            "total_batches": len(batches),
            "total_events": len(all_events),
            "batches": batches,
            "large_gaps": gaps,
            "first_10_events": all_events[:10],
            "last_10_events": all_events[-10:] if len(all_events) > 10 else []
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Debug failed: {str(e)}")
```

### Step 3: Frontend Debug Console

Add debug logging to ReplayViewer.js:

```javascript
// Add this debug function to ReplayViewer.js
const debugEventApplication = (event, index) => {
    console.group(`Event ${index}: ${event.event_type}`);
    console.log('Event data:', event);
    console.log('Current editor position:', editorRef.current?.getPosition());
    console.log('Editor content length:', editorRef.current?.getModel()?.getValue()?.length);
    console.groupEnd();
};

// Modify applyEvent function to include debugging
const applyEvent = (event, index = 0) => {
    if (!editorRef.current) return;
    
    debugEventApplication(event, index);
    
    // ... rest of your existing applyEvent logic
};
```

### Step 4: Test Event Reconstruction

Create a test session with known patterns:

1. **Simple Test Pattern**:
   - Type: "hello world"
   - Delete "world"
   - Paste "universe"
   - Final result should be: "hello universe"

2. **Complex Test Pattern**:
   - Type multi-line code
   - Use backspace across line boundaries
   - Copy/paste code blocks
   - Verify exact reconstruction

### Step 5: Performance Analysis

Check for performance bottlenecks:

```javascript
// Add timing measurements to playback
const playAllEventsAsVideo = () => {
    const startTime = performance.now();
    let eventsProcessed = 0;
    
    // ... existing logic with timing
    
    const processNextEvent = () => {
        const eventStartTime = performance.now();
        
        // Apply event
        applyEvent(currentEvent, currentIndex);
        
        const eventEndTime = performance.now();
        eventsProcessed++;
        
        if (eventEndTime - eventStartTime > 50) {
            console.warn(`Slow event processing: ${eventEndTime - eventStartTime}ms for event ${currentIndex}`);
        }
        
        // ... rest of logic
    };
};
```

## Common Issues and Solutions

### Issue 1: Events Out of Order
**Symptoms**: Replay doesn't match original typing
**Solution**: Ensure proper timestamp sorting and batch ordering

### Issue 2: Cursor Position Drift
**Symptoms**: Cursor ends up in wrong position
**Solution**: Validate cursor positions and add bounds checking

### Issue 3: Missing Events
**Symptoms**: Some keystrokes don't appear in replay
**Solution**: Check event batching logic and network reliability

### Issue 4: Performance Problems
**Symptoms**: Slow or choppy replay
**Solution**: Optimize event application and use requestAnimationFrame

## Next Steps

1. Run the debug endpoint on a problematic session
2. Add console logging to identify where events diverge
3. Test with simple, known patterns first
4. Gradually increase complexity
5. Consider adding event validation and checksums