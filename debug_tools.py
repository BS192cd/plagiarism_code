#!/usr/bin/env python3
"""
Debug tools for video replay system
Run this script to analyze event data and identify issues
"""

import asyncio
import motor.motor_asyncio
from datetime import datetime
import json
import sys

async def analyze_session_events(session_id: str, mongodb_url: str = "mongodb://admin:password123@localhost:27017/plagiarism_db?authSource=admin"):
    """Analyze events for a specific session"""
    
    client = motor.motor_asyncio.AsyncIOMotorClient(mongodb_url)
    db = client.plagiarism_db
    
    try:
        print(f"Analyzing session: {session_id}")
        print("=" * 50)
        
        # Get session info
        session = await db.sessions.find_one({"session_id": session_id})
        if not session:
            print(f"❌ Session {session_id} not found")
            return
        
        print(f"✅ Session found:")
        print(f"   Start time: {session['start_time']}")
        print(f"   End time: {session.get('end_time', 'Still active')}")
        print(f"   Consent: {session['user_consent']}")
        print()
        
        # Get all event batches
        batches = []
        async for batch in db.event_batches.find({"session_id": session_id}).sort("batch_timestamp", 1):
            batches.append(batch)
        
        print(f"📦 Found {len(batches)} event batches")
        
        # Analyze each batch
        total_events = 0
        all_events = []
        
        for i, batch in enumerate(batches):
            events_in_batch = len(batch["events"])
            total_events += events_in_batch
            
            print(f"   Batch {i+1}: {events_in_batch} events at {batch['batch_timestamp']}")
            
            # Add events to master list
            for event in batch["events"]:
                event["batch_index"] = i
                all_events.append(event)
        
        print(f"📊 Total events: {total_events}")
        print()
        
        if not all_events:
            print("❌ No events found in session")
            return
        
        # Sort events by timestamp
        all_events.sort(key=lambda x: x["timestamp"])
        
        # Analyze event types
        event_types = {}
        for event in all_events:
            event_type = event["event_type"]
            event_types[event_type] = event_types.get(event_type, 0) + 1
        
        print("📈 Event type distribution:")
        for event_type, count in event_types.items():
            print(f"   {event_type}: {count}")
        print()
        
        # Check for timing issues
        print("⏰ Timing analysis:")
        
        # Find large gaps
        large_gaps = []
        for i in range(1, len(all_events)):
            prev_time = datetime.fromisoformat(all_events[i-1]["timestamp"].replace('Z', '+00:00'))
            curr_time = datetime.fromisoformat(all_events[i]["timestamp"].replace('Z', '+00:00'))
            gap = (curr_time - prev_time).total_seconds()
            
            if gap > 5:  # Gaps longer than 5 seconds
                large_gaps.append({
                    "gap_seconds": gap,
                    "before_index": i-1,
                    "after_index": i,
                    "before_event": all_events[i-1]["event_type"],
                    "after_event": all_events[i]["event_type"]
                })
        
        if large_gaps:
            print(f"   ⚠️  Found {len(large_gaps)} large timing gaps (>5s):")
            for gap in large_gaps[:5]:  # Show first 5
                print(f"      {gap['gap_seconds']:.1f}s gap between events {gap['before_index']} and {gap['after_index']}")
        else:
            print("   ✅ No large timing gaps found")
        
        # Check for batch ordering issues
        batch_order_issues = []
        for i in range(len(batches) - 1):
            current_batch = batches[i]
            next_batch = batches[i + 1]
            
            if current_batch["events"] and next_batch["events"]:
                last_event_current = current_batch["events"][-1]["timestamp"]
                first_event_next = next_batch["events"][0]["timestamp"]
                
                if last_event_current > first_event_next:
                    batch_order_issues.append({
                        "batch_index": i,
                        "issue": "Last event in batch is newer than first event in next batch"
                    })
        
        if batch_order_issues:
            print(f"   ⚠️  Found {len(batch_order_issues)} batch ordering issues")
        else:
            print("   ✅ Batch ordering looks correct")
        
        print()
        
        # Show first and last few events
        print("🔍 First 5 events:")
        for i, event in enumerate(all_events[:5]):
            print(f"   {i+1}. {event['timestamp']} - {event['event_type']} - {event.get('key', event.get('content', 'N/A'))}")
        
        print()
        print("🔍 Last 5 events:")
        for i, event in enumerate(all_events[-5:]):
            actual_index = len(all_events) - 5 + i + 1
            print(f"   {actual_index}. {event['timestamp']} - {event['event_type']} - {event.get('key', event.get('content', 'N/A'))}")
        
        # Simulate reconstruction
        print()
        print("🎬 Simulating text reconstruction:")
        reconstructed_text = simulate_text_reconstruction(all_events)
        print(f"   Final text length: {len(reconstructed_text)} characters")
        print(f"   Final text preview: {repr(reconstructed_text[:100])}")
        
    except Exception as e:
        print(f"❌ Error analyzing session: {e}")
    finally:
        client.close()

def simulate_text_reconstruction(events):
    """Simulate text reconstruction from events"""
    text = ""
    cursor_pos = 0
    
    for event in events:
        if event["event_type"] == "keydown":
            key = event.get("key", "")
            
            if key == "Backspace":
                if cursor_pos > 0:
                    text = text[:cursor_pos-1] + text[cursor_pos:]
                    cursor_pos -= 1
            elif key == "Enter":
                text = text[:cursor_pos] + "\n" + text[cursor_pos:]
                cursor_pos += 1
            elif len(key) == 1:  # Regular character
                text = text[:cursor_pos] + key + text[cursor_pos:]
                cursor_pos += 1
        
        elif event["event_type"] == "paste":
            content = event.get("content", "")
            text = text[:cursor_pos] + content + text[cursor_pos:]
            cursor_pos += len(content)
    
    return text

async def list_sessions(mongodb_url: str = "mongodb://admin:password123@localhost:27017/plagiarism_db?authSource=admin"):
    """List all available sessions"""
    
    client = motor.motor_asyncio.AsyncIOMotorClient(mongodb_url)
    db = client.plagiarism_db
    
    try:
        print("Available sessions:")
        print("=" * 50)
        
        sessions = []
        async for session in db.sessions.find().sort("start_time", -1):
            # Count events
            event_count = 0
            async for batch in db.event_batches.find({"session_id": session["session_id"]}):
                event_count += len(batch.get("events", []))
            
            sessions.append({
                "session_id": session["session_id"],
                "start_time": session["start_time"],
                "end_time": session.get("end_time"),
                "consent": session["user_consent"],
                "event_count": event_count
            })
        
        if not sessions:
            print("No sessions found")
            return
        
        for i, session in enumerate(sessions):
            status = "✅ Completed" if session["end_time"] else "🔄 Active"
            print(f"{i+1}. {session['session_id'][:8]}... - {status}")
            print(f"   Started: {session['start_time']}")
            print(f"   Events: {session['event_count']}")
            print(f"   Consent: {'✅' if session['consent'] else '❌'}")
            print()
        
    except Exception as e:
        print(f"❌ Error listing sessions: {e}")
    finally:
        client.close()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python debug_tools.py list                    # List all sessions")
        print("  python debug_tools.py analyze <session_id>    # Analyze specific session")
        sys.exit(1)
    
    command = sys.argv[1]
    
    if command == "list":
        asyncio.run(list_sessions())
    elif command == "analyze" and len(sys.argv) > 2:
        session_id = sys.argv[2]
        asyncio.run(analyze_session_events(session_id))
    else:
        print("Invalid command. Use 'list' or 'analyze <session_id>'")