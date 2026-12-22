"""Per-driver booking offer tracking matching `driver_booking_requests`."""
from datetime import datetime, timezone

from app.extensions import db

VALID_REQUEST_STATUSES = ("pending", "accepted", "rejected", "expired")


class DriverBookingRequest(db.Model):
    __tablename__ = "driver_booking_requests"
    __table_args__ = (
        db.UniqueConstraint("booking_id", "driver_id", name="uq_driver_booking_request"),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    booking_id = db.Column(
        db.BigInteger,
        db.ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    driver_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    is_preferred = db.Column(db.Boolean, nullable=False, default=False)
    status = db.Column(db.String(20), nullable=False, default="pending", index=True)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=True)
    responded_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    booking = db.relationship("Booking", foreign_keys=[booking_id])
    driver = db.relationship("User", foreign_keys=[driver_id])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "driver_id": self.driver_id,
            "is_preferred": self.is_preferred,
            "status": self.status,
            "expires_at": self.expires_at.isoformat() if self.expires_at else None,
            "responded_at": self.responded_at.isoformat() if self.responded_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
