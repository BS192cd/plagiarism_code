import React, { useRef, useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import { sendEventBatch, sendVideoChunk } from '../services/api';

const EnhancedCodeEditor = ({ sessionId, onViewReplay }) => {
  const editorRef = useRef(null);
  const containerRef = useRef(null);
  const eventBufferRef = useRef([]);
  const batchTimeoutRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const videoChunksRef = useRef([]);
  
  const [eventCount, setEventCount] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  const BATCH_SIZE = 50;
  const BATCH_TIMEOUT = 5000; // 5 seconds

  // Enhanced event capture with more details
  const addEvent = (event) => {
    const enhancedEvent = {
      ...event,
      timestamp: new Date().toISOString(),
      session_id: sessionId,
      mouse_position: mousePosition,
      window_focused: document.hasFocus(),
      editor_content_length: editorRef.current?.getModel()?.getValue()?.length || 0,
      viewport_info: {
        scroll_top: editorRef.current?.getScrollTop() || 0,
        scroll_left: editorRef.current?.getScrollLeft() || 0,
        visible_range: editorRef.current?.getVisibleRanges()?.[0] || null
      }
    };

    eventBufferRef.current.push(enhancedEvent);
    setEventCount(prev => prev + 1);

    // Send batch if buffer is full or start timeout for partial batch
    if (eventBufferRef.current.length >= BATCH_SIZE) {
      sendBatch();
    } else if (!batchTimeoutRef.current) {
      batchTimeoutRef.current = setTimeout(sendBatch, BATCH_TIMEOUT);
    }
  };

  const sendBatch = async () => {
    if (eventBufferRef.current.length === 0) return;

    const events = [...eventBufferRef.current];
    eventBufferRef.current = [];

    if (batchTimeoutRef.current) {
      clearTimeout(batchTimeoutRef.current);
      batchTimeoutRef.current = null;
    }

    try {
      await sendEventBatch(sessionId, events);
      console.log(`Sent batch of ${events.length} enhanced events`);
    } catch (error) {
      console.error('Failed to send event batch:', error);
    }
  };

  // Start video recording
  const startVideoRecording = async () => {
    try {
      // Capture the editor container
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          mediaSource: 'screen',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 }
        },
        audio: false // Set to true if you want to capture audio
      });

      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9'
      });

      videoChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          videoChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        const videoBlob = new Blob(videoChunksRef.current, { type: 'video/webm' });
        
        // Send video to backend
        try {
          await sendVideoChunk(sessionId, videoBlob);
          console.log('Video recording sent to backend');
        } catch (error) {
          console.error('Failed to send video:', error);
        }

        // Also create download link for immediate access
        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `session-${sessionId}-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
      };

      mediaRecorderRef.current.start(1000); // Capture data every second
      setIsRecording(true);

      // Track recording duration
      const startTime = Date.now();
      const durationInterval = setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          setRecordingDuration(Math.floor((Date.now() - startTime) / 1000));
        } else {
          clearInterval(durationInterval);
        }
      }, 1000);

      // Add recording start event
      addEvent({
        event_type: 'video_recording_started',
        recording_config: {
          mimeType: 'video/webm;codecs=vp9',
          frameRate: 30
        }
      });

    } catch (error) {
      console.error('Failed to start video recording:', error);
      alert('Screen recording failed. Please ensure you grant screen sharing permissions.');
    }
  };

  // Stop video recording
  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      
      // Stop all tracks
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      
      setIsRecording(false);
      setRecordingDuration(0);

      // Add recording stop event
      addEvent({
        event_type: 'video_recording_stopped',
        recording_duration: recordingDuration
      });
    }
  };

  // Mouse tracking
  const handleMouseMove = (e) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const newPosition = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        timestamp: Date.now()
      };
      setMousePosition(newPosition);

      // Throttled mouse tracking (every 100ms)
      if (!handleMouseMove.lastCall || Date.now() - handleMouseMove.lastCall > 100) {
        addEvent({
          event_type: 'mouse_move',
          mouse_position: newPosition,
          relative_to_editor: true
        });
        handleMouseMove.lastCall = Date.now();
      }
    }
  };

  const handleMouseClick = (e) => {
    addEvent({
      event_type: 'mouse_click',
      button: e.button, // 0: left, 1: middle, 2: right
      mouse_position: mousePosition,
      click_target: e.target.className || 'unknown'
    });
  };

  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;

    // Enhanced keydown events
    editor.onKeyDown((e) => {
      const position = editor.getPosition();
      const selection = editor.getSelection();
      const model = editor.getModel();
      
      addEvent({
        event_type: 'keydown',
        key: e.code,
        key_code: e.keyCode,
        char: e.browserEvent?.key,
        shift_pressed: e.shiftKey,
        ctrl_pressed: e.ctrlKey,
        alt_pressed: e.altKey,
        meta_pressed: e.metaKey,
        cursor_position: position ? {
          line: position.lineNumber,
          column: position.column
        } : null,
        selection_range: selection ? {
          start_line: selection.startLineNumber,
          start_column: selection.startColumn,
          end_line: selection.endLineNumber,
          end_column: selection.endColumn,
          selected_text: model?.getValueInRange(selection) || ''
        } : null,
        line_content: position ? model?.getLineContent(position.lineNumber) || '' : '',
        total_lines: model?.getLineCount() || 0
      });
    });

    // Enhanced keyup events
    editor.onKeyUp((e) => {
      const position = editor.getPosition();
      
      addEvent({
        event_type: 'keyup',
        key: e.code,
        key_code: e.keyCode,
        cursor_position: position ? {
          line: position.lineNumber,
          column: position.column
        } : null
      });
    });

    // Enhanced paste events
    editor.onDidPaste((e) => {
      const position = editor.getPosition();
      const model = editor.getModel();
      
      addEvent({
        event_type: 'paste',
        content: e.range ? model?.getValueInRange(e.range) || '' : '',
        paste_length: e.range ? (model?.getValueInRange(e.range) || '').length : 0,
        cursor_position: position ? {
          line: position.lineNumber,
          column: position.column
        } : null,
        selection_range: e.range ? {
          start_line: e.range.startLineNumber,
          start_column: e.range.startColumn,
          end_line: e.range.endLineNumber,
          end_column: e.range.endColumn
        } : null
      });
    });

    // Cursor position changes
    editor.onDidChangeCursorPosition((e) => {
      addEvent({
        event_type: 'cursor_position_change',
        old_position: e.oldPosition ? {
          line: e.oldPosition.lineNumber,
          column: e.oldPosition.column
        } : null,
        new_position: e.position ? {
          line: e.position.lineNumber,
          column: e.position.column
        } : null,
        reason: e.reason // 1: NotSet, 2: ContentFlush, 3: RecoverFromMarkers, 4: Explicit, 5: Paste, 6: Undo, 7: Redo
      });
    });

    // Selection changes
    editor.onDidChangeCursorSelection((e) => {
      const model = editor.getModel();
      
      addEvent({
        event_type: 'selection_change',
        old_selection: e.oldSelections?.[0] ? {
          start_line: e.oldSelections[0].startLineNumber,
          start_column: e.oldSelections[0].startColumn,
          end_line: e.oldSelections[0].endLineNumber,
          end_column: e.oldSelections[0].endColumn,
          selected_text: model?.getValueInRange(e.oldSelections[0]) || ''
        } : null,
        new_selection: e.selection ? {
          start_line: e.selection.startLineNumber,
          start_column: e.selection.startColumn,
          end_line: e.selection.endLineNumber,
          end_column: e.selection.endColumn,
          selected_text: model?.getValueInRange(e.selection) || ''
        } : null
      });
    });

    // Content changes
    editor.onDidChangeModelContent((e) => {
      const model = editor.getModel();
      
      addEvent({
        event_type: 'content_change',
        changes: e.changes.map(change => ({
          range: {
            start_line: change.range.startLineNumber,
            start_column: change.range.startColumn,
            end_line: change.range.endLineNumber,
            end_column: change.range.endColumn
          },
          text: change.text,
          range_length: change.rangeLength
        })),
        version_id: e.versionId,
        is_undo: e.isUndoing,
        is_redo: e.isRedoing,
        total_content_length: model?.getValue()?.length || 0,
        total_lines: model?.getLineCount() || 0
      });
    });

    // Scroll events
    editor.onDidScrollChange((e) => {
      addEvent({
        event_type: 'scroll_change',
        scroll_top: e.scrollTop,
        scroll_left: e.scrollLeft,
        scroll_width: e.scrollWidth,
        scroll_height: e.scrollHeight
      });
    });

    // Focus events
    editor.onDidFocusEditorText(() => {
      addEvent({
        event_type: 'editor_focus',
        focus_type: 'text_area'
      });
    });

    editor.onDidBlurEditorText(() => {
      addEvent({
        event_type: 'editor_blur',
        focus_type: 'text_area'
      });
    });
  };

  // Window focus/blur tracking
  useEffect(() => {
    const handleFocus = () => {
      addEvent({
        event_type: 'window_focus'
      });
    };

    const handleBlur = () => {
      addEvent({
        event_type: 'window_blur'
      });
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (eventBufferRef.current.length > 0) {
        sendBatch();
      }
      if (isRecording) {
        stopVideoRecording();
      }
    };
  }, []);

  // Periodic batch sending
  useEffect(() => {
    const interval = setInterval(() => {
      if (eventBufferRef.current.length > 0) {
        sendBatch();
      }
    }, 30000); // Every 30 seconds

    return () => clearInterval(interval);
  }, []);

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div 
      className="editor-container" 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onClick={handleMouseClick}
    >
      <div className="editor-header">
        <div className="header-left">
          <h2>Enhanced Code Editor - Full Session Recording</h2>
          <div className="session-info">
            Session: {sessionId.substring(0, 8)}... | Events: {eventCount}
            {isRecording && (
              <span className="recording-indicator">
                🔴 Recording {formatDuration(recordingDuration)}
              </span>
            )}
          </div>
        </div>
        <div className="header-right">
          <div className="recording-controls">
            {!isRecording ? (
              <button 
                className="btn btn-record" 
                onClick={startVideoRecording}
                title="Start screen recording"
              >
                🎥 Start Recording
              </button>
            ) : (
              <button 
                className="btn btn-stop" 
                onClick={stopVideoRecording}
                title="Stop screen recording"
              >
                ⏹️ Stop Recording
              </button>
            )}
          </div>
          <button className="btn btn-replay" onClick={onViewReplay}>
            View Replay
          </button>
        </div>
      </div>
      <div className="editor-wrapper">
        <Editor
          height="100%"
          defaultLanguage="javascript"
          defaultValue="// Enhanced Code Editor with Full Session Recording
// Every keystroke, mouse movement, and interaction is captured
// Video recording available for complete session analysis

function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

console.log(fibonacci(10));

// Try typing, selecting text, scrolling, and using various editor features
// All interactions are being recorded for analysis"
          theme="vs-dark"
          onMount={handleEditorDidMount}
          options={{
            fontSize: 14,
            minimap: { enabled: true },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            wordWrap: 'on'
          }}
        />
      </div>
      
      {/* Mouse position indicator (for debugging) */}
      <div className="mouse-indicator" style={{
        position: 'absolute',
        top: mousePosition.y - 5,
        left: mousePosition.x - 5,
        width: 10,
        height: 10,
        backgroundColor: 'red',
        borderRadius: '50%',
        pointerEvents: 'none',
        opacity: 0.5,
        display: isRecording ? 'block' : 'none'
      }} />
    </div>
  );
};

export default EnhancedCodeEditor;