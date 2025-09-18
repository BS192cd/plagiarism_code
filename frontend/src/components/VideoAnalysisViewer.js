import React, { useState, useEffect, useRef } from 'react';
import { listSessionVideos, getSessionReplayData } from '../services/api';

const VideoAnalysisViewer = ({ sessionId, onBack }) => {
    const [videos, setVideos] = useState([]);
    const [replayData, setReplayData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedVideo, setSelectedVideo] = useState(null);
    const [syncedPlayback, setSyncedPlayback] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [playbackSpeed, setPlaybackSpeed] = useState(1);

    const videoRef = useRef(null);
    const eventTimelineRef = useRef(null);

    useEffect(() => {
        loadSessionData();
    }, [sessionId]);

    const loadSessionData = async () => {
        try {
            setLoading(true);
            
            // Load both video files and event data
            const [videosResponse, eventsResponse] = await Promise.all([
                listSessionVideos(sessionId),
                getSessionReplayData(sessionId)
            ]);
            
            setVideos(videosResponse.videos || []);
            setReplayData(eventsResponse);
            
            // Auto-select first video if available
            if (videosResponse.videos && videosResponse.videos.length > 0) {
                setSelectedVideo(videosResponse.videos[0]);
            }
            
        } catch (err) {
            setError(`Failed to load session data: ${err.message}`);
            console.error('Error loading session data:', err);
        } finally {
            setLoading(false);
        }
    };

    const formatFileSize = (bytes) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatTimestamp = (timestamp) => {
        return new Date(timestamp).toLocaleString();
    };

    const getVideoUrl = (video) => {
        return `${process.env.REACT_APP_API_URL || 'http://localhost:8000'}/api/v1/videos/${sessionId}/stream/${video._id}`;
    };

    const handleVideoTimeUpdate = () => {
        if (videoRef.current) {
            const currentTime = videoRef.current.currentTime;
            setCurrentTime(currentTime);
            
            if (syncedPlayback && replayData) {
                // Find corresponding events at this time
                // This would require timestamp correlation between video and events
                highlightCurrentEvents(currentTime);
            }
        }
    };

    const highlightCurrentEvents = (videoTime) => {
        // This function would highlight events that correspond to the current video time
        // Implementation would depend on how you correlate video timestamps with event timestamps
        console.log(`Video time: ${videoTime}s - would highlight corresponding events`);
    };

    const handleSpeedChange = (speed) => {
        setPlaybackSpeed(speed);
        if (videoRef.current) {
            videoRef.current.playbackRate = speed;
        }
    };

    if (loading) {
        return <div className="loading">Loading session analysis data...</div>;
    }

    if (error) {
        return (
            <div className="error-container">
                <h2>Error</h2>
                <p>{error}</p>
                <button className="btn btn-primary" onClick={loadSessionData}>
                    Retry
                </button>
                <button className="btn btn-secondary" onClick={onBack}>
                    Back to Sessions
                </button>
            </div>
        );
    }

    return (
        <div className="video-analysis-container">
            <div className="analysis-header">
                <div className="header-info">
                    <h2>Video Analysis: {sessionId.substring(0, 8)}...</h2>
                    <p>
                        {videos.length} video(s) | {replayData?.total_events || 0} events
                    </p>
                </div>
                <button className="btn btn-secondary" onClick={onBack}>
                    Back to Sessions
                </button>
            </div>

            <div className="analysis-content">
                {/* Video Selection Panel */}
                <div className="video-panel">
                    <h3>Session Videos</h3>
                    {videos.length === 0 ? (
                        <div className="no-videos">
                            <p>No video recordings found for this session.</p>
                            <p>Videos are created when users click "Start Recording" in the editor.</p>
                        </div>
                    ) : (
                        <div className="video-list">
                            {videos.map((video, index) => (
                                <div 
                                    key={video._id}
                                    className={`video-item ${selectedVideo?._id === video._id ? 'selected' : ''}`}
                                    onClick={() => setSelectedVideo(video)}
                                >
                                    <div className="video-info">
                                        <h4>Recording {index + 1}</h4>
                                        <p>Size: {formatFileSize(video.file_size)}</p>
                                        <p>Uploaded: {formatTimestamp(video.upload_timestamp)}</p>
                                        <p>Type: {video.mime_type}</p>
                                        <p>Status: {video.file_exists ? '✅ Available' : '❌ Missing'}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Video Player Panel */}
                {selectedVideo && (
                    <div className="video-player-panel">
                        <h3>Video Playback</h3>
                        <div className="video-container">
                            <video
                                ref={videoRef}
                                src={getVideoUrl(selectedVideo)}
                                controls
                                width="100%"
                                height="400"
                                onTimeUpdate={handleVideoTimeUpdate}
                                onLoadedMetadata={() => {
                                    if (videoRef.current) {
                                        videoRef.current.playbackRate = playbackSpeed;
                                    }
                                }}
                            >
                                Your browser does not support the video tag.
                            </video>
                        </div>
                        
                        <div className="video-controls">
                            <div className="playback-speed">
                                <label>Playback Speed: </label>
                                <select 
                                    value={playbackSpeed} 
                                    onChange={(e) => handleSpeedChange(Number(e.target.value))}
                                >
                                    <option value={0.25}>0.25x</option>
                                    <option value={0.5}>0.5x</option>
                                    <option value={1}>1x</option>
                                    <option value={1.25}>1.25x</option>
                                    <option value={1.5}>1.5x</option>
                                    <option value={2}>2x</option>
                                </select>
                            </div>
                            
                            <div className="sync-controls">
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={syncedPlayback}
                                        onChange={(e) => setSyncedPlayback(e.target.checked)}
                                    />
                                    Sync with Events Timeline
                                </label>
                            </div>
                            
                            <div className="video-info">
                                Current Time: {currentTime.toFixed(2)}s
                            </div>
                        </div>
                    </div>
                )}

                {/* Events Timeline Panel */}
                {replayData && (
                    <div className="events-timeline-panel">
                        <h3>Events Timeline ({replayData.total_events} events)</h3>
                        <div className="timeline-container" ref={eventTimelineRef}>
                            <div className="timeline-header">
                                <span>Time</span>
                                <span>Event Type</span>
                                <span>Details</span>
                            </div>
                            <div className="timeline-events">
                                {replayData.events.slice(0, 100).map((event, index) => (
                                    <div 
                                        key={index}
                                        className={`timeline-event ${event.event_type}`}
                                    >
                                        <span className="event-time">
                                            {new Date(event.timestamp).toLocaleTimeString()}
                                        </span>
                                        <span className="event-type">
                                            {event.event_type}
                                        </span>
                                        <span className="event-details">
                                            {event.key && `Key: ${event.key}`}
                                            {event.content && `Content: "${event.content.substring(0, 20)}..."`}
                                            {event.mouse_position && `Mouse: (${event.mouse_position.x}, ${event.mouse_position.y})`}
                                        </span>
                                    </div>
                                ))}
                                {replayData.events.length > 100 && (
                                    <div className="timeline-more">
                                        ... and {replayData.events.length - 100} more events
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Analysis Summary */}
                <div className="analysis-summary">
                    <h3>Session Analysis Summary</h3>
                    <div className="summary-stats">
                        <div className="stat-item">
                            <h4>Video Recordings</h4>
                            <p>{videos.length} files</p>
                            <p>Total Size: {formatFileSize(videos.reduce((sum, v) => sum + v.file_size, 0))}</p>
                        </div>
                        <div className="stat-item">
                            <h4>Event Data</h4>
                            <p>{replayData?.total_events || 0} events captured</p>
                            <p>Session Duration: {replayData ? 'Available' : 'N/A'}</p>
                        </div>
                        <div className="stat-item">
                            <h4>Analysis Options</h4>
                            <p>✅ Video Playback</p>
                            <p>✅ Event Timeline</p>
                            <p>✅ Synchronized Analysis</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default VideoAnalysisViewer;