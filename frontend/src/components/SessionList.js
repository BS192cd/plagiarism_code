import React, { useState, useEffect } from 'react';
import { listSessions } from '../services/api';

const SessionList = ({ onSelectSession, onBack }) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      setLoading(true);
      const data = await listSessions();
      setSessions(data.sessions);
    } catch (err) {
      setError('Failed to load sessions');
      console.error('Error loading sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const formatDuration = (startTime, endTime) => {
    if (!endTime) return 'Active';
    const duration = new Date(endTime) - new Date(startTime);
    const minutes = Math.floor(duration / 60000);
    const seconds = Math.floor((duration % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  if (loading) {
    return <div className="loading">Loading sessions...</div>;
  }

  if (error) {
    return (
      <div className="error-container">
        <h2>Error</h2>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={loadSessions}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="session-list-container">
      <div className="session-list-header">
        <h1>Session Replay</h1>
        <p>Select a session to replay and analyze coding behavior</p>
        <button className="btn btn-secondary" onClick={onBack}>
          Back to Editor
        </button>
      </div>

      <div className="sessions-grid">
        {sessions.length === 0 ? (
          <div className="no-sessions">
            <h3>No Sessions Found</h3>
            <p>Start coding in the editor to create sessions for replay.</p>
          </div>
        ) : (
          sessions.map((session) => (
            <div key={session.session_id} className="session-card">
              <div className="session-header">
                <h3>Session {session.session_id.substring(0, 8)}...</h3>
                <span className={`status ${session.end_time ? 'completed' : 'active'}`}>
                  {session.end_time ? 'Completed' : 'Active'}
                </span>
              </div>
              
              <div className="session-details">
                <div className="detail-row">
                  <span className="label">Started:</span>
                  <span className="value">{formatDate(session.start_time)}</span>
                </div>
                
                <div className="detail-row">
                  <span className="label">Duration:</span>
                  <span className="value">
                    {formatDuration(session.start_time, session.end_time)}
                  </span>
                </div>
                
                <div className="detail-row">
                  <span className="label">Events:</span>
                  <span className="value">{session.event_count}</span>
                </div>
                
                <div className="detail-row">
                  <span className="label">Consent:</span>
                  <span className={`value ${session.user_consent ? 'granted' : 'denied'}`}>
                    {session.user_consent ? 'Granted' : 'Denied'}
                  </span>
                </div>
              </div>
              
              <div className="session-actions">
                <button 
                  className="btn btn-primary"
                  onClick={() => onSelectSession(session.session_id, 'replay')}
                  disabled={session.event_count === 0}
                >
                  {session.event_count === 0 ? 'No Events' : 'Event Replay'}
                </button>
                <button 
                  className="btn btn-secondary"
                  onClick={() => onSelectSession(session.session_id, 'video-analysis')}
                  disabled={session.event_count === 0}
                >
                  Video Analysis
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default SessionList;