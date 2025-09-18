from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.responses import FileResponse, StreamingResponse
from app.database import get_database
from app.models import VideoMetadata
from typing import List
import os
import uuid
from datetime import datetime
import aiofiles
import mimetypes

router = APIRouter()

# Configure video storage directory
VIDEO_STORAGE_DIR = os.getenv("VIDEO_STORAGE_DIR", "/app/videos")
os.makedirs(VIDEO_STORAGE_DIR, exist_ok=True)

@router.post("/upload")
async def upload_video(
    video: UploadFile = File(...),
    session_id: str = Form(...),
    timestamp: str = Form(...),
    db=Depends(get_database)
):
    """Upload a video recording for a session"""
    try:
        # Verify session exists
        session = await db.sessions.find_one({"session_id": session_id})
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        
        # Generate unique filename
        file_extension = os.path.splitext(video.filename)[1] or '.webm'
        unique_filename = f"{session_id}_{uuid.uuid4()}{file_extension}"
        file_path = os.path.join(VIDEO_STORAGE_DIR, unique_filename)
        
        # Save video file
        async with aiofiles.open(file_path, 'wb') as f:
            content = await video.read()
            await f.write(content)
        
        # Store video metadata in database
        video_metadata = VideoMetadata(
            session_id=session_id,
            filename=unique_filename,
            original_filename=video.filename,
            file_path=file_path,
            file_size=len(content),
            mime_type=video.content_type or 'video/webm',
            upload_timestamp=datetime.fromisoformat(timestamp.replace('Z', '+00:00')),
            created_at=datetime.utcnow()
        )
        
        result = await db.video_metadata.insert_one(video_metadata.model_dump())
        
        return {
            "message": "Video uploaded successfully",
            "video_id": str(result.inserted_id),
            "filename": unique_filename,
            "file_size": len(content),
            "session_id": session_id
        }
        
    except HTTPException:
        raise
    except Exception as e:
        # Clean up file if database operation fails
        if 'file_path' in locals() and os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Failed to upload video: {str(e)}")


@router.get("/{session_id}/list")
async def list_session_videos(session_id: str, db=Depends(get_database)):
    """List all videos for a session"""
    try:
        videos = []
        async for video in db.video_metadata.find({"session_id": session_id}).sort("upload_timestamp", 1):
            video["_id"] = str(video["_id"])
            # Check if file still exists
            file_exists = os.path.exists(video["file_path"])
            video["file_exists"] = file_exists
            videos.append(video)
        
        return {
            "session_id": session_id,
            "videos": videos,
            "total_videos": len(videos)
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list videos: {str(e)}")


@router.get("/{session_id}/download/{video_id}")
async def download_video(session_id: str, video_id: str, db=Depends(get_database)):
    """Download a specific video file"""
    try:
        # Get video metadata
        from bson import ObjectId
        video_metadata = await db.video_metadata.find_one({
            "_id": ObjectId(video_id),
            "session_id": session_id
        })
        
        if not video_metadata:
            raise HTTPException(status_code=404, detail="Video not found")
        
        file_path = video_metadata["file_path"]
        
        if not os.path.exists(file_path):
            raise HTTPException(status_code=404, detail="Video file not found on disk")
        
        # Determine content type
        content_type = video_metadata.get("mime_type", "video/webm")
        if not content_type:
            content_type, _ = mimetypes.guess_type(file_path)
            content_type = content_type or "video/webm"
        
        return FileResponse(
            path=file_path,
            media_type=content_type,
            filename=video_metadata.get("original_filename", video_metadata["filename"])
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to download video: {str(e)}")


@router.get("/{session_id}/stream/{video_id}")
async def stream_video(session_id: str, video_id: str, db=Depends(get_database)):
    """Stream a video file for in-browser playback"""
    try:
        # Get video metadata
        from bson import ObjectId
        video_metadata = await db.video_metadata.find_one({
            "_id": ObjectId(video_id),
            "session_id": session_id
        })
        
        if not video_metadata:
            raise HTTPException(status_code=404, detail="Video not found")
        
        file_path = video_metadata["file_path"]
        
        if not os.path.exists(file_path):
            raise HTTPException(status_code=404, detail="Video file not found on disk")
        
        def iterfile(file_path: str):
            with open(file_path, mode="rb") as file_like:
                yield from file_like
        
        content_type = video_metadata.get("mime_type", "video/webm")
        
        return StreamingResponse(
            iterfile(file_path),
            media_type=content_type,
            headers={
                "Accept-Ranges": "bytes",
                "Content-Length": str(video_metadata["file_size"])
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to stream video: {str(e)}")


@router.delete("/{session_id}/{video_id}")
async def delete_video(session_id: str, video_id: str, db=Depends(get_database)):
    """Delete a video file and its metadata"""
    try:
        # Get video metadata
        from bson import ObjectId
        video_metadata = await db.video_metadata.find_one({
            "_id": ObjectId(video_id),
            "session_id": session_id
        })
        
        if not video_metadata:
            raise HTTPException(status_code=404, detail="Video not found")
        
        # Delete file from disk
        file_path = video_metadata["file_path"]
        if os.path.exists(file_path):
            os.remove(file_path)
        
        # Delete metadata from database
        await db.video_metadata.delete_one({
            "_id": ObjectId(video_id),
            "session_id": session_id
        })
        
        return {
            "message": "Video deleted successfully",
            "video_id": video_id,
            "session_id": session_id
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete video: {str(e)}")


@router.get("/{session_id}/analytics")
async def get_video_analytics(session_id: str, db=Depends(get_database)):
    """Get analytics for session videos"""
    try:
        # Get all videos for the session
        videos = []
        total_size = 0
        total_duration = 0
        
        async for video in db.video_metadata.find({"session_id": session_id}):
            videos.append(video)
            total_size += video.get("file_size", 0)
            # Note: Duration would need to be extracted from video metadata
            # This would require additional video processing libraries
        
        # Get session events for comparison
        event_count = 0
        async for batch in db.event_batches.find({"session_id": session_id}):
            event_count += len(batch.get("events", []))
        
        return {
            "session_id": session_id,
            "video_count": len(videos),
            "total_file_size": total_size,
            "total_file_size_mb": round(total_size / (1024 * 1024), 2),
            "event_count": event_count,
            "videos": [
                {
                    "video_id": str(video["_id"]),
                    "filename": video["filename"],
                    "file_size": video["file_size"],
                    "upload_time": video["upload_timestamp"],
                    "mime_type": video.get("mime_type", "unknown")
                }
                for video in videos
            ]
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get analytics: {str(e)}")