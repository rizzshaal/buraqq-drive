"""Admin-configurable pricing model matching `pricing_config`."""
from datetime import datetime, timezone

from app.extensions import db


class PricingConfig(db.Model):
    __tablename__ = "pricing_config"

    id = db.Column(db.BigInteger, primary_key=True)
    minimum_hours = db.Column(db.Integer, nullable=False, default=2)
    minimum_charge = db.Column(db.Numeric(10, 2), nullable=False, default=300.00)
    additional_hourly_rate = db.Column(db.Numeric(10, 2), nullable=False, default=100.00)
    upi_id = db.Column(db.String(120), nullable=False, default="buraqqdrive@upi")
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    effective_from = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_by = db.Column(
        db.BigInteger, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    editor = db.relationship("User", foreign_keys=[updated_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "minimum_hours": self.minimum_hours,
            "minimum_charge": float(self.minimum_charge),
            "additional_hourly_rate": float(self.additional_hourly_rate),
            "upi_id": self.upi_id,
            "is_active": self.is_active,
            "effective_from": self.effective_from.isoformat() if self.effective_from else None,
            "updated_by": self.updated_by,
            "updated_by_name": self.editor.full_name if self.editor else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
