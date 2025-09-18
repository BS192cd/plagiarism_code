#!/usr/bin/env python3
"""
Test script for video replay system
Creates test sessions with known patterns to verify replay accuracy
"""

import asyncio
import aiohttp
import json
from datetime import datetime, timedelta
import uuid

API_BASE_URL = "http://localhost:8000/api/v1"

class ReplayTester:
    def __init__(self, api_base_url=API_BASE_URL):
        self.api_base_url = api_base_url
        self.session = None
    
    async def __aenter__(self):
        self.session = aiohttp.ClientSession()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()
    
    async def create_session(self):
        """Create a new test session"""
        async with self.session.post(f"{self.api_base_url}/sessions", 
                                   json={"consent": True}) as response:
            if response.status == 200:
                data = await response.json()
                return data["session_id"]
            else:
                raise Exception(f"Failed to create session: {response.status}")
    
    async def send_events(self, session_id, events):
        """Send a batch of events"""
        payload = {
            "session_id": session_id,
            "events": events,
            "batch_timestamp": datetime.utcnow().isoformat() + "Z"
        }
        
        async with self.session.post(f"{self.api_base_url}/events/batch", 
                                   json=payload) as response:
            if response.status != 200:
                raise Exception(f"Failed to send events: {response.status}")
            return await response.json()
    
    async def get_replay_data(self, session_id):
        """Get replay data for a session"""
        async with self.session.get(f"{self.api_base_url}/events/{session_id}/replay") as response:
            if response.status == 200:
                return await response.json()
            else:
                raise Exception(f"Failed to get replay data: {response.status}")
    
    def create_keystroke_event(self, key, timestamp_offset_ms=0):
        """Create a keystroke event"""
        base_time = datetime.utcnow() + timedelta(milliseconds=timestamp_offset_ms)
        return {
            "timestamp": base_time.isoformat() + "Z",
            "event_type": "keydown",
            "key": key,
            "cursor_position": {"line": 1, "column": 1}
        }
    
    def create_paste_event(self, content, timestamp_offset_ms=0):
        """Create a paste event"""
        base_time = datetime.utcnow() + timedelta(milliseconds=timestamp_offset_ms)
        return {
            "timestamp": base_time.isoformat() + "Z",
            "event_type": "paste",
            "content": content,
            "cursor_position": {"line": 1, "column": 1}
        }
    
    async def test_simple_typing(self):
        """Test 1: Simple typing pattern"""
        print("🧪 Test 1: Simple typing pattern")
        
        session_id = await self.create_session()
        print(f"   Created session: {session_id[:8]}...")
        
        # Create events for typing "hello world"
        text = "hello world"
        events = []
        
        for i, char in enumerate(text):
            events.append(self.create_keystroke_event(char, i * 100))
        
        await self.send_events(session_id, events)
        print(f"   Sent {len(events)} events")
        
        # Verify replay data
        replay_data = await self.get_replay_data(session_id)
        print(f"   Retrieved {replay_data['total_events']} events for replay")
        
        # Simulate reconstruction
        reconstructed = self.simulate_reconstruction(replay_data['events'])
        expected = text
        
        if reconstructed == expected:
            print(f"   ✅ SUCCESS: '{reconstructed}' matches expected '{expected}'")
        else:
            print(f"   ❌ FAILED: '{reconstructed}' != '{expected}'")
        
        return session_id, reconstructed == expected
    
    async def test_backspace_editing(self):
        """Test 2: Typing with backspace corrections"""
        print("🧪 Test 2: Backspace editing")
        
        session_id = await self.create_session()
        print(f"   Created session: {session_id[:8]}...")
        
        events = []
        timestamp = 0
        
        # Type "hello wrold" (with typo)
        for char in "hello wrold":
            events.append(self.create_keystroke_event(char, timestamp))
            timestamp += 100
        
        # Backspace 3 times to delete "old"
        for _ in range(3):
            events.append(self.create_keystroke_event("Backspace", timestamp))
            timestamp += 100
        
        # Type "orld" correctly
        for char in "orld":
            events.append(self.create_keystroke_event(char, timestamp))
            timestamp += 100
        
        await self.send_events(session_id, events)
        print(f"   Sent {len(events)} events")
        
        replay_data = await self.get_replay_data(session_id)
        reconstructed = self.simulate_reconstruction(replay_data['events'])
        expected = "hello world"
        
        if reconstructed == expected:
            print(f"   ✅ SUCCESS: '{reconstructed}' matches expected '{expected}'")
        else:
            print(f"   ❌ FAILED: '{reconstructed}' != '{expected}'")
        
        return session_id, reconstructed == expected
    
    async def test_paste_operation(self):
        """Test 3: Paste operation"""
        print("🧪 Test 3: Paste operation")
        
        session_id = await self.create_session()
        print(f"   Created session: {session_id[:8]}...")
        
        events = []
        timestamp = 0
        
        # Type "Hello "
        for char in "Hello ":
            events.append(self.create_keystroke_event(char, timestamp))
            timestamp += 100
        
        # Paste "beautiful world"
        events.append(self.create_paste_event("beautiful world", timestamp))
        timestamp += 100
        
        # Type "!"
        events.append(self.create_keystroke_event("!", timestamp))
        
        await self.send_events(session_id, events)
        print(f"   Sent {len(events)} events")
        
        replay_data = await self.get_replay_data(session_id)
        reconstructed = self.simulate_reconstruction(replay_data['events'])
        expected = "Hello beautiful world!"
        
        if reconstructed == expected:
            print(f"   ✅ SUCCESS: '{reconstructed}' matches expected '{expected}'")
        else:
            print(f"   ❌ FAILED: '{reconstructed}' != '{expected}'")
        
        return session_id, reconstructed == expected
    
    async def test_multiline_code(self):
        """Test 4: Multi-line code with Enter keys"""
        print("🧪 Test 4: Multi-line code")
        
        session_id = await self.create_session()
        print(f"   Created session: {session_id[:8]}...")
        
        events = []
        timestamp = 0
        
        # Type a simple function
        code_lines = [
            "function test() {",
            "  return 42;",
            "}"
        ]
        
        for i, line in enumerate(code_lines):
            # Type the line
            for char in line:
                events.append(self.create_keystroke_event(char, timestamp))
                timestamp += 50
            
            # Add Enter key (except for last line)
            if i < len(code_lines) - 1:
                events.append(self.create_keystroke_event("Enter", timestamp))
                timestamp += 100
        
        await self.send_events(session_id, events)
        print(f"   Sent {len(events)} events")
        
        replay_data = await self.get_replay_data(session_id)
        reconstructed = self.simulate_reconstruction(replay_data['events'])
        expected = "\n".join(code_lines)
        
        if reconstructed == expected:
            print(f"   ✅ SUCCESS: Multi-line code reconstructed correctly")
        else:
            print(f"   ❌ FAILED: Multi-line reconstruction failed")
            print(f"      Expected: {repr(expected)}")
            print(f"      Got:      {repr(reconstructed)}")
        
        return session_id, reconstructed == expected
    
    async def test_timing_gaps(self):
        """Test 5: Events with large timing gaps"""
        print("🧪 Test 5: Timing gaps")
        
        session_id = await self.create_session()
        print(f"   Created session: {session_id[:8]}...")
        
        events = []
        
        # Type "hello" quickly
        for i, char in enumerate("hello"):
            events.append(self.create_keystroke_event(char, i * 100))
        
        # Long pause (10 seconds)
        # Type " world" after the pause
        for i, char in enumerate(" world"):
            events.append(self.create_keystroke_event(char, 10000 + i * 100))
        
        await self.send_events(session_id, events)
        print(f"   Sent {len(events)} events with 10s gap")
        
        replay_data = await self.get_replay_data(session_id)
        
        # Check timing
        events_sorted = sorted(replay_data['events'], key=lambda x: x['timestamp'])
        if len(events_sorted) >= 6:
            time1 = datetime.fromisoformat(events_sorted[4]['timestamp'].replace('Z', '+00:00'))
            time2 = datetime.fromisoformat(events_sorted[5]['timestamp'].replace('Z', '+00:00'))
            gap = (time2 - time1).total_seconds()
            
            if gap >= 9:  # Allow some tolerance
                print(f"   ✅ SUCCESS: Timing gap preserved ({gap:.1f}s)")
            else:
                print(f"   ❌ FAILED: Timing gap not preserved ({gap:.1f}s)")
        
        reconstructed = self.simulate_reconstruction(replay_data['events'])
        expected = "hello world"
        
        return session_id, reconstructed == expected
    
    def simulate_reconstruction(self, events):
        """Simulate text reconstruction from events (simplified)"""
        text = ""
        
        for event in events:
            if event["event_type"] == "keydown":
                key = event.get("key", "")
                
                if key == "Backspace":
                    if len(text) > 0:
                        text = text[:-1]
                elif key == "Enter":
                    text += "\n"
                elif len(key) == 1:  # Regular character
                    text += key
                elif key == "Space":
                    text += " "
            
            elif event["event_type"] == "paste":
                content = event.get("content", "")
                text += content
        
        return text
    
    async def run_all_tests(self):
        """Run all tests"""
        print("🚀 Starting replay system tests")
        print("=" * 50)
        
        tests = [
            self.test_simple_typing,
            self.test_backspace_editing,
            self.test_paste_operation,
            self.test_multiline_code,
            self.test_timing_gaps
        ]
        
        results = []
        
        for test in tests:
            try:
                session_id, success = await test()
                results.append((test.__name__, session_id, success))
                print()
            except Exception as e:
                print(f"   ❌ ERROR: {e}")
                results.append((test.__name__, None, False))
                print()
        
        # Summary
        print("📊 Test Results Summary")
        print("=" * 50)
        
        passed = sum(1 for _, _, success in results if success)
        total = len(results)
        
        for test_name, session_id, success in results:
            status = "✅ PASS" if success else "❌ FAIL"
            session_info = f"({session_id[:8]}...)" if session_id else "(no session)"
            print(f"{status} {test_name} {session_info}")
        
        print()
        print(f"Overall: {passed}/{total} tests passed ({passed/total*100:.1f}%)")
        
        if passed == total:
            print("🎉 All tests passed! Your replay system is working correctly.")
        else:
            print("⚠️  Some tests failed. Check the debug output above.")
        
        return results

async def main():
    """Main test runner"""
    try:
        async with ReplayTester() as tester:
            await tester.run_all_tests()
    except Exception as e:
        print(f"❌ Test runner failed: {e}")
        print("Make sure your backend is running on http://localhost:8000")

if __name__ == "__main__":
    asyncio.run(main())