import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { getSessionReplayData } from '../services/api';

const ReplayViewer = ({ sessionId, onBack }) => {
    const [replayData, setReplayData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [currentEventIndex, setCurrentEventIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [playbackSpeed, setPlaybackSpeed] = useState(1);
    const [debugMode, setDebugMode] = useState(false);
    const [eventLog, setEventLog] = useState([]);

    const editorRef = useRef(null);
    const playbackTimeoutRef = useRef(null);
    const isPlayingRef = useRef(false); // Use ref to avoid stale closure issues

    useEffect(() => {
        loadReplayData();
        return () => {
            if (playbackTimeoutRef.current) {
                clearTimeout(playbackTimeoutRef.current);
            }
        };
    }, [sessionId]);

    const loadReplayData = async () => {
        try {
            setLoading(true);
            console.log('Loading replay data for session:', sessionId);
            const data = await getSessionReplayData(sessionId);
            console.log('Replay data loaded:', data);
            
            // Validate and sort events
            if (data.events && Array.isArray(data.events)) {
                // Sort events by timestamp to ensure proper order
                data.events.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
                
                // Validate event structure
                const validEvents = data.events.filter(event => 
                    event.timestamp && event.event_type
                );
                
                if (validEvents.length !== data.events.length) {
                    console.warn(`Filtered out ${data.events.length - validEvents.length} invalid events`);
                }
                
                data.events = validEvents;
                data.total_events = validEvents.length;
            }
            
            setReplayData(data);
            setCurrentEventIndex(0);
            resetEditor();
        } catch (err) {
            setError(`Failed to load replay data: ${err.message}`);
            console.error('Error loading replay data:', err);
        } finally {
            setLoading(false);
        }
    };

    const resetEditor = () => {
        if (editorRef.current) {
            editorRef.current.getModel().setValue('');
            editorRef.current.setPosition({ lineNumber: 1, column: 1 });
        }
        setEventLog([]);
    };

    const handleEditorDidMount = (editor, monaco) => {
        editorRef.current = editor;
        editor.updateOptions({ readOnly: true });
    };

    const logEvent = (event, index, result) => {
        if (debugMode) {
            setEventLog(prev => [...prev.slice(-20), { // Keep last 20 logs
                index,
                event: event.event_type,
                key: event.key,
                timestamp: event.timestamp,
                result,
                editorState: {
                    content: editorRef.current?.getModel()?.getValue() || '',
                    position: editorRef.current?.getPosition() || { lineNumber: 1, column: 1 }
                }
            }]);
        }
    };

    const applyEvent = (event, index) => {
        if (!editorRef.current) {
            logEvent(event, index, 'FAILED: No editor reference');
            return false;
        }

        const editor = editorRef.current;
        const model = editor.getModel();
        
        try {
            switch (event.event_type) {
                case 'keydown':
                    return handleKeydownEvent(event, editor, model, index);
                case 'paste':
                    return handlePasteEvent(event, editor, model, index);
                default:
                    logEvent(event, index, `SKIPPED: Unknown event type ${event.event_type}`);
                    return true;
            }
        } catch (error) {
            console.error(`Error applying event ${index}:`, error);
            logEvent(event, index, `ERROR: ${error.message}`);
            return false;
        }
    };

    const handleKeydownEvent = (event, editor, model, index) => {
        const key = event.key;
        const position = editor.getPosition();

        if (key === 'Backspace') {
            if (position.column > 1) {
                // Delete character before cursor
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
                
                logEvent(event, index, 'SUCCESS: Backspace within line');
                return true;
            } else if (position.lineNumber > 1) {
                // Backspace at beginning of line - join with previous line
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
                
                logEvent(event, index, 'SUCCESS: Backspace line join');
                return true;
            }
            logEvent(event, index, 'SKIPPED: Backspace at document start');
            return true;
        }
        
        if (key === 'Enter') {
            model.pushEditOperations([], [{
                range: {
                    startLineNumber: position.lineNumber,
                    startColumn: position.column,
                    endLineNumber: position.lineNumber,
                    endColumn: position.column
                },
                text: '\n'
            }], () => null);
            
            logEvent(event, index, 'SUCCESS: Enter key');
            return true;
        }
        
        // Handle regular character input
        if (key && key.length === 1 && key.match(/[\x20-\x7E]/)) { // Printable ASCII
            model.pushEditOperations([], [{
                range: {
                    startLineNumber: position.lineNumber,
                    startColumn: position.column,
                    endLineNumber: position.lineNumber,
                    endColumn: position.column
                },
                text: key
            }], () => null);
            
            logEvent(event, index, `SUCCESS: Character '${key}'`);
            return true;
        }
        
        // Handle special keys that might represent characters
        const specialKeys = {
            'Space': ' ',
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
            'Backquote': '`'
        };
        
        if (specialKeys[key]) {
            model.pushEditOperations([], [{
                range: {
                    startLineNumber: position.lineNumber,
                    startColumn: position.column,
                    endLineNumber: position.lineNumber,
                    endColumn: position.column
                },
                text: specialKeys[key]
            }], () => null);
            
            logEvent(event, index, `SUCCESS: Special key '${key}' -> '${specialKeys[key]}'`);
            return true;
        }
        
        logEvent(event, index, `SKIPPED: Unhandled key '${key}'`);
        return true;
    };

    const handlePasteEvent = (event, editor, model, index) => {
        const content = event.content;
        if (!content) {
            logEvent(event, index, 'SKIPPED: Empty paste content');
            return true;
        }

        const position = editor.getPosition();
        model.pushEditOperations([], [{
            range: {
                startLineNumber: position.lineNumber,
                startColumn: position.column,
                endLineNumber: position.lineNumber,
                endColumn: position.column
            },
            text: content
        }], () => null);

        logEvent(event, index, `SUCCESS: Pasted ${content.length} characters`);
        return true;
    };

    const playAllEvents = () => {
        if (!replayData || currentEventIndex >= replayData.events.length) return;

        setIsPlaying(true);
        isPlayingRef.current = true;
        
        let localIndex = currentEventIndex;
        
        const processNextEvent = () => {
            if (!isPlayingRef.current || localIndex >= replayData.events.length) {
                setIsPlaying(false);
                isPlayingRef.current = false;
                return;
            }

            const currentEvent = replayData.events[localIndex];
            const success = applyEvent(currentEvent, localIndex);
            
            if (!success && debugMode) {
                console.warn(`Failed to apply event ${localIndex}:`, currentEvent);
            }
            
            localIndex++;
            setCurrentEventIndex(localIndex);

            if (localIndex < replayData.events.length && isPlayingRef.current) {
                // Calculate delay to next event
                let delay = 100; // Default delay
                
                if (localIndex < replayData.events.length) {
                    const nextEvent = replayData.events[localIndex];
                    const currentTime = new Date(currentEvent.timestamp);
                    const nextTime = new Date(nextEvent.timestamp);
                    
                    let realDelay = nextTime - currentTime;
                    delay = Math.max(30, Math.min(realDelay / playbackSpeed, 2000));
                }
                
                playbackTimeoutRef.current = setTimeout(processNextEvent, delay);
            } else {
                setIsPlaying(false);
                isPlayingRef.current = false;
            }
        };

        processNextEvent();
    };

    const pausePlayback = () => {
        setIsPlaying(false);
        isPlayingRef.current = false;
        
        if (playbackTimeoutRef.current) {
            clearTimeout(playbackTimeoutRef.current);
            playbackTimeoutRef.current = null;
        }
    };

    const handlePlay = () => {
        if (isPlaying) {
            pausePlayback();
        } else {
            if (currentEventIndex >= replayData.events.length) {
                resetPlayback();
            }
            playAllEvents();
        }
    };

    const resetPlayback = () => {
        pausePlayback();
        setCurrentEventIndex(0);
        resetEditor();
    };

    const handleNextEvent = () => {
        pausePlayback();
        
        if (!replayData || currentEventIndex >= replayData.events.length) return;

        const currentEvent = replayData.events[currentEventIndex];
        applyEvent(currentEvent, currentEventIndex);
        setCurrentEventIndex(prev => prev + 1);
    };

    const handlePreviousEvent = () => {
        pausePlayback();
        
        if (currentEventIndex <= 0) return;

        const targetIndex = currentEventIndex - 1;
        resetEditor();
        setCurrentEventIndex(0);

        // Replay all events up to target
        for (let i = 0; i < targetIndex && i < replayData.events.length; i++) {
            applyEvent(replayData.events[i], i);
        }
        setCurrentEventIndex(targetIndex);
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
                <div className="header-controls">
                    <label>
                        <input
                            type="checkbox"
                            checked={debugMode}
                            onChange={(e) => setDebugMode(e.target.checked)}
                        />
                        Debug Mode
                    </label>
                    <button className="btn btn-secondary" onClick={onBack}>
                        Back to Sessions
                    </button>
                </div>
            </div>

            <div className="replay-controls">
                <div className="playback-controls">
                    <button
                        className="btn btn-primary"
                        onClick={handlePlay}
                        disabled={currentEventIndex >= replayData.events.length}
                    >
                        {isPlaying ? '⏸️ Pause' : '▶️ Play'}
                    </button>

                    <button
                        className="btn btn-secondary"
                        onClick={handlePreviousEvent}
                        disabled={currentEventIndex <= 0}
                    >
                        ⏮️ Previous
                    </button>

                    <button
                        className="btn btn-secondary"
                        onClick={handleNextEvent}
                        disabled={currentEventIndex >= replayData.events.length}
                    >
                        ⏭️ Next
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
                </div>

                <div className="progress-info">
                    <span className="event-counter">
                        Event {currentEventIndex} of {replayData.events.length}
                    </span>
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

                {debugMode && (
                    <div className="debug-panel">
                        <h3>Debug Information</h3>
                        <div className="debug-content">
                            <h4>Recent Events:</h4>
                            <div className="event-log">
                                {eventLog.slice(-10).map((log, index) => (
                                    <div key={index} className={`log-entry ${log.result.startsWith('ERROR') ? 'error' : log.result.startsWith('SUCCESS') ? 'success' : 'info'}`}>
                                        <span className="log-index">{log.index}</span>
                                        <span className="log-event">{log.event}</span>
                                        <span className="log-key">{log.key}</span>
                                        <span className="log-result">{log.result}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                <div className="event-timeline">
                    <h3>Event Timeline</h3>
                    <div className="timeline-container">
                        {replayData.events.slice(Math.max(0, currentEventIndex - 5), currentEventIndex + 10).map((event, index) => {
                            const actualIndex = Math.max(0, currentEventIndex - 5) + index;
                            const isCurrent = actualIndex === currentEventIndex - 1;

                            return (
                                <div
                                    key={actualIndex}
                                    className={`timeline-event ${isCurrent ? 'current' : ''} ${event.event_type}`}
                                    onClick={() => {
                                        pausePlayback();
                                        resetEditor();
                                        setCurrentEventIndex(0);
                                        for (let i = 0; i <= actualIndex && i < replayData.events.length; i++) {
                                            applyEvent(replayData.events[i], i);
                                        }
                                        setCurrentEventIndex(actualIndex + 1);
                                    }}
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