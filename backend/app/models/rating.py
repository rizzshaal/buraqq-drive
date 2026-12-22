"""Two-way rating model matching `ratings`."""
from datetime import datetime, timezone

from app.extensions import db


class Rating(db.Model):
    __tablename__ = "ratings"
    __table_args__ = (
        db.UniqueConstraint("booking_id", "reviewer_id", name="uq_ratings_booking_reviewer"),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    booking_id = db.Column(
        db.BigInteger,
        db.ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reviewer_id = db.Column(
        db.BigInteger, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    reviewee_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reviewer_role = db.Column(db.String(20), nullable=False)
    overall_rating = db.Column(db.Integer, nullable=False)
    # Customer -> Driver sub-ratings
    punctuality = db.Column(db.Integer, nullable=True)
    driving_quality = db.Column(db.Integer, nullable=True)
    professionalism = db.Column(db.Integer, nullable=True)
    # Driver -> Customer sub-ratings
    behaviour = db.Column(db.Integer, nullable=True)
    communication = db.Column(db.Integer, nullable=True)
    cooperation = db.Column(db.Integer, nullable=True)
    review = db.Column(db.Text, nullable=True)
    reported = db.Column(db.Boolean, nullable=False, default=False, index=True)
    report_reason = db.Column(db.Text, nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    booking = db.relationship("Booking", back_populates="ratings")
    reviewer = db.relationship("User", foreign_keys=[reviewer_id])
    reviewee = db.relationship("User", foreign_keys=[reviewee_id])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "reviewer_id": self.reviewer_id,
            "reviewer_name": self.reviewer.full_name if self.reviewer else None,
            "reviewee_id": self.reviewee_id,
            "reviewee_name": self.reviewee.full_name if self.reviewee else None,
            "reviewer_role": self.reviewer_role,
            "overall_rating": self.overall_rating,
            "punctuality": self.punctuality,
            "driving_quality": self.driving_quality,
            "professionalism": self.professionalism,
            "behaviour": self.behaviour,
            "communication": self.communication,
            "cooperation": self.cooperation,
            "review": self.review,
            "reported": self.reported,
            "report_reason": self.report_reason,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
