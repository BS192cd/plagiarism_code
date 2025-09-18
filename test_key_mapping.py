#!/usr/bin/env python3
"""
Test the key mapping functionality
"""

def test_key_mapping():
    """Test the JavaScript key mapping logic in Python"""
    
    def map_key_to_character(key):
        """Python version of the key mapping function"""
        
        # Handle regular letter keys (KeyA -> 'a', KeyB -> 'b', etc.)
        if key and key.startswith('Key'):
            letter = key[3:].lower()  # Remove 'Key' prefix
            return letter
        
        # Handle digit keys
        if key and key.startswith('Digit'):
            digit = key[5:]  # Remove 'Digit' prefix
            return digit
        
        # Handle special keys
        special_keys = {
            'Space': ' ',
            'Enter': '\n',
            'Tab': '\t',
            'Semicolon': ';',
            'Equal': '=',
            'Comma': ',',
            'Period': '.',
            'Slash': '/',
            'Backslash': '\\',
            'BracketLeft': '[',
            'BracketRight': ']',
            'Quote': "'",
            'Backquote': '`',
            'Minus': '-'
        }
        
        return special_keys.get(key)
    
    # Test cases from the actual session data
    test_cases = [
        ('KeyF', 'f'),
        ('KeyY', 'y'),
        ('KeyU', 'u'),
        ('KeyN', 'n'),
        ('KeyC', 'c'),
        ('KeyT', 't'),
        ('KeyI', 'i'),
        ('KeyO', 'o'),
        ('Space', ' '),
        ('Enter', '\n'),
        ('Semicolon', ';'),
        ('Equal', '='),
        ('Digit1', '1'),
        ('Digit9', '9'),
        ('BracketLeft', '['),
        ('Minus', '-'),
    ]
    
    print("🧪 Testing Key Mapping Function")
    print("=" * 40)
    
    all_passed = True
    
    for key, expected in test_cases:
        result = map_key_to_character(key)
        if result == expected:
            print(f"✅ {key:12} -> '{result}' (expected '{expected}')")
        else:
            print(f"❌ {key:12} -> '{result}' (expected '{expected}')")
            all_passed = False
    
    print()
    if all_passed:
        print("🎉 All key mapping tests passed!")
    else:
        print("⚠️  Some key mapping tests failed!")
    
    return all_passed

def simulate_session_reconstruction():
    """Simulate reconstructing the session text"""
    
    # Sample events from the session (simplified)
    events = [
        {'event_type': 'keydown', 'key': 'Enter'},
        {'event_type': 'keyup', 'key': 'Enter'},  # Should be ignored
        {'event_type': 'keydown', 'key': 'Enter'},
        {'event_type': 'keyup', 'key': 'Enter'},  # Should be ignored
        {'event_type': 'keydown', 'key': 'KeyF'},
        {'event_type': 'keyup', 'key': 'KeyF'},   # Should be ignored
        {'event_type': 'keydown', 'key': 'KeyY'},
        {'event_type': 'keyup', 'key': 'KeyY'},   # Should be ignored
        {'event_type': 'keydown', 'key': 'Backspace'},
        {'event_type': 'keyup', 'key': 'Backspace'}, # Should be ignored
        {'event_type': 'keydown', 'key': 'KeyU'},
        {'event_type': 'keydown', 'key': 'KeyN'},
        {'event_type': 'keydown', 'key': 'KeyC'},
        {'event_type': 'keydown', 'key': 'KeyT'},
        {'event_type': 'keydown', 'key': 'KeyI'},
        {'event_type': 'keydown', 'key': 'KeyO'},
        {'event_type': 'keydown', 'key': 'KeyN'},
        {'event_type': 'keydown', 'key': 'Space'},
    ]
    
    def map_key_to_character(key):
        if key and key.startswith('Key'):
            return key[3:].lower()
        special_keys = {
            'Space': ' ',
            'Enter': '\n',
            'Tab': '\t',
            'Semicolon': ';',
            'Equal': '=',
        }
        return special_keys.get(key)
    
    print("🎬 Simulating Session Reconstruction")
    print("=" * 40)
    
    text = ""
    
    for i, event in enumerate(events):
        # Skip keyup events
        if event['event_type'] == 'keyup':
            print(f"   {i+1:2d}. SKIP keyup {event['key']}")
            continue
        
        key = event['key']
        
        if key == 'Backspace':
            if text:
                text = text[:-1]
            print(f"   {i+1:2d}. Backspace -> '{text}'")
        else:
            char = map_key_to_character(key)
            if char:
                text += char
                print(f"   {i+1:2d}. {key:12} -> '{char}' -> '{text}'")
            else:
                print(f"   {i+1:2d}. {key:12} -> UNKNOWN")
    
    print(f"\nFinal reconstructed text: '{repr(text)}'")
    expected = "\n\nfunction "
    
    if text == expected:
        print("✅ Reconstruction matches expected result!")
    else:
        print(f"❌ Reconstruction failed. Expected: '{repr(expected)}'")
    
    return text == expected

if __name__ == "__main__":
    print("🚀 Key Mapping and Reconstruction Test")
    print("=" * 50)
    
    mapping_ok = test_key_mapping()
    print()
    reconstruction_ok = simulate_session_reconstruction()
    
    print()
    print("📊 Summary")
    print("=" * 20)
    print(f"Key Mapping: {'✅ PASS' if mapping_ok else '❌ FAIL'}")
    print(f"Reconstruction: {'✅ PASS' if reconstruction_ok else '❌ FAIL'}")
    
    if mapping_ok and reconstruction_ok:
        print("\n🎉 All tests passed! The fix should work.")
    else:
        print("\n⚠️  Some tests failed. Check the implementation.")