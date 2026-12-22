"""Two-way rating endpoints (Customer <-> Driver)."""
from flask import Blueprint, g, jsonify
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.booking import Booking
from app.models.rating import Rating
from app.services.booking_service import get_average_rating
from app.services.notification_service import notify_user
from app.utils.auth_decorators import auth_required
from app.utils.validators import clean_string, get_json_body

ratings_bp = Blueprint("ratings", __name__, url_prefix="/api/ratings")


def _parse_star(value, field_name, required=False):
    if value is None or value == "":
        if required:
            return None, f"{field_name} is required."
        return None, None
    try:
        num = int(value)
    except (TypeError, ValueError):
        return None, f"{field_name} must be an integer between 1 and 5."
    if num < 1 or num > 5:
        return None, f"{field_name} must be between 1 and 5."
    return num, None


@ratings_bp.route("/", methods=["POST"])
@ratings_bp.route("", methods=["POST"])
@auth_required
def submit_rating():
    user = g.current_user
    if user.role not in ("customer", "driver"):
        return jsonify({"error": "Only customers and drivers can submit trip ratings."}), 403

    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    try:
        booking_id = int(data.get("booking_id"))
    except (TypeError, ValueError):
        return jsonify({"error": "Valid booking_id is required."}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.status != "completed":
        return jsonify({"error": "Ratings can only be submitted after trip completion."}), 400
    if not booking.driver_id:
        return jsonify({"error": "Booking has no assigned driver."}), 400

    if user.role == "customer":
        if booking.customer_id != user.id:
            return jsonify({"error": "You can only rate drivers from your own bookings."}), 403
        reviewee_id = booking.driver_id
    else:
        if booking.driver_id != user.id:
            return jsonify({"error": "You can only rate customers from your assigned trips."}), 403
        reviewee_id = booking.customer_id

    if Rating.query.filter_by(booking_id=booking.id, reviewer_id=user.id).first():
        return jsonify({"error": "You have already rated this booking."}), 409

    overall, err = _parse_star(data.get("overall_rating"), "Overall rating", required=True)
    if err:
        return jsonify({"error": err}), 400

    review = None
    if data.get("review"):
        if not isinstance(data.get("review"), str) or len(data["review"].strip()) > 1000:
            return jsonify({"error": "Review text must not exceed 1000 characters."}), 400
        review = data["review"].strip() or None

    rating = Rating(
        booking_id=booking.id,
        reviewer_id=user.id,
        reviewee_id=reviewee_id,
        reviewer_role=user.role,
        overall_rating=overall,
        review=review,
    )

    if user.role == "customer":
        for field in ("punctuality", "driving_quality", "professionalism"):
            val, f_err = _parse_star(data.get(field), field.replace("_", " ").title())
            if f_err:
                return jsonify({"error": f_err}), 400
            setattr(rating, field, val)
    else:
        for field in ("behaviour", "communication", "cooperation"):
            val, f_err = _parse_star(data.get(field), field.replace("_", " ").title())
            if f_err:
                return jsonify({"error": f_err}), 400
            setattr(rating, field, val)

    try:
        db.session.add(rating)
        notify_user(
            reviewee_id,
            f"New Rating Received — Booking #{booking.id}",
            f"{user.full_name} rated you {overall}/5 stars.",
            booking.id,
        )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "You have already rated this booking."}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not save rating."}), 500

    return jsonify({
        "message": "Thank you! Your rating has been submitted.",
        "rating": rating.to_dict(),
    }), 201


@ratings_bp.route("/me", methods=["GET"])
@auth_required
def my_ratings():
    received = (
        Rating.query.filter_by(reviewee_id=g.current_user.id)
        .order_by(Rating.created_at.desc())
        .all()
    )
    return jsonify({
        "average_rating": get_average_rating(g.current_user.id),
        "count": len(received),
        "ratings": [r.to_dict() for r in received],
    }), 200


@ratings_bp.route("/<int:rating_id>/report", methods=["POST"])
@auth_required
def report_rating(rating_id: int):
    data = get_json_body() or {}
    reason = clean_string(data.get("reason"), min_len=3, max_len=500)
    if not reason:
        return jsonify({"error": "Please provide a reason for reporting this review."}), 400

    rating = db.session.get(Rating, rating_id)
    if not rating:
        return jsonify({"error": "Rating not found."}), 404
    if g.current_user.id not in (rating.reviewee_id, rating.reviewer_id) and g.current_user.role != "admin":
        return jsonify({"error": "Access denied."}), 403

    try:
        rating.reported = True
        rating.report_reason = reason
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not report rating."}), 500

    return jsonify({"message": "Feedback reported for administrator review."}), 200
