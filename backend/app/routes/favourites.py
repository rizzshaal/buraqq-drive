"""Customer favourite drivers endpoints (protects private driver contact details)."""
from flask import Blueprint, g, jsonify
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.booking import Booking
from app.models.driver import DriverProfile
from app.models.favourite import CustomerFavourite
from app.models.media_file import MediaFile
from app.models.user import User
from app.services.availability_service import has_active_booking
from app.services.booking_service import get_average_rating
from app.utils.auth_decorators import role_required
from app.utils.validators import get_json_body

favourites_bp = Blueprint("favourites", __name__, url_prefix="/api/favourites")


def _serialize_driver_card(driver_user: User, is_favourite: bool = True) -> dict:
    """Return safe public-facing driver info (NO private phone, email, or identity docs)."""
    profile = driver_user.driver_profile
    photo_id = None
    if profile:
        photo = (
            MediaFile.query.filter_by(
                entity_type="driver_doc",
                entity_id=profile.id,
                category="profile_photo",
            )
            .order_by(MediaFile.created_at.desc())
            .first()
        )
        photo_id = photo.id if photo else None

    completed_trips = Booking.query.filter_by(
        driver_id=driver_user.id, status="completed"
    ).count()
    active_busy = has_active_booking(driver_user.id)

    is_available_now = bool(
        driver_user.account_status == "active"
        and profile
        and profile.verification_status == "approved"
        and profile.availability_status == "available"
        and not active_busy
    )

    return {
        "driver_id": driver_user.id,
        "driver_profile_id": profile.id if profile else None,
        "full_name": driver_user.full_name,
        "profile_photo_id": photo_id,
        "experience_years": profile.experience_years if profile else 0,
        "verification_status": profile.verification_status if profile else "pending",
        "availability_status": (
            "busy" if active_busy else (profile.availability_status if profile else "offline")
        ),
        "is_available_now": is_available_now,
        "completed_trips": completed_trips,
        "average_rating": get_average_rating(driver_user.id),
        "is_favourite": is_favourite,
    }


@favourites_bp.route("/", methods=["GET"])
@favourites_bp.route("", methods=["GET"])
@role_required("customer")
def list_favourites():
    rows = (
        CustomerFavourite.query.filter_by(customer_id=g.current_user.id)
        .order_by(CustomerFavourite.created_at.desc())
        .all()
    )
    drivers = []
    for row in rows:
        if row.driver and row.driver.role == "driver":
            drivers.append(_serialize_driver_card(row.driver, is_favourite=True))
    return jsonify({"favourites": drivers, "count": len(drivers)}), 200


@favourites_bp.route("/eligible-drivers", methods=["GET"])
@role_required("customer")
def list_eligible_drivers():
    """Return currently verified, active, available drivers (privacy-safe) for customer choice."""
    fav_ids = {
        r.driver_id
        for r in CustomerFavourite.query.filter_by(customer_id=g.current_user.id).all()
    }
    profiles = (
        DriverProfile.query.join(User, DriverProfile.user_id == User.id)
        .filter(
            User.account_status == "active",
            DriverProfile.verification_status == "approved",
            DriverProfile.availability_status == "available",
        )
        .all()
    )
    drivers = [_serialize_driver_card(p.user, is_favourite=(p.user_id in fav_ids)) for p in profiles]
    available_now = [d for d in drivers if d["is_available_now"]]
    return jsonify({"drivers": available_now, "count": len(available_now)}), 200


@favourites_bp.route("/", methods=["POST"])
@favourites_bp.route("", methods=["POST"])
@role_required("customer")
def add_favourite():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400
    try:
        driver_id = int(data.get("driver_id"))
    except (TypeError, ValueError):
        return jsonify({"error": "Valid driver_id is required."}), 400

    driver_user = db.session.get(User, driver_id)
    if not driver_user or driver_user.role != "driver":
        return jsonify({"error": "Driver not found."}), 404

    existing = CustomerFavourite.query.filter_by(
        customer_id=g.current_user.id, driver_id=driver_id
    ).first()
    if existing:
        return jsonify({
            "message": "Driver is already in your favourites.",
            "driver": _serialize_driver_card(driver_user, is_favourite=True),
        }), 200

    try:
        fav = CustomerFavourite(customer_id=g.current_user.id, driver_id=driver_id)
        db.session.add(fav)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"message": "Driver is already in your favourites."}), 200
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not add favourite driver."}), 500

    return jsonify({
        "message": f"{driver_user.full_name} added to your favourite drivers.",
        "driver": _serialize_driver_card(driver_user, is_favourite=True),
    }), 201


@favourites_bp.route("/<int:driver_id>", methods=["DELETE"])
@role_required("customer")
def remove_favourite(driver_id: int):
    fav = CustomerFavourite.query.filter_by(
        customer_id=g.current_user.id, driver_id=driver_id
    ).first()
    if not fav:
        return jsonify({"error": "Driver is not in your favourites."}), 404

    try:
        db.session.delete(fav)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not remove favourite driver."}), 500

    return jsonify({"message": "Driver removed from favourites."}), 200
