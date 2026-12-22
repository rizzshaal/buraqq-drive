"""User model matching the PostgreSQL `users` table."""
from datetime import datetime, timezone

from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db

VALID_ROLES = ("customer", "driver", "admin")
VALID_ACCOUNT_STATUSES = ("active", "inactive")


class User(db.Model):
    __tablename__ = "users"
    __table_args__ = (
        db.CheckConstraint(
            "role IN ('customer', 'driver', 'admin')",
            name="users_role_check",
        ),
        db.CheckConstraint(
            "account_status IN ('active', 'inactive')",
            name="users_account_status_check",
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True, index=True)
    phone = db.Column(db.String(30), nullable=False)
    address = db.Column(db.Text, nullable=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, index=True)
    account_status = db.Column(
        db.String(20), nullable=False, default="active", index=True
    )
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

    driver_profile = db.relationship(
        "DriverProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    customer_bookings = db.relationship(
        "Booking",
        back_populates="customer",
        foreign_keys="Booking.customer_id",
        lazy="dynamic",
    )
    assigned_bookings = db.relationship(
        "Booking",
        back_populates="driver",
        foreign_keys="Booking.driver_id",
        lazy="dynamic",
    )

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self, include_driver_profile: bool = False) -> dict:
        from app.models.media_file import MediaFile

        avatar = (
            MediaFile.query.filter_by(
                entity_type="user_avatar", entity_id=self.id, category="avatar"
            )
            .order_by(MediaFile.created_at.desc())
            .first()
        )
        data = {
            "id": self.id,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "address": self.address,
            "avatar_id": avatar.id if avatar else None,
            "role": self.role,
            "account_status": self.account_status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_driver_profile and self.role == "driver" and self.driver_profile:
            data["driver_profile"] = self.driver_profile.to_dict()
        return data
