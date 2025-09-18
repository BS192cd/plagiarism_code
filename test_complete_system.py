#!/usr/bin/env python3
"""
Complete system test - creates a test session and verifies replay
"""

import asyncio
import aiohttp
import json
from datetime import datetime, timedelta

API_BASE_URL = "http://localhost:8000/api/v1"

async def test_complete_system():
    """Test the complete system end-to-end"""
    
    print("🚀 Complete System Test")
    print("=" * 50)
    
    async with aiohttp.ClientSession() as session:
        
        # Step 1: Create a new session
        print("1️⃣  Creating test session...")
        async with session.post(f"{API_BASE_URL}/sessions", 
                               json={"consent": True}) as response:
            if response.status == 200:
                data = await response.json()
                session_id = data["session_id"]
                print(f"   ✅ Created session: {session_id[:8]}...")
            else:
                print(f"   ❌ Failed to create session: {response.status}")
                return False
        
        # Step 2: Send test events
        print("2️⃣  Sending test events...")
        
        # Create a simple test pattern: "hello world"
        events = []
        base_time = datetime.utcnow()
        
        # Type "hello"
        for i, char in enumerate("hello"):
            events.append({
                "timestamp": (base_time + timedelta(milliseconds=i*100)).isoformat() + "Z",
                "event_type": "keydown",
                "key": f"Key{char.upper()}",
                "cursor_position": {"line": 1, "column": i+1}
            })
        
        # Add space
        events.append({
            "timestamp": (base_time + timedelta(milliseconds=500)).isoformat() + "Z",
            "event_type": "keydown",
            "key": "Space",
            "cursor_position": {"line": 1, "column": 6}
        })
        
        # Type "world"
        for i, char in enumerate("world"):
            events.append({
                "timestamp": (base_time + timedelta(milliseconds=600+i*100)).isoformat() + "Z",
                "event_type": "keydown",
                "key": f"Key{char.upper()}",
                "cursor_position": {"line": 1, "column": 7+i}
            })
        
        # Send the events
        payload = {
            "session_id": session_id,
            "events": events,
            "batch_timestamp": datetime.utcnow().isoformat() + "Z"
        }
        
        async with session.post(f"{API_BASE_URL}/events/batch", 
                               json=payload) as response:
            if response.status == 200:
                result = await response.json()
                print(f"   ✅ Sent {result['events_count']} events")
            else:
                print(f"   ❌ Failed to send events: {response.status}")
                return False
        
        # Step 3: Retrieve replay data
        print("3️⃣  Retrieving replay data...")
        
        async with session.get(f"{API_BASE_URL}/events/{session_id}/replay") as response:
            if response.status == 200:
                replay_data = await response.json()
                print(f"   ✅ Retrieved {replay_data['total_events']} events for replay")
            else:
                print(f"   ❌ Failed to get replay data: {response.status}")
                return False
        
        # Step 4: Simulate replay reconstruction
        print("4️⃣  Simulating replay reconstruction...")
        
        def map_key_to_character(key):
            if key and key.startswith('Key'):
                return key[3:].lower()
            special_keys = {
                'Space': ' ',
                'Enter': '\n',
                'Tab': '\t',
            }
            return special_keys.get(key)
        
        reconstructed_text = ""
        
        for event in replay_data['events']:
            if event['event_type'] == 'keydown':
                key = event['key']
                if key == 'Backspace':
                    if reconstructed_text:
                        reconstructed_text = reconstructed_text[:-1]
                else:
                    char = map_key_to_character(key)
                    if char:
                        reconstructed_text += char
        
        expected_text = "hello world"
        
        if reconstructed_text == expected_text:
            print(f"   ✅ Reconstruction successful: '{reconstructed_text}'")
        else:
            print(f"   ❌ Reconstruction failed:")
            print(f"      Expected: '{expected_text}'")
            print(f"      Got:      '{reconstructed_text}'")
            return False
        
        # Step 5: Test with existing session
        print("5️⃣  Testing with existing session...")
        
        existing_session = "cd3fe00d-1257-4045-b1b7-4c5a5be74e9e"
        
        async with session.get(f"{API_BASE_URL}/events/{existing_session}/replay") as response:
            if response.status == 200:
                existing_data = await response.json()
                print(f"   ✅ Retrieved {existing_data['total_events']} events from existing session")
                
                # Show first few events
                print("   📋 First 5 events:")
                for i, event in enumerate(existing_data['events'][:5]):
                    key = event.get('key', 'N/A')
                    event_type = event.get('event_type', 'N/A')
                    print(f"      {i+1}. {event_type} - {key}")
                
            else:
                print(f"   ⚠️  Could not retrieve existing session: {response.status}")
        
        print()
        print("🎉 Complete system test passed!")
        print()
        print("📋 Summary:")
        print(f"   • Test session created: {session_id[:8]}...")
        print(f"   • Events sent and retrieved successfully")
        print(f"   • Text reconstruction working correctly")
        print(f"   • Ready for frontend testing")
        print()
        print("🌐 Next steps:")
        print("   1. Open http://localhost:3000 in your browser")
        print("   2. Click 'View Replay' button")
        print("   3. Select a session to replay")
        print("   4. Test the video playback functionality")
        
        return True

if __name__ == "__main__":
    try:
        result = asyncio.run(test_complete_system())
        if result:
            print("\n✅ All tests passed! System is ready for use.")
        else:
            print("\n❌ Some tests failed. Check the output above.")
    except Exception as e:
        print(f"\n💥 Test failed with error: {e}")
        print("Make sure your backend is running on http://localhost:8000")