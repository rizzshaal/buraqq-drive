"""Booking model matching the PostgreSQL `bookings` table (v2)."""
from datetime import datetime, timezone

from app.extensions import db

VALID_BOOKING_STATUSES = (
    "pending",
    "assigned",
    "accepted",
    "arrived",
    "rejected",
    "in_progress",
    "completed",
    "cancelled",
)


class Booking(db.Model):
    __tablename__ = "bookings"
    __table_args__ = (
        db.CheckConstraint(
            "status IN ('pending', 'assigned', 'accepted', 'arrived', 'rejected', "
            "'in_progress', 'completed', 'cancelled')",
            name="bookings_status_check",
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    customer_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    driver_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    preferred_driver_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    booking_type = db.Column(db.String(20), nullable=False, default="scheduled", index=True)
    request_expires_at = db.Column(db.DateTime(timezone=True), nullable=True)
    vehicle_id = db.Column(
        db.BigInteger,
        db.ForeignKey("vehicles.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    contact_name = db.Column(db.String(120), nullable=True)
    contact_phone = db.Column(db.String(30), nullable=True)
    pickup_location = db.Column(db.String(255), nullable=False)
    pickup_instructions = db.Column(db.Text, nullable=True)
    destination = db.Column(db.String(255), nullable=False)
    scheduled_at = db.Column(db.DateTime(timezone=True), nullable=False, index=True)
    instructions = db.Column(db.Text, nullable=True)
    estimated_duration_hours = db.Column(db.Integer, nullable=False, default=2)

    # Immutable pricing snapshot preserved for historical invoices
    pricing_config_id = db.Column(
        db.BigInteger, db.ForeignKey("pricing_config.id", ondelete="SET NULL"), nullable=True
    )
    snapshot_min_hours = db.Column(db.Integer, nullable=False, default=2)
    snapshot_min_charge = db.Column(db.Numeric(10, 2), nullable=False, default=300.00)
    snapshot_extra_hourly_rate = db.Column(db.Numeric(10, 2), nullable=False, default=100.00)
    estimated_fare = db.Column(db.Numeric(10, 2), nullable=False, default=300.00)
    billable_extra_hours = db.Column(db.Integer, nullable=False, default=0)
    final_fare = db.Column(db.Numeric(10, 2), nullable=True)

    status = db.Column(db.String(20), nullable=False, default="pending", index=True)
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

    customer = db.relationship(
        "User", back_populates="customer_bookings", foreign_keys=[customer_id]
    )
    driver = db.relationship(
        "User", back_populates="assigned_bookings", foreign_keys=[driver_id]
    )
    preferred_driver = db.relationship("User", foreign_keys=[preferred_driver_id])
    vehicle = db.relationship("Vehicle", foreign_keys=[vehicle_id])
    trip_details = db.relationship(
        "TripDetails", back_populates="booking", uselist=False, cascade="all, delete-orphan"
    )
    payment = db.relationship(
        "Payment", back_populates="booking", uselist=False, cascade="all, delete-orphan"
    )
    ratings = db.relationship(
        "Rating", back_populates="booking", cascade="all, delete-orphan"
    )
    status_history = db.relationship(
        "BookingStatusHistory",
        back_populates="booking",
        cascade="all, delete-orphan",
        order_by="BookingStatusHistory.created_at.asc(), BookingStatusHistory.id.asc()",
    )

    def to_dict(self, include_history: bool = False) -> dict:
        driver_info = None
        if self.driver:
            # Protect private driver contact details unless booking is accepted/active/completed
            share_contact = self.status in ("accepted", "arrived", "in_progress", "completed")
            driver_info = {
                "id": self.driver.id,
                "full_name": self.driver.full_name,
                "phone": self.driver.phone if share_contact else None,
                "email": self.driver.email if share_contact else None,
            }
            if self.driver.driver_profile:
                driver_info["license_number"] = self.driver.driver_profile.license_number
                driver_info["experience_years"] = (
                    self.driver.driver_profile.experience_years
                )
                driver_info["availability_status"] = (
                    self.driver.driver_profile.availability_status
                )
                driver_info["verification_status"] = (
                    self.driver.driver_profile.verification_status
                )

        customer_info = None
        if self.customer:
            customer_info = {
                "id": self.customer.id,
                "full_name": self.contact_name or self.customer.full_name,
                "account_name": self.customer.full_name,
                "email": self.customer.email,
                "phone": self.contact_phone or self.customer.phone,
            }

        data = {
            "id": self.id,
            "customer_id": self.customer_id,
            "driver_id": self.driver_id,
            "preferred_driver_id": self.preferred_driver_id,
            "preferred_driver_name": self.preferred_driver.full_name if self.preferred_driver else None,
            "booking_type": self.booking_type or "scheduled",
            "request_expires_at": self.request_expires_at.isoformat() if self.request_expires_at else None,
            "vehicle_id": self.vehicle_id,
            "contact_name": self.contact_name,
            "contact_phone": self.contact_phone,
            "pickup_location": self.pickup_location,
            "pickup_instructions": self.pickup_instructions,
            "destination": self.destination,
            "scheduled_at": self.scheduled_at.isoformat() if self.scheduled_at else None,
            "instructions": self.instructions,
            "estimated_duration_hours": self.estimated_duration_hours,
            "pricing_snapshot": {
                "minimum_hours": self.snapshot_min_hours,
                "minimum_charge": float(self.snapshot_min_charge),
                "additional_hourly_rate": float(self.snapshot_extra_hourly_rate),
            },
            "estimated_fare": float(self.estimated_fare),
            "billable_extra_hours": self.billable_extra_hours,
            "final_fare": float(self.final_fare) if self.final_fare is not None else None,
            "status": self.status,
            "customer": customer_info,
            "driver": driver_info,
            "vehicle": self.vehicle.to_dict() if self.vehicle else None,
            "trip_details": self.trip_details.to_dict() if self.trip_details else None,
            "payment": self.payment.to_dict() if self.payment else None,
            "ratings": [r.to_dict() for r in self.ratings] if self.ratings else [],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_history:
            data["history"] = [entry.to_dict() for entry in self.status_history]
        return data
