import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { getSessionReplayData } from '../services/api';

const ReplayViewer = ({ sessionId, onBack }) => {
    const [replayData, setReplayData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [currentEventIndex, setCurrentEventIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false); // Video mode continuous playback
    const [isAutoStepping, setIsAutoStepping] = useState(false); // Auto-step mode
    const [playbackSpeed, setPlaybackSpeed] = useState(1);
    const [playbackMode, setPlaybackMode] = useState('video'); // 'video' or 'step'
    const [editorContent, setEditorContent] = useState('');
    const [currentCursor, setCurrentCursor] = useState({ line: 1, column: 1 });

    const editorRef = useRef(null);
    const playbackTimeoutRef = useRef(null);
    const autoStepTimeoutRef = useRef(null);

    useEffect(() => {
        loadReplayData();
        return () => {
            if (playbackTimeoutRef.current) {
                clearTimeout(playbackTimeoutRef.current);
            }
            if (autoStepTimeoutRef.current) {
                clearTimeout(autoStepTimeoutRef.current);
            }
        };
    }, [sessionId]);

    // Handle playback mode changes - stop all playback when switching modes
    useEffect(() => {
        setIsPlaying(false);
        setIsAutoStepping(false);
        if (playbackTimeoutRef.current) {
            clearTimeout(playbackTimeoutRef.current);
            playbackTimeoutRef.current = null;
        }
        if (autoStepTimeoutRef.current) {
            clearTimeout(autoStepTimeoutRef.current);
            autoStepTimeoutRef.current = null;
        }
    }, [playbackMode]);

    const loadReplayData = async () => {
        try {
            setLoading(true);
            console.log('Loading replay data for session:', sessionId);
            const data = await getSessionReplayData(sessionId);
            console.log('Replay data loaded:', data);
            setReplayData(data);

            // Initialize editor with empty content
            setEditorContent('');
            setCurrentEventIndex(0);
        } catch (err) {
            setError(`Failed to load replay data: ${err.message}`);
            console.error('Error loading replay data:', err);
            console.error('Session ID:', sessionId);
        } finally {
            setLoading(false);
        }
    };

    const handleEditorDidMount = (editor, monaco) => {
        editorRef.current = editor;
        editor.updateOptions({ readOnly: true });
    };

    const mapKeyToCharacter = (event) => {
        const key = event.key;
        
        // Detect if shift was pressed (check for shift keys in recent events or key combinations)
        const shiftPressed = key === 'ShiftLeft' || key === 'ShiftRight' || 
                           (event.key_code && [4].includes(event.key_code));
        
        // Handle regular letter keys (KeyA -> 'a', KeyB -> 'b', etc.)
        if (key && key.startsWith('Key')) {
            const letter = key.substring(3).toLowerCase();
            return letter;
        }
        
        // Handle digit keys
        if (key && key.startsWith('Digit')) {
            const digit = key.substring(5);
            // For now, just return the digit (shift handling can be added later)
            return digit;
        }
        
        // Handle special keys
        const specialKeys = {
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
        };
        
        return specialKeys[key] || null;
    };

    const applyEvent = (event) => {
        if (!editorRef.current) return;

        const editor = editorRef.current;
        const model = editor.getModel();

        // Only process keydown events for character input (ignore keyup)
        if (event.event_type === 'keyup') {
            return; // Skip keyup events
        }

        switch (event.event_type) {
            case 'keydown':
                const key = event.key;
                
                // Handle backspace
                if (key === 'Backspace') {
                    const position = editor.getPosition();
                    if (position.column > 1) {
                        const range = {
                            startLineNumber: position.lineNumber,
                            startColumn: position.column - 1,
                            endLineNumber: position.lineNumber,
                            endColumn: position.column
                        };
                        model.pushEditOperations([], [{
                            range: range,
                            text: ''
                        }], () => null);
                    } else if (position.lineNumber > 1) {
                        // Handle backspace at beginning of line
                        const prevLineLength = model.getLineLength(position.lineNumber - 1);
                        const range = {
                            startLineNumber: position.lineNumber - 1,
                            startColumn: prevLineLength + 1,
                            endLineNumber: position.lineNumber,
                            endColumn: 1
                        };
                        model.pushEditOperations([], [{
                            range: range,
                            text: ''
                        }], () => null);
                    }
                } 
                // Skip modifier keys (Shift, Ctrl, Alt, etc.)
                else if (['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 
                         'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'ArrowUp', 
                         'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
                    // Do nothing for modifier and arrow keys
                    return;
                }
                // Handle character input
                else {
                    const character = mapKeyToCharacter(event);
                    if (character) {
                        const position = editor.getPosition();
                        model.pushEditOperations([], [{
                            range: {
                                startLineNumber: position.lineNumber,
                                startColumn: position.column,
                                endLineNumber: position.lineNumber,
                                endColumn: position.column
                            },
                            text: character
                        }], () => null);
                    }
                }
                break;

            case 'paste':
                if (event.content) {
                    const position = editor.getPosition();
                    model.pushEditOperations([], [{
                        range: {
                            startLineNumber: position.lineNumber,
                            startColumn: position.column,
                            endLineNumber: position.lineNumber,
                            endColumn: position.column
                        },
                        text: event.content
                    }], () => null);
                }
                break;
        }

        // Update cursor position if provided (but don't rely on it for Monaco positioning)
        if (event.cursor_position) {
            setCurrentCursor(event.cursor_position);
        }
    };

    // ========== SEPARATE BUTTON HANDLERS ==========

    // NEW: True video playback function - Simplified and robust
    const playAllEventsAsVideo = () => {
        if (!replayData || currentEventIndex >= replayData.events.length) return;

        setIsPlaying(true);
        
        // Use a ref to track if we should continue playing
        const continuePlayingRef = { current: true };
        
        const playEventSequence = (startIndex) => {
            let currentIndex = startIndex;
            
            const processNextEvent = () => {
                // Stop if we've been told to stop or reached the end
                if (!continuePlayingRef.current || currentIndex >= replayData.events.length) {
                    setIsPlaying(false);
                    return;
                }

                // Apply the current event
                const currentEvent = replayData.events[currentIndex];
                applyEvent(currentEvent);
                
                // Update UI
                setCurrentEventIndex(currentIndex + 1);
                currentIndex++;

                // Schedule next event if there are more
                if (currentIndex < replayData.events.length && continuePlayingRef.current) {
                    const nextEvent = replayData.events[currentIndex];
                    const currentTime = new Date(currentEvent.timestamp);
                    const nextTime = new Date(nextEvent.timestamp);
                    
                    // Calculate delay with speed adjustment
                    let delay = (nextTime - currentTime) / playbackSpeed;
                    delay = Math.max(30, Math.min(delay, 1500)); // Reasonable bounds
                    
                    playbackTimeoutRef.current = setTimeout(processNextEvent, delay);
                } else {
                    setIsPlaying(false);
                }
            };

            // Start processing
            processNextEvent();
        };

        // Store the stop function
        playbackTimeoutRef.stopPlayback = () => {
            continuePlayingRef.current = false;
            if (playbackTimeoutRef.current) {
                clearTimeout(playbackTimeoutRef.current);
                playbackTimeoutRef.current = null;
            }
        };

        // Start the sequence
        playEventSequence(currentEventIndex);
    };

    // 1. VIDEO MODE: Continuous playback
    const handlePlay = () => {
        if (isPlaying) {
            pausePlayback();
        } else {
            if (currentEventIndex >= replayData.events.length) {
                resetPlayback();
            }
            setIsPlaying(true);
            setIsAutoStepping(false);
            playAllEventsAsVideo(); // Use the new continuous function
        }
    };

    const startBatchPlayback = () => {
        // For high-speed playback: Process events in batches for smoother experience
        const batchSize = Math.min(10, Math.max(1, Math.floor(playbackSpeed * 2)));
        let localEventIndex = currentEventIndex;

        const processBatch = () => {
            if (!isPlaying || localEventIndex >= replayData.events.length) {
                setIsPlaying(false);
                return;
            }

            // Process a batch of events at once
            const endIndex = Math.min(localEventIndex + batchSize, replayData.events.length);

            for (let i = localEventIndex; i < endIndex; i++) {
                applyEvent(replayData.events[i]);
            }

            localEventIndex = endIndex;
            // Update React state for batch processing
            setCurrentEventIndex(localEventIndex);

            // Continue with next batch
            if (localEventIndex < replayData.events.length) {
                const delay = Math.max(100, 500 / playbackSpeed);
                playbackTimeoutRef.current = setTimeout(processBatch, delay);
            } else {
                setIsPlaying(false);
            }
        };

        processBatch();
    };

    const pausePlayback = () => {
        setIsPlaying(false);
        setIsAutoStepping(false);
        
        // Stop video playback using the new method
        if (playbackTimeoutRef.stopPlayback) {
            playbackTimeoutRef.stopPlayback();
            playbackTimeoutRef.stopPlayback = null;
        }
        
        // Fallback: clear timeout directly
        if (playbackTimeoutRef.current) {
            clearTimeout(playbackTimeoutRef.current);
            playbackTimeoutRef.current = null;
        }
        
        // Stop auto-step
        if (autoStepTimeoutRef.current) {
            clearTimeout(autoStepTimeoutRef.current);
            autoStepTimeoutRef.current = null;
        }
    };

    const startContinuousPlayback = () => {
        if (!replayData || !isPlaying) {
            setIsPlaying(false);
            return;
        }

        // TRUE VIDEO MODE: Smooth, continuous playback like watching a video
        let localEventIndex = currentEventIndex;

        const continuousLoop = () => {
            // Check if we should stop
            if (!isPlaying || localEventIndex >= replayData.events.length) {
                setIsPlaying(false);
                return;
            }

            const currentEvent = replayData.events[localEventIndex];

            // Apply the event to the editor
            applyEvent(currentEvent);

            // Increment local index
            localEventIndex++;

            // Update React state (CRITICAL FIX)
            setCurrentEventIndex(localEventIndex);

            // Calculate delay to next event (if exists)
            if (localEventIndex < replayData.events.length) {
                const nextEvent = replayData.events[localEventIndex];
                const currentTime = new Date(currentEvent.timestamp);
                const nextTime = new Date(nextEvent.timestamp);

                // Real-time delay calculation
                let realDelay = nextTime - currentTime;
                let adjustedDelay = realDelay / playbackSpeed;

                // Ensure reasonable bounds for smooth video experience
                adjustedDelay = Math.max(30, Math.min(adjustedDelay, 1500));

                // Schedule next event
                playbackTimeoutRef.current = setTimeout(continuousLoop, adjustedDelay);
            } else {
                // Reached the end
                setIsPlaying(false);
            }
        };

        // Start the continuous loop
        continuousLoop();
    };

    // 2. STEP MODE: Auto-stepping
    const handleAutoStep = () => {
        if (isAutoStepping) {
            // Stop auto-stepping
            setIsAutoStepping(false);
            if (autoStepTimeoutRef.current) {
                clearTimeout(autoStepTimeoutRef.current);
                autoStepTimeoutRef.current = null;
            }
        } else {
            // Start auto-stepping
            setIsAutoStepping(true);
            setIsPlaying(false); // Ensure video mode is off
            startAutoStep();
        }
    };

    const startAutoStep = () => {
        if (!replayData || currentEventIndex >= replayData.events.length) {
            setIsAutoStepping(false);
            return;
        }

        const currentEvent = replayData.events[currentEventIndex];
        applyEvent(currentEvent);
        setCurrentEventIndex(prev => prev + 1);

        // Continue auto-stepping
        if (currentEventIndex + 1 < replayData.events.length && isAutoStepping) {
            const delay = Math.max(200, 800 / playbackSpeed);
            autoStepTimeoutRef.current = setTimeout(() => {
                if (isAutoStepping) { // Double-check we're still auto-stepping
                    startAutoStep();
                }
            }, delay);
        } else {
            setIsAutoStepping(false);
        }
    };

    // 3. MANUAL CONTROLS: Single step forward
    const handleNextEvent = () => {
        // Stop any automatic playback
        setIsPlaying(false);
        setIsAutoStepping(false);
        if (playbackTimeoutRef.current) {
            clearTimeout(playbackTimeoutRef.current);
            playbackTimeoutRef.current = null;
        }
        if (autoStepTimeoutRef.current) {
            clearTimeout(autoStepTimeoutRef.current);
            autoStepTimeoutRef.current = null;
        }

        // Manual single step
        if (!replayData || currentEventIndex >= replayData.events.length) return;

        const currentEvent = replayData.events[currentEventIndex];
        applyEvent(currentEvent);
        setCurrentEventIndex(prev => prev + 1);
    };

    // 4. MANUAL CONTROLS: Single step backward
    const handlePreviousEvent = () => {
        // Stop any automatic playback
        setIsPlaying(false);
        setIsAutoStepping(false);
        if (playbackTimeoutRef.current) {
            clearTimeout(playbackTimeoutRef.current);
            playbackTimeoutRef.current = null;
        }
        if (autoStepTimeoutRef.current) {
            clearTimeout(autoStepTimeoutRef.current);
            autoStepTimeoutRef.current = null;
        }

        // Manual step backward
        if (currentEventIndex <= 0) return;

        const targetIndex = currentEventIndex - 1;
        resetPlayback();

        for (let i = 0; i < targetIndex && i < replayData.events.length; i++) {
            applyEvent(replayData.events[i]);
        }
        setCurrentEventIndex(targetIndex);
    };

    const resetPlayback = () => {
        // Use the centralized pause function
        pausePlayback();

        // Reset editor and position
        setCurrentEventIndex(0);
        setEditorContent('');
        if (editorRef.current) {
            editorRef.current.getModel().setValue('');
            editorRef.current.setPosition({ lineNumber: 1, column: 1 });
        }
        setCurrentCursor({ line: 1, column: 1 });
    };

    const jumpToEvent = (index) => {
        pausePlayback();
        resetPlayback();

        // Apply all events up to the target index
        for (let i = 0; i <= index && i < replayData.events.length; i++) {
            applyEvent(replayData.events[i]);
        }
        setCurrentEventIndex(index + 1);
    };

    const formatTimestamp = (timestamp) => {
        return new Date(timestamp).toLocaleTimeString();
    };

    if (loading) {
        return <div className="loading">Loading replay data...</div>;
    }

    if (error) {
        return (
            <div className="error-container">
                <h2>Error</h2>
                <p>{error}</p>
                <button className="btn btn-primary" onClick={loadReplayData}>
                    Retry
                </button>
                <button className="btn btn-secondary" onClick={onBack}>
                    Back to Sessions
                </button>
            </div>
        );
    }

    if (!replayData) {
        return <div className="loading">No replay data available</div>;
    }

    return (
        <div className="replay-container">
            <div className="replay-header">
                <div className="replay-info">
                    <h2>Session Replay: {sessionId.substring(0, 8)}...</h2>
                    <p>
                        {replayData.total_events} events |
                        Started: {formatTimestamp(replayData.session_info.start_time)}
                    </p>
                </div>
                <button className="btn btn-secondary" onClick={onBack}>
                    Back to Sessions
                </button>
            </div>

            <div className="replay-controls">
                <div className="playback-mode-selector">
                    <div className="mode-tabs">
                        <button
                            className={`mode-tab ${playbackMode === 'video' ? 'active' : ''}`}
                            onClick={() => setPlaybackMode('video')}
                            title="Watch coding session like a video with original timing"
                        >
                            🎬 Video Mode
                        </button>
                        <button
                            className={`mode-tab ${playbackMode === 'step' ? 'active' : ''}`}
                            onClick={() => setPlaybackMode('step')}
                            title="Step through events one by one for detailed analysis"
                        >
                            👆 Step Mode
                        </button>
                    </div>
                    <div className="mode-description">
                        {playbackMode === 'video' ? (
                            <span>🎬 Replays with original timing - like watching a video recording</span>
                        ) : (
                            <span>👆 Manual control - step through each keystroke individually</span>
                        )}
                    </div>
                </div>

                <div className="playback-controls">
                    {playbackMode === 'video' ? (
                        // Video Mode Controls
                        <>
                            <button
                                className="btn btn-primary"
                                onClick={handlePlay}
                                disabled={currentEventIndex >= replayData.events.length}
                            >
                                {isPlaying ? '⏸️ Pause' : '▶️ Play'}
                            </button>

                            <button className="btn btn-secondary" onClick={resetPlayback}>
                                🔄 Reset
                            </button>

                            <div className="speed-control">
                                <label>Speed: </label>
                                <select
                                    value={playbackSpeed}
                                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                                >
                                    <option value={0.25}>0.25x</option>
                                    <option value={0.5}>0.5x</option>
                                    <option value={1}>1x</option>
                                    <option value={2}>2x</option>
                                    <option value={4}>4x</option>
                                    <option value={8}>8x</option>
                                </select>
                            </div>
                        </>
                    ) : (
                        // Step Mode Controls
                        <>
                            <button
                                className="btn btn-secondary"
                                onClick={handlePreviousEvent}
                                disabled={currentEventIndex <= 0}
                            >
                                ⏮️ Previous
                            </button>

                            <button
                                className="btn btn-primary"
                                onClick={handleNextEvent}
                                disabled={currentEventIndex >= replayData.events.length}
                            >
                                ⏭️ Next Event
                            </button>

                            <button
                                className="btn btn-primary"
                                onClick={handleAutoStep}
                                disabled={currentEventIndex >= replayData.events.length}
                            >
                                {isAutoStepping ? '⏹️ Stop Auto' : '🔄 Auto Step'}
                            </button>

                            <button className="btn btn-secondary" onClick={resetPlayback}>
                                🔄 Reset
                            </button>

                            <div className="speed-control">
                                <label>Auto Speed: </label>
                                <select
                                    value={playbackSpeed}
                                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                                >
                                    <option value={0.5}>Slow</option>
                                    <option value={1}>Normal</option>
                                    <option value={2}>Fast</option>
                                    <option value={4}>Very Fast</option>
                                </select>
                            </div>
                        </>
                    )}
                </div>

                <div className="progress-info">
                    <div className="progress-details">
                        <span className="event-counter">
                            Event {currentEventIndex} of {replayData.events.length}
                        </span>
                        <span className="mode-indicator">
                            {playbackMode === 'video'
                                ? (isPlaying ? '🎬 Playing Video' : '🎬 Video Playback')
                                : (isAutoStepping ? '⚡ Auto Stepping' : '👆 Step-by-Step')
                            }
                        </span>
                    </div>
                    <div className="progress-bar-container">
                        <div className="progress-bar">
                            <div
                                className="progress-fill"
                                style={{
                                    width: `${(currentEventIndex / replayData.events.length) * 100}%`
                                }}
                            />
                        </div>
                        <div className="progress-percentage">
                            {Math.round((currentEventIndex / replayData.events.length) * 100)}%
                        </div>
                    </div>
                </div>
            </div>

            <div className="replay-content">
                <div className="editor-section">
                    <Editor
                        height="400px"
                        defaultLanguage="javascript"
                        value={editorContent}
                        theme="vs-dark"
                        onMount={handleEditorDidMount}
                        options={{
                            fontSize: 14,
                            minimap: { enabled: true },
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            wordWrap: 'on',
                            readOnly: true
                        }}
                    />
                </div>

                <div className="event-timeline">
                    <h3>Event Timeline</h3>
                    <div className="timeline-container">
                        {replayData.events.slice(Math.max(0, currentEventIndex - 10), currentEventIndex + 10).map((event, index) => {
                            const actualIndex = Math.max(0, currentEventIndex - 10) + index;
                            const isCurrent = actualIndex === currentEventIndex - 1;

                            return (
                                <div
                                    key={actualIndex}
                                    className={`timeline-event ${isCurrent ? 'current' : ''} ${event.event_type}`}
                                    onClick={() => jumpToEvent(actualIndex)}
                                >
                                    <div className="event-info">
                                        <span className="event-type">{event.event_type}</span>
                                        <span className="event-time">{formatTimestamp(event.timestamp)}</span>
                                        {event.key && <span className="event-key">{event.key}</span>}
                                        {event.content && <span className="event-content">"{event.content.substring(0, 20)}..."</span>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ReplayViewer;