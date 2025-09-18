import React, { useRef, useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import { sendEventBatch } from '../services/api';

const CodeEditor = ({ sessionId, onViewReplay }) => {
  const editorRef = useRef(null);
  const eventBufferRef = useRef([]);
  const batchTimeoutRef = useRef(null);
  const [eventCount, setEventCount] = useState(0);

  const BATCH_SIZE = 50;
  const BATCH_TIMEOUT = 5000; // 5 seconds

  const addEvent = (event) => {
    eventBufferRef.current.push({
      ...event,
      timestamp: new Date().toISOString()
    });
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
      console.log(`Sent batch of ${events.length} events`);
    } catch (error) {
      console.error('Failed to send event batch:', error);
      // Could implement retry logic here
    }
  };

  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;

    // Capture keydown events
    editor.onKeyDown((e) => {
      const position = editor.getPosition();
      const selection = editor.getSelection();
      
      addEvent({
        event_type: 'keydown',
        key: e.code,
        key_code: e.keyCode,
        cursor_position: position ? {
          line: position.lineNumber,
          column: position.column
        } : null,
        selection_range: selection ? {
          start_line: selection.startLineNumber,
          start_column: selection.startColumn,
          end_line: selection.endLineNumber,
          end_column: selection.endColumn
        } : null
      });
    });

    // Capture keyup events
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

    // Capture paste events
    editor.onDidPaste((e) => {
      const position = editor.getPosition();
      
      addEvent({
        event_type: 'paste',
        content: e.range ? editor.getModel().getValueInRange(e.range) : '',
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
  };

  // Send remaining events when component unmounts
  useEffect(() => {
    return () => {
      if (eventBufferRef.current.length > 0) {
        sendBatch();
      }
    };
  }, []);

  // Periodic batch sending for long sessions
  useEffect(() => {
    const interval = setInterval(() => {
      if (eventBufferRef.current.length > 0) {
        sendBatch();
      }
    }, 30000); // Every 30 seconds

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="editor-container">
      <div className="editor-header">
        <div className="header-left">
          <h2>Code Editor - Plagiarism Detection System</h2>
          <div className="session-info">
            Session: {sessionId.substring(0, 8)}... | Events captured: {eventCount}
          </div>
        </div>
        <div className="header-right">
          <button className="btn btn-replay" onClick={onViewReplay}>
            View Replay
          </button>
        </div>
      </div>
      <div className="editor-wrapper">
        <Editor
          height="100%"
          defaultLanguage="javascript"
          defaultValue="// Welcome to the AI-powered plagiarism detection system
// Start typing your code here...

function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

console.log(fibonacci(10));"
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
    </div>
  );
};

export default CodeEditor;