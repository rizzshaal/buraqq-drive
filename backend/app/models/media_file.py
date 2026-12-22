"""Private media file metadata model matching `media_files`."""
from datetime import datetime, timezone

from app.extensions import db

VALID_ENTITY_TYPES = ("driver_doc", "vehicle", "trip", "user_avatar")
VALID_CATEGORIES = {
    "driver_doc": {"profile_photo", "license_front", "license_back", "id_document"},
    "vehicle": {"front", "rear", "left", "right", "plate"},
    "trip": {"start_condition", "start_odometer", "end_odometer", "damage"},
    "user_avatar": {"avatar"},
}


class MediaFile(db.Model):
    __tablename__ = "media_files"

    id = db.Column(db.BigInteger, primary_key=True)
    owner_user_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    entity_type = db.Column(db.String(25), nullable=False)
    entity_id = db.Column(db.BigInteger, nullable=False)
    category = db.Column(db.String(40), nullable=False)
    stored_filename = db.Column(db.String(120), nullable=False, unique=True)
    original_filename = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(80), nullable=False)
    file_size = db.Column(db.Integer, nullable=False)
    uploaded_by = db.Column(
        db.BigInteger, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    uploader = db.relationship("User", foreign_keys=[uploaded_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "owner_user_id": self.owner_user_id,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "category": self.category,
            "original_filename": self.original_filename,
            "mime_type": self.mime_type,
            "file_size": self.file_size,
            "uploaded_by": self.uploaded_by,
            "uploaded_by_name": self.uploader.full_name if self.uploader else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "url": f"/api/media/{self.id}/file",
        }
