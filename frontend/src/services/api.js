import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: `${API_BASE_URL}/api/v1`,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const createSession = async (consent) => {
  try {
    const response = await api.post('/sessions', { consent });
    return response.data;
  } catch (error) {
    console.error('API Error - Create Session:', error);
    throw error;
  }
};

export const sendEventBatch = async (sessionId, events) => {
  try {
    const response = await api.post('/events/batch', {
      session_id: sessionId,
      events: events,
      batch_timestamp: new Date().toISOString()
    });
    return response.data;
  } catch (error) {
    console.error('API Error - Send Event Batch:', error);
    throw error;
  }
};

export const getSessionEvents = async (sessionId) => {
  try {
    const response = await api.get(`/events/${sessionId}`);
    return response.data;
  } catch (error) {
    console.error('API Error - Get Session Events:', error);
    throw error;
  }
};

export const getSessionStats = async (sessionId) => {
  try {
    const response = await api.get(`/events/${sessionId}/stats`);
    return response.data;
  } catch (error) {
    console.error('API Error - Get Session Stats:', error);
    throw error;
  }
};

export const endSession = async (sessionId) => {
  try {
    const response = await api.put(`/sessions/${sessionId}/end`);
    return response.data;
  } catch (error) {
    console.error('API Error - End Session:', error);
    throw error;
  }
};

export const getSessionReplayData = async (sessionId) => {
  try {
    console.log('Making API call to:', `/events/${sessionId}/replay`);
    const response = await api.get(`/events/${sessionId}/replay`);
    console.log('API Response:', response.data);
    return response.data;
  } catch (error) {
    console.error('API Error - Get Replay Data:', error);
    console.error('Full error:', error.response?.data || error.message);
    throw error;
  }
};

export const listSessions = async () => {
  try {
    const response = await api.get('/all-sessions');
    return response.data;
  } catch (error) {
    console.error('API Error - List Sessions:', error);
    throw error;
  }
};

export const sendVideoChunk = async (sessionId, videoBlob) => {
  try {
    const formData = new FormData();
    formData.append('video', videoBlob, `session-${sessionId}-${Date.now()}.webm`);
    formData.append('session_id', sessionId);
    formData.append('timestamp', new Date().toISOString());

    const response = await api.post('/videos/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 300000, // 5 minutes timeout for video upload
    });
    return response.data;
  } catch (error) {
    console.error('API Error - Send Video Chunk:', error);
    throw error;
  }
};

export const getSessionVideo = async (sessionId) => {
  try {
    const response = await api.get(`/videos/${sessionId}`, {
      responseType: 'blob'
    });
    return response.data;
  } catch (error) {
    console.error('API Error - Get Session Video:', error);
    throw error;
  }
};

export const listSessionVideos = async (sessionId) => {
  try {
    const response = await api.get(`/videos/${sessionId}/list`);
    return response.data;
  } catch (error) {
    console.error('API Error - List Session Videos:', error);
    throw error;
  }
};

export default api;