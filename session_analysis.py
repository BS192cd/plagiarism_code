#!/usr/bin/env python3
"""
Analysis of the problematic session cd3fe00d-1257-4045-b1b7-4c5a5be74e9e
"""

import json
from datetime import datetime

# Sample events from the session (first 20 events)
events_data = """
[
    {"timestamp":"2025-09-17T23:01:09.721000","event_type":"keydown","key":"Enter","key_code":3},
    {"timestamp":"2025-09-17T23:01:09.797000","event_type":"keyup","key":"Enter","key_code":3},
    {"timestamp":"2025-09-17T23:01:09.893000","event_type":"keydown","key":"Enter","key_code":3},
    {"timestamp":"2025-09-17T23:01:10.063000","event_type":"keyup","key":"Enter","key_code":3},
    {"timestamp":"2025-09-17T23:01:10.926000","event_type":"keydown","key":"KeyF","key_code":36},
    {"timestamp":"2025-09-17T23:01:11.074000","event_type":"keyup","key":"KeyF","key_code":36},
    {"timestamp":"2025-09-17T23:01:11.520000","event_type":"keydown","key":"KeyY","key_code":55},
    {"timestamp":"2025-09-17T23:01:11.648000","event_type":"keyup","key":"KeyY","key_code":55},
    {"timestamp":"2025-09-17T23:01:12.446000","event_type":"keydown","key":"Backspace","key_code":1},
    {"timestamp":"2025-09-17T23:01:12.646000","event_type":"keyup","key":"Backspace","key_code":1},
    {"timestamp":"2025-09-17T23:01:12.704000","event_type":"keydown","key":"KeyU","key_code":51},
    {"timestamp":"2025-09-17T23:01:12.821000","event_type":"keyup","key":"KeyU","key_code":51},
    {"timestamp":"2025-09-17T23:01:12.976000","event_type":"keydown","key":"KeyN","key_code":44},
    {"timestamp":"2025-09-17T23:01:13.059000","event_type":"keyup","key":"KeyN","key_code":44},
    {"timestamp":"2025-09-17T23:01:13.591000","event_type":"keydown","key":"KeyC","key_code":33},
    {"timestamp":"2025-09-17T23:01:13.754000","event_type":"keyup","key":"KeyC","key_code":33},
    {"timestamp":"2025-09-17T23:01:13.947000","event_type":"keydown","key":"KeyT","key_code":50},
    {"timestamp":"2025-09-17T23:01:13.974000","event_type":"keyup","key":"KeyT","key_code":50},
    {"timestamp":"2025-09-17T23:01:14.421000","event_type":"keydown","key":"KeyI","key_code":39},
    {"timestamp":"2025-09-17T23:01:14.541000","event_type":"keyup","key":"KeyI","key_code":39}
]
"""

def analyze_key_mapping():
    """Analyze key mapping issues"""
    print("🔍 Key Mapping Analysis")
    print("=" * 40)
    
    # Key mapping from the events
    key_mappings = {
        "KeyF": "f", "KeyY": "y", "KeyU": "u", "KeyN": "n", "KeyC": "c", 
        "KeyT": "t", "KeyI": "i", "KeyO": "o", "KeyA": "a", "KeyB": "b",
        "KeyR": "r", "KeyE": "e", "KeyD": "d", "KeyS": "s", "KeyL": "l",
        "KeyH": "h", "KeyW": "w", "KeyM": "m", "KeyP": "p", "KeyG": "g",
        "KeyV": "v", "KeyK": "k", "KeyX": "x", "KeyZ": "z", "KeyQ": "q",
        "KeyJ": "j",
        "Digit0": "0", "Digit1": "1", "Digit2": "2", "Digit3": "3", 
        "Digit4": "4", "Digit5": "5", "Digit6": "6", "Digit7": "7", 
        "Digit8": "8", "Digit9": "9",
        "Space": " ",
        "Enter": "\n",
        "Tab": "\t",
        "Semicolon": ";",
        "Equal": "=",
        "Comma": ",",
        "Period": ".",
        "Slash": "/",
        "Backslash": "\\",
        "BracketLeft": "[",
        "BracketRight": "]",
        "Quote": "'",
        "Backquote": "`",
        "Minus": "-"
    }
    
    print("✅ Key mappings needed:")
    for key, char in key_mappings.items():
        print(f"   {key} -> '{char}'")
    
    return key_mappings

def simulate_text_reconstruction():
    """Simulate what the text should look like"""
    print("\n🎬 Text Reconstruction Simulation")
    print("=" * 40)
    
    # Based on the events, let's trace what should happen:
    events = [
        ("Enter", "\n"),  # New line
        ("Enter", "\n"),  # Another new line  
        ("KeyF", "f"),    # Start typing "function"
        ("KeyY", "y"),    # Typo: "fy"
        ("Backspace", "delete y"),  # Delete the "y"
        ("KeyU", "u"),    # "fu"
        ("KeyN", "n"),    # "fun"
        ("KeyC", "c"),    # "func"
        ("KeyT", "t"),    # "funct"
        ("KeyI", "i"),    # "functi"
        ("KeyO", "o"),    # "functio"
        ("KeyN", "n"),    # "function"
    ]
    
    text = ""
    print("Step-by-step reconstruction:")
    
    for i, (key, action) in enumerate(events):
        if key == "Backspace":
            if text:
                text = text[:-1]
            print(f"   {i+1:2d}. {key:12} -> Delete -> '{text}'")
        elif key == "Enter":
            text += "\n"
            print(f"   {i+1:2d}. {key:12} -> Newline -> '{repr(text)}'")
        else:
            text += action
            print(f"   {i+1:2d}. {key:12} -> '{action}' -> '{text}'")
    
    print(f"\nFinal text should be: '{repr(text)}'")
    return text

def identify_issues():
    """Identify the main issues"""
    print("\n❌ Issues Identified")
    print("=" * 40)
    
    issues = [
        "1. Key Code Mapping: 'KeyF' should become 'f', not stay as 'KeyF'",
        "2. Keyup/Keydown Filtering: Only keydown events should generate characters",
        "3. Shift Key Handling: Shift+Digit9 should produce '(' not '9'",
        "4. Special Character Mapping: 'Equal' -> '=', 'Semicolon' -> ';'",
        "5. Cursor Position Tracking: Monaco editor position updates not synchronized",
        "6. Event Timing: Some events have overlapping timestamps"
    ]
    
    for issue in issues:
        print(f"   {issue}")

def create_fixed_key_mapper():
    """Create the correct key mapping function"""
    print("\n🔧 Fixed Key Mapper Function")
    print("=" * 40)
    
    mapper_code = '''
function mapKeyToCharacter(event) {
    const key = event.key;
    const shiftPressed = event.shift_pressed || false;
    
    // Handle regular letter keys
    if (key.startsWith('Key')) {
        const letter = key.substring(3).toLowerCase();
        return shiftPressed ? letter.toUpperCase() : letter;
    }
    
    // Handle digit keys
    if (key.startsWith('Digit')) {
        const digit = key.substring(5);
        if (shiftPressed) {
            const shiftMap = {
                '1': '!', '2': '@', '3': '#', '4': '$', '5': '%',
                '6': '^', '7': '&', '8': '*', '9': '(', '0': ')'
            };
            return shiftMap[digit] || digit;
        }
        return digit;
    }
    
    // Handle special keys
    const specialKeys = {
        'Space': ' ',
        'Enter': '\\n',
        'Tab': '\\t',
        'Semicolon': shiftPressed ? ':' : ';',
        'Equal': shiftPressed ? '+' : '=',
        'Comma': shiftPressed ? '<' : ',',
        'Period': shiftPressed ? '>' : '.',
        'Slash': shiftPressed ? '?' : '/',
        'Backslash': shiftPressed ? '|' : '\\\\',
        'BracketLeft': shiftPressed ? '{' : '[',
        'BracketRight': shiftPressed ? '}' : ']',
        'Quote': shiftPressed ? '"' : "'",
        'Backquote': shiftPressed ? '~' : '`',
        'Minus': shiftPressed ? '_' : '-'
    };
    
    return specialKeys[key] || null;
}
'''
    
    print(mapper_code)

if __name__ == "__main__":
    print("🚀 Session Analysis: cd3fe00d-1257-4045-b1b7-4c5a5be74e9e")
    print("=" * 60)
    
    analyze_key_mapping()
    simulate_text_reconstruction()
    identify_issues()
    create_fixed_key_mapper()
    
    print("\n✅ Next Steps:")
    print("1. Update ReplayViewer.js with proper key mapping")
    print("2. Filter out keyup events (only process keydown)")
    print("3. Handle shift key combinations correctly")
    print("4. Add debug logging to track reconstruction")