"""Trip tracking model matching `trip_details`."""
from datetime import datetime, timezone

from app.extensions import db


class TripDetails(db.Model):
    __tablename__ = "trip_details"

    id = db.Column(db.BigInteger, primary_key=True)
    booking_id = db.Column(
        db.BigInteger,
        db.ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    driver_arrival_at = db.Column(db.DateTime(timezone=True), nullable=True)
    vehicle_verified_at = db.Column(db.DateTime(timezone=True), nullable=True)
    trip_started_at = db.Column(db.DateTime(timezone=True), nullable=True)
    trip_completed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    starting_odometer = db.Column(db.Integer, nullable=True)
    ending_odometer = db.Column(db.Integer, nullable=True)
    distance_km = db.Column(db.Integer, nullable=True)
    estimated_duration_minutes = db.Column(db.Integer, nullable=False, default=120)
    actual_duration_minutes = db.Column(db.Integer, nullable=True)
    customer_odometer_confirmed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    driver_odometer_confirmed_at = db.Column(db.DateTime(timezone=True), nullable=True)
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

    booking = db.relationship("Booking", back_populates="trip_details")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "driver_arrival_at": self.driver_arrival_at.isoformat() if self.driver_arrival_at else None,
            "vehicle_verified_at": self.vehicle_verified_at.isoformat() if self.vehicle_verified_at else None,
            "trip_started_at": self.trip_started_at.isoformat() if self.trip_started_at else None,
            "trip_completed_at": self.trip_completed_at.isoformat() if self.trip_completed_at else None,
            "starting_odometer": self.starting_odometer,
            "ending_odometer": self.ending_odometer,
            "distance_km": self.distance_km,
            "estimated_duration_minutes": self.estimated_duration_minutes,
            "actual_duration_minutes": self.actual_duration_minutes,
            "customer_odometer_confirmed_at": (
                self.customer_odometer_confirmed_at.isoformat()
                if self.customer_odometer_confirmed_at
                else None
            ),
            "driver_odometer_confirmed_at": (
                self.driver_odometer_confirmed_at.isoformat()
                if self.driver_odometer_confirmed_at
                else None
            ),
        }
