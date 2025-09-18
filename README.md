# AI-Powered Plagiarism Detection System

A web application that captures user keystrokes and paste actions in an online code editor, stores them in a database, and analyzes them for suspicious behavior patterns.

## Tech Stack

- **Backend**: FastAPI (Python) with MongoDB (via motor)
- **Frontend**: React with Monaco Editor and Axios
- **Database**: MongoDB
- **Containerization**: Docker & Docker Compose

## Project Structure

```
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py              # FastAPI application entry point
│   │   ├── database.py          # MongoDB connection and configuration
│   │   ├── models.py            # Pydantic models for data validation
│   │   └── routers/
│   │       ├── __init__.py
│   │       ├── events.py        # Event handling endpoints
│   │       └── sessions.py      # Session management endpoints
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── components/
│   │   │   ├── ConsentScreen.js # User consent interface
│   │   │   └── CodeEditor.js    # Monaco editor with event capture
│   │   ├── services/
│   │   │   └── api.js           # API service functions
│   │   ├── App.js               # Main application component
│   │   ├── index.js             # React entry point
│   │   └── index.css            # Global styles
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml           # Multi-container orchestration
└── README.md
```

## Features

### Current Implementation
1. **Consent Screen**: Users must agree to data collection before accessing the editor
2. **Session Management**: Each user session is tracked with unique IDs
3. **Event Capture**: Captures keystrokes, paste actions, cursor movements, and selections
4. **Batch Processing**: Events are batched and sent to the backend efficiently
5. **Data Storage**: All events are stored in MongoDB with session correlation
6. **Real-time Monitoring**: Live event count display in the editor

### Planned Features
- Event replay functionality
- Feature extraction from keystroke patterns
- Machine learning analysis for plagiarism detection
- Behavioral pattern recognition
- Suspicious activity alerts

## Quick Start

### Prerequisites
- Docker and Docker Compose installed
- Ports 3000, 8000, and 27017 available

### Running the Application

1. **Clone and navigate to the project directory**
2. **Start all services with Docker Compose:**
   ```bash
   docker-compose up --build
   ```

3. **Access the application:**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8000
   - API Documentation: http://localhost:8000/docs
   - MongoDB: localhost:27017

### Development Mode

To run individual services for development:

**Backend:**
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm start
```

**MongoDB:**
```bash
docker run -d -p 27017:27017 --name plagiarism_db \
  -e MONGO_INITDB_ROOT_USERNAME=admin \
  -e MONGO_INITDB_ROOT_PASSWORD=password123 \
  mongo:7.0
```

## API Endpoints

### Sessions
- `POST /api/v1/sessions` - Create a new session with consent
- `GET /api/v1/sessions/{session_id}` - Get session details
- `PUT /api/v1/sessions/{session_id}/end` - End a session

### Events
- `POST /api/v1/events/batch` - Store a batch of keystroke events
- `GET /api/v1/events/{session_id}` - Get all events for a session
- `GET /api/v1/events/{session_id}/stats` - Get event statistics for a session

## Data Models

### KeystrokeEvent
- `timestamp`: Event occurrence time
- `event_type`: 'keydown', 'keyup', or 'paste'
- `key`: Key identifier (for keyboard events)
- `key_code`: Numeric key code
- `content`: Pasted content (for paste events)
- `cursor_position`: Current cursor location
- `selection_range`: Selected text range

### Session
- `session_id`: Unique session identifier
- `user_consent`: Boolean consent flag
- `start_time`: Session start timestamp
- `end_time`: Session end timestamp (optional)
- `metadata`: Additional session information

## Environment Variables

### Backend
- `MONGODB_URL`: MongoDB connection string
- `CORS_ORIGINS`: Allowed CORS origins (comma-separated)

### Frontend
- `REACT_APP_API_URL`: Backend API base URL

## Security Considerations

- User consent is required and verified for all data collection
- CORS is properly configured to prevent unauthorized access
- MongoDB is configured with authentication
- All sensitive data is properly validated using Pydantic models

## Next Steps

1. **Event Replay System**: Build functionality to replay user sessions
2. **Feature Extraction**: Implement algorithms to extract behavioral features
3. **ML Pipeline**: Develop machine learning models for plagiarism detection
4. **Analytics Dashboard**: Create admin interface for analyzing patterns
5. **Real-time Alerts**: Implement suspicious behavior detection

## Troubleshooting

### Common Issues

1. **Port conflicts**: Ensure ports 3000, 8000, and 27017 are available
2. **MongoDB connection**: Check that MongoDB container is running and accessible
3. **CORS errors**: Verify CORS_ORIGINS environment variable includes frontend URL
4. **Build failures**: Ensure Docker has sufficient resources allocated

### Logs
```bash
# View all service logs
docker-compose logs

# View specific service logs
docker-compose logs backend
docker-compose logs frontend
docker-compose logs mongodb
```

## Contributing

1. Follow the existing code structure and naming conventions
2. Add proper error handling and logging
3. Include tests for new functionality
4. Update documentation for any API changes
5. Ensure security best practices are maintained