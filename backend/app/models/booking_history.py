"""Booking status history model matching `booking_status_history`."""
from datetime import datetime, timezone

from app.extensions import db


class BookingStatusHistory(db.Model):
    __tablename__ = "booking_status_history"
    __table_args__ = (
        db.CheckConstraint(
            "previous_status IS NULL OR previous_status IN ('pending', 'assigned', "
            "'accepted', 'arrived', 'rejected', 'in_progress', 'completed', 'cancelled')",
            name="booking_status_history_previous_status_check",
        ),
        db.CheckConstraint(
            "new_status IN ('pending', 'assigned', 'accepted', 'arrived', 'rejected', "
            "'in_progress', 'completed', 'cancelled')",
            name="booking_status_history_new_status_check",
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    booking_id = db.Column(
        db.BigInteger,
        db.ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    previous_status = db.Column(db.String(20), nullable=True)
    new_status = db.Column(db.String(20), nullable=False)
    changed_by = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    booking = db.relationship("Booking", back_populates="status_history")
    actor = db.relationship("User", foreign_keys=[changed_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "previous_status": self.previous_status,
            "new_status": self.new_status,
            "changed_by": self.changed_by,
            "changed_by_name": self.actor.full_name if self.actor else None,
            "changed_by_role": self.actor.role if self.actor else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
