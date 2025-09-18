import React, { useState, useEffect } from 'react';
import ConsentScreen from './components/ConsentScreen';
import CodeEditor from './components/CodeEditor';
import EnhancedCodeEditor from './components/EnhancedCodeEditor';
import SessionList from './components/SessionList';
import ReplayViewer from './components/ReplayViewer';
import VideoAnalysisViewer from './components/VideoAnalysisViewer';
import { createSession } from './services/api';

function App() {
  const [sessionId, setSessionId] = useState(null);
  const [hasConsent, setHasConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentView, setCurrentView] = useState('consent'); // 'consent', 'editor', 'enhanced-editor', 'sessions', 'replay', 'video-analysis'
  const [replaySessionId, setReplaySessionId] = useState(null);
  const [editorMode, setEditorMode] = useState('enhanced'); // 'basic' or 'enhanced'

  const handleConsent = async (consent) => {
    setLoading(true);
    try {
      const response = await createSession(consent);
      if (consent && response.session_id) {
        setSessionId(response.session_id);
        setHasConsent(true);
        setCurrentView(editorMode === 'enhanced' ? 'enhanced-editor' : 'editor');
      } else {
        // User declined consent
        alert('Consent is required to use the code editor.');
      }
    } catch (error) {
      console.error('Failed to create session:', error);
      alert('Failed to create session. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleViewReplay = () => {
    setCurrentView('sessions');
  };

  const handleSelectSession = (selectedSessionId, viewType = 'replay') => {
    setReplaySessionId(selectedSessionId);
    setCurrentView(viewType); // 'replay' or 'video-analysis'
  };

  const handleBackToEditor = () => {
    setCurrentView(editorMode === 'enhanced' ? 'enhanced-editor' : 'editor');
  };

  const handleBackToSessions = () => {
    setCurrentView('sessions');
    setReplaySessionId(null);
  };

  const handleSwitchEditorMode = () => {
    const newMode = editorMode === 'basic' ? 'enhanced' : 'basic';
    setEditorMode(newMode);
    setCurrentView(newMode === 'enhanced' ? 'enhanced-editor' : 'editor');
  };

  if (loading) {
    return <div className="loading">Creating session...</div>;
  }

  switch (currentView) {
    case 'consent':
      return <ConsentScreen onConsent={handleConsent} />;
    
    case 'editor':
      return (
        <div>
          <div className="editor-mode-switcher">
            <button onClick={handleSwitchEditorMode} className="btn btn-secondary">
              Switch to Enhanced Editor (Video Recording)
            </button>
          </div>
          <CodeEditor 
            sessionId={sessionId} 
            onViewReplay={handleViewReplay}
          />
        </div>
      );
    
    case 'enhanced-editor':
      return (
        <div>
          <div className="editor-mode-switcher">
            <button onClick={handleSwitchEditorMode} className="btn btn-secondary">
              Switch to Basic Editor
            </button>
          </div>
          <EnhancedCodeEditor 
            sessionId={sessionId} 
            onViewReplay={handleViewReplay}
          />
        </div>
      );
    
    case 'sessions':
      return (
        <SessionList 
          onSelectSession={handleSelectSession}
          onBack={handleBackToEditor}
        />
      );
    
    case 'replay':
      return (
        <ReplayViewer 
          sessionId={replaySessionId}
          onBack={handleBackToSessions}
        />
      );
    
    case 'video-analysis':
      return (
        <VideoAnalysisViewer 
          sessionId={replaySessionId}
          onBack={handleBackToSessions}
        />
      );
    
    default:
      return <ConsentScreen onConsent={handleConsent} />;
  }
}

export default App;