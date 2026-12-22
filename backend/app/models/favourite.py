"""Customer favourite drivers model matching `customer_favourites`."""
from datetime import datetime, timezone

from app.extensions import db


class CustomerFavourite(db.Model):
    __tablename__ = "customer_favourites"
    __table_args__ = (
        db.UniqueConstraint("customer_id", "driver_id", name="uq_customer_favourite_driver"),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    customer_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    driver_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    customer = db.relationship("User", foreign_keys=[customer_id])
    driver = db.relationship("User", foreign_keys=[driver_id])
