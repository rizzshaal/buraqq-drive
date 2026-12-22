"""Public driver profiles (for customers) and limited customer profiles (for drivers/admin)."""
from flask import Blueprint, g, jsonify

from app.extensions import db
from app.models.booking import Booking
from app.models.favourite import CustomerFavourite
from app.models.media_file import MediaFile
from app.models.rating import Rating
from app.models.user import User
from app.services.availability_service import has_active_booking
from app.services.booking_service import get_average_rating
from app.utils.auth_decorators import auth_required

profiles_bp = Blueprint("profiles", __name__, url_prefix="/api/profiles")


def _get_avatar_id(user_obj: User):
    avatar = (
        MediaFile.query.filter_by(
            entity_type="user_avatar", entity_id=user_obj.id, category="avatar"
        )
        .order_by(MediaFile.created_at.desc())
        .first()
    )
    if avatar:
        return avatar.id
    if user_obj.role == "driver" and user_obj.driver_profile:
        doc_photo = (
            MediaFile.query.filter_by(
                entity_type="driver_doc",
                entity_id=user_obj.driver_profile.id,
                category="profile_photo",
            )
            .order_by(MediaFile.created_at.desc())
            .first()
        )
        return doc_photo.id if doc_photo else None
    return None


@profiles_bp.route("/drivers/<int:driver_user_id>", methods=["GET"])
@auth_required
def get_public_driver_profile(driver_user_id: int):
    """Return ONLY approved public info for a driver (never phone, email, licence #, address, or docs)."""
    driver_user = db.session.get(User, driver_user_id)
    if not driver_user or driver_user.role != "driver":
        return jsonify({"error": "Driver not found."}), 404

    dp = driver_user.driver_profile
    completed_trips = Booking.query.filter_by(
        driver_id=driver_user.id, status="completed"
    ).count()
    busy_now = has_active_booking(driver_user.id)

    is_available_now = bool(
        driver_user.account_status == "active"
        and dp
        and dp.verification_status == "approved"
        and dp.availability_status == "available"
        and not busy_now
    )

    reviews = (
        Rating.query.filter_by(reviewee_id=driver_user.id)
        .order_by(Rating.created_at.desc())
        .limit(20)
        .all()
    )
    is_fav = False
    if g.current_user.role == "customer":
        is_fav = (
            CustomerFavourite.query.filter_by(
                customer_id=g.current_user.id, driver_id=driver_user.id
            ).first()
            is not None
        )

    unavailable_reason = None
    if driver_user.account_status != "active":
        unavailable_reason = "This driver account is currently inactive."
    elif not dp or dp.verification_status != "approved":
        unavailable_reason = "This driver is awaiting administrator verification."
    elif busy_now:
        unavailable_reason = "This driver is currently on an active trip."
    elif dp.availability_status != "available":
        unavailable_reason = f"This driver is currently {dp.availability_status}."

    return jsonify({
        "driver": {
            "driver_id": driver_user.id,
            "full_name": driver_user.full_name,
            "avatar_id": _get_avatar_id(driver_user),
            "verification_status": dp.verification_status if dp else "pending",
            "availability_status": (
                "busy" if busy_now else (dp.availability_status if dp else "offline")
            ),
            "is_available_now": is_available_now,
            "unavailable_reason": unavailable_reason,
            "experience_years": dp.experience_years if dp else 0,
            "bio": dp.bio if dp else None,
            "previous_experience": dp.previous_experience if dp else None,
            "languages_spoken": dp.languages_spoken if dp else None,
            "service_areas": dp.service_areas if dp else None,
            "completed_trips": completed_trips,
            "average_rating": get_average_rating(driver_user.id),
            "review_count": Rating.query.filter_by(reviewee_id=driver_user.id).count(),
            "member_since": driver_user.created_at.isoformat() if driver_user.created_at else None,
            "is_favourite": is_fav,
        },
        "reviews": [r.to_dict() for r in reviews],
    }), 200


@profiles_bp.route("/customers/<int:customer_id>", methods=["GET"])
@auth_required
def get_limited_customer_profile(customer_id: int):
    """Return limited customer profile ONLY to admin, the customer, or a driver linked via booking."""
    customer = db.session.get(User, customer_id)
    if not customer or customer.role != "customer":
        return jsonify({"error": "Customer not found."}), 404

    viewer = g.current_user
    if viewer.role == "customer" and viewer.id != customer.id:
        return jsonify({"error": "Access denied."}), 403

    if viewer.role == "driver":
        has_link = (
            Booking.query.filter(
                Booking.customer_id == customer.id,
                (Booking.driver_id == viewer.id) | (Booking.status == "pending"),
            ).first()
            is not None
        )
        if not has_link:
            return jsonify({"error": "You can only view profiles of customers on your bookings."}), 403

    completed = Booking.query.filter_by(customer_id=customer.id, status="completed").count()
    reviews = (
        Rating.query.filter_by(reviewee_id=customer.id)
        .order_by(Rating.created_at.desc())
        .limit(15)
        .all()
    )

    return jsonify({
        "customer": {
            "customer_id": customer.id,
            "full_name": customer.full_name,
            "avatar_id": _get_avatar_id(customer),
            "account_status": customer.account_status,
            "member_since": customer.created_at.isoformat() if customer.created_at else None,
            "completed_bookings": completed,
            "average_rating": get_average_rating(customer.id),
            "review_count": Rating.query.filter_by(reviewee_id=customer.id).count(),
        },
        "reviews": [r.to_dict() for r in reviews],
    }), 200
