"""Payment model matching `payments` (UPI & Cash dual confirmation)."""
from datetime import datetime, timezone

from app.extensions import db

VALID_PAYMENT_METHODS = ("upi", "cash")
VALID_PAYMENT_STATUSES = (
    "unpaid",
    "customer_confirmed",
    "driver_confirmed",
    "paid",
    "disputed",
)


class Payment(db.Model):
    __tablename__ = "payments"

    id = db.Column(db.BigInteger, primary_key=True)
    booking_id = db.Column(
        db.BigInteger,
        db.ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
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
    payment_method = db.Column(db.String(20), nullable=True)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    upi_id_snapshot = db.Column(db.String(120), nullable=True)
    transaction_reference = db.Column(db.String(120), nullable=True)
    customer_confirmed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    driver_confirmed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    payment_status = db.Column(
        db.String(25), nullable=False, default="unpaid", index=True
    )
    dispute_reason = db.Column(db.Text, nullable=True)
    resolution_notes = db.Column(db.Text, nullable=True)
    resolved_by = db.Column(
        db.BigInteger, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolved_at = db.Column(db.DateTime(timezone=True), nullable=True)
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

    booking = db.relationship("Booking", back_populates="payment")
    customer = db.relationship("User", foreign_keys=[customer_id])
    driver = db.relationship("User", foreign_keys=[driver_id])
    resolver = db.relationship("User", foreign_keys=[resolved_by])

    def to_dict(self, include_booking_info: bool = False) -> dict:
        data = {
            "id": self.id,
            "booking_id": self.booking_id,
            "customer_id": self.customer_id,
            "driver_id": self.driver_id,
            "payment_method": self.payment_method,
            "amount": float(self.amount),
            "upi_id_snapshot": self.upi_id_snapshot,
            "transaction_reference": self.transaction_reference,
            "customer_confirmed_at": (
                self.customer_confirmed_at.isoformat() if self.customer_confirmed_at else None
            ),
            "driver_confirmed_at": (
                self.driver_confirmed_at.isoformat() if self.driver_confirmed_at else None
            ),
            "payment_status": self.payment_status,
            "dispute_reason": self.dispute_reason,
            "resolution_notes": self.resolution_notes,
            "resolved_by": self.resolved_by,
            "resolved_by_name": self.resolver.full_name if self.resolver else None,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_booking_info and self.booking:
            data["customer_name"] = self.customer.full_name if self.customer else None
            data["driver_name"] = self.driver.full_name if self.driver else None
            data["pickup_location"] = self.booking.pickup_location
            data["destination"] = self.booking.destination
        return data
