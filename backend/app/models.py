from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime


class KeystrokeEvent(BaseModel):
    timestamp: datetime
    event_type: str  # 'keydown', 'keyup', 'paste'
    key: Optional[str] = None
    key_code: Optional[int] = None
    content: Optional[str] = None  # For paste events
    cursor_position: Optional[Dict[str, int]] = None
    selection_range: Optional[Dict[str, Any]] = None


class EventBatch(BaseModel):
    session_id: str
    events: List[KeystrokeEvent]
    batch_timestamp: datetime = Field(default_factory=datetime.utcnow)


class Session(BaseModel):
    session_id: str = Field(..., unique=True)
    user_consent: bool
    start_time: datetime = Field(default_factory=datetime.utcnow)
    end_time: Optional[datetime] = None
    metadata: Optional[Dict[str, Any]] = None


class StoredEventBatch(BaseModel):
    session_id: str
    events: List[KeystrokeEvent]
    batch_timestamp: datetime
    created_at: datetime = Field(default_factory=datetime.utcnow)


class VideoMetadata(BaseModel):
    session_id: str
    filename: str
    original_filename: str
    file_path: str
    file_size: int
    mime_type: str
    upload_timestamp: datetime
    created_at: datetime = Field(default_factory=datetime.utcnow)
    duration_seconds: Optional[float] = None
    resolution: Optional[Dict[str, int]] = None  # {"width": 1920, "height": 1080}
    frame_rate: Optional[float] = None