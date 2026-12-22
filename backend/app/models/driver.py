"""Driver profile model matching the PostgreSQL `driver_profiles` table (v3)."""
from datetime import datetime, timezone

from app.extensions import db

VALID_AVAILABILITY = ("available", "busy", "offline")
VALID_VERIFICATION = (
    "not_submitted",
    "pending",
    "approved",
    "rejected",
    "resubmission_required",
)


class DriverProfile(db.Model):
    __tablename__ = "driver_profiles"
    __table_args__ = (
        db.CheckConstraint(
            "experience_years >= 0 AND experience_years <= 80",
            name="driver_profiles_experience_years_check",
        ),
        db.CheckConstraint(
            "availability_status IN ('available', 'busy', 'offline')",
            name="driver_profiles_availability_status_check",
        ),
        db.CheckConstraint(
            "verification_status IN ('not_submitted', 'pending', 'approved', 'rejected', 'resubmission_required')",
            name="driver_profiles_verification_status_check",
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    user_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    license_number = db.Column(db.String(80), nullable=False, unique=True)
    license_expiry_date = db.Column(db.Date, nullable=True)
    address = db.Column(db.Text, nullable=True)
    bio = db.Column(db.Text, nullable=True)
    previous_experience = db.Column(db.Text, nullable=True)
    languages_spoken = db.Column(db.String(255), nullable=True)
    service_areas = db.Column(db.String(255), nullable=True)
    experience_years = db.Column(db.Integer, nullable=False, default=0)
    availability_status = db.Column(
        db.String(20), nullable=False, default="offline", index=True
    )
    manual_offline = db.Column(db.Boolean, nullable=False, default=False)
    verification_status = db.Column(
        db.String(30), nullable=False, default="pending", index=True
    )
    rejection_reason = db.Column(db.Text, nullable=True)
    verification_notes = db.Column(db.Text, nullable=True)
    submitted_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    user = db.relationship("User", back_populates="driver_profile")

    def to_dict(self, include_user: bool = False) -> dict:
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "license_number": self.license_number,
            "license_expiry_date": (
                self.license_expiry_date.isoformat() if self.license_expiry_date else None
            ),
            "address": self.address,
            "bio": self.bio,
            "previous_experience": self.previous_experience,
            "languages_spoken": self.languages_spoken,
            "service_areas": self.service_areas,
            "experience_years": self.experience_years,
            "availability_status": self.availability_status,
            "verification_status": self.verification_status,
            "rejection_reason": self.rejection_reason,
            "verification_notes": self.verification_notes,
            "submitted_at": self.submitted_at.isoformat() if self.submitted_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_user and self.user:
            data["user"] = self.user.to_dict()
        return data
