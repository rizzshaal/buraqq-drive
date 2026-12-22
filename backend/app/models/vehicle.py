"""Vehicle model matching the PostgreSQL `vehicles` table."""
from datetime import datetime, timezone

from app.extensions import db

VALID_TRANSMISSIONS = ("manual", "automatic")
VALID_CATEGORIES = ("Hatchback", "Sedan", "SUV", "MUV", "Luxury", "EV", "Other")


class Vehicle(db.Model):
    __tablename__ = "vehicles"
    __table_args__ = (
        db.CheckConstraint(
            "transmission_type IN ('manual', 'automatic')",
            name="vehicles_transmission_type_check",
        ),
        db.UniqueConstraint(
            "customer_id", "registration_number", name="uq_vehicles_customer_reg"
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    customer_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    manufacturer = db.Column(db.String(80), nullable=False)
    model = db.Column(db.String(80), nullable=False)
    category = db.Column(db.String(40), nullable=False)
    registration_number = db.Column(db.String(30), nullable=False)
    colour = db.Column(db.String(40), nullable=False)
    transmission_type = db.Column(db.String(20), nullable=False)
    is_default = db.Column(db.Boolean, nullable=False, default=False)
    notes = db.Column(db.Text, nullable=True)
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

    customer = db.relationship("User", foreign_keys=[customer_id])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "manufacturer": self.manufacturer,
            "model": self.model,
            "category": self.category,
            "registration_number": self.registration_number,
            "colour": self.colour,
            "transmission_type": self.transmission_type,
            "is_default": self.is_default,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
