"""Driver endpoints: profile, verification, earnings, availability, open jobs, trip tracking."""
from datetime import date, datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.booking import Booking, VALID_BOOKING_STATUSES
from app.models.driver import DriverProfile, VALID_AVAILABILITY
from app.models.driver_request import DriverBookingRequest
from app.models.payment import Payment
from app.models.rating import Rating
from app.models.trip_detail import TripDetails
from app.services.availability_service import (
    get_active_booking_for_driver,
    get_effective_availability_status,
    mark_driver_busy,
    recalculate_driver_availability,
    set_driver_manual_availability,
)
from app.services.booking_service import (
    BookingTransitionError,
    DRIVER_ALLOWED_TRANSITIONS,
    get_average_rating,
    record_status_change,
    transition_booking_status,
)
from app.services.notification_service import notify_user
from app.services.pricing_service import (
    calculate_fare_from_minutes,
    get_active_pricing_config,
)
from app.utils.auth_decorators import role_required
from app.utils.validators import clean_string, get_json_body, is_valid_phone

driver_bp = Blueprint("driver", __name__, url_prefix="/api/driver")


def _get_or_create_trip(booking: Booking) -> TripDetails:
    if booking.trip_details:
        return booking.trip_details
    trip = TripDetails(
        booking_id=booking.id,
        estimated_duration_minutes=booking.estimated_duration_hours * 60,
    )
    db.session.add(trip)
    db.session.flush()
    return trip


@driver_bp.route("/profile", methods=["GET"])
@role_required("driver")
def get_driver_profile():
    user = g.current_user
    if not user.driver_profile:
        return jsonify({"error": "Driver profile not found."}), 404
    return jsonify({
        "user": user.to_dict(include_driver_profile=True),
        "driver_profile": user.driver_profile.to_dict(),
        "average_rating": get_average_rating(user.id),
    }), 200


@driver_bp.route("/profile", methods=["PUT"])
@role_required("driver")
def update_driver_profile():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    forbidden = {"role", "account_status", "verification_status", "password_hash", "email", "id", "user_id"}
    if forbidden.intersection(data.keys()):
        return jsonify({
            "error": "You are not allowed to modify restricted driver or account fields."
        }), 403

    user = g.current_user
    profile = user.driver_profile
    if not profile:
        return jsonify({"error": "Driver profile not found."}), 404

    updated = False
    license_changed = False

    if "full_name" in data:
        full_name = clean_string(data.get("full_name"), min_len=2, max_len=120)
        if not full_name:
            return jsonify({"error": "Full name must be between 2 and 120 characters."}), 400
        user.full_name = full_name
        updated = True

    if "phone" in data:
        phone = clean_string(data.get("phone"), min_len=7, max_len=30)
        if not phone or not is_valid_phone(phone):
            return jsonify({"error": "Please provide a valid phone number."}), 400
        user.phone = phone
        updated = True

    if "license_number" in data:
        lic = clean_string(data.get("license_number"), min_len=3, max_len=80)
        if not lic:
            return jsonify({"error": "Driving license number must be between 3 and 80 characters."}), 400
        lic = lic.upper()
        if lic != profile.license_number:
            duplicate = DriverProfile.query.filter_by(license_number=lic).first()
            if duplicate and duplicate.id != profile.id:
                return jsonify({"error": "This driving license number is already registered."}), 409
            profile.license_number = lic
            if profile.verification_status == "approved":
                profile.verification_status = "pending"
                license_changed = True
            updated = True

    if "experience_years" in data:
        try:
            exp = int(data.get("experience_years"))
        except (TypeError, ValueError):
            return jsonify({"error": "Experience years must be a whole number."}), 400
        if exp < 0 or exp > 80:
            return jsonify({"error": "Experience years must be between 0 and 80."}), 400
        profile.experience_years = exp
        updated = True

    for field, max_len in (
        ("bio", 1000),
        ("previous_experience", 1000),
        ("languages_spoken", 255),
        ("service_areas", 255),
    ):
        if field in data:
            val = data.get(field)
            if val is None or (isinstance(val, str) and not val.strip()):
                setattr(profile, field, None)
                updated = True
            elif isinstance(val, str) and len(val.strip()) <= max_len:
                setattr(profile, field, val.strip())
                updated = True
            else:
                return jsonify({"error": f"{field.replace('_', ' ').title()} must not exceed {max_len} characters."}), 400

    if not updated:
        return jsonify({"error": "No valid fields provided to update."}), 400

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "This driving license number is already registered."}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update driver profile."}), 500

    message = "Driver profile updated successfully."
    if license_changed:
        message += " Verification status has been reset to pending for admin review."

    return jsonify({
        "message": message,
        "user": user.to_dict(include_driver_profile=True),
        "driver_profile": profile.to_dict(),
    }), 200


@driver_bp.route("/verification", methods=["PUT"])
@role_required("driver")
def submit_verification():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    user = g.current_user
    profile = user.driver_profile
    if not profile:
        return jsonify({"error": "Driver profile not found."}), 404

    full_name = clean_string(data.get("full_name"), min_len=2, max_len=120)
    phone = clean_string(data.get("phone"), min_len=7, max_len=30)
    address = clean_string(data.get("address"), min_len=5, max_len=500)
    lic = clean_string(data.get("license_number"), min_len=3, max_len=80)
    raw_expiry = (data.get("license_expiry_date") or "").strip()

    if not full_name:
        return jsonify({"error": "Full name is required."}), 400
    if not phone or not is_valid_phone(phone):
        return jsonify({"error": "Valid phone number is required."}), 400
    if not address:
        return jsonify({"error": "Address is required."}), 400
    if not lic:
        return jsonify({"error": "Driving licence number is required."}), 400
    lic = lic.upper()

    expiry_date = None
    if raw_expiry:
        try:
            expiry_date = date.fromisoformat(raw_expiry)
        except ValueError:
            return jsonify({"error": "Licence expiry date must be YYYY-MM-DD."}), 400
        if expiry_date < date.today():
            return jsonify({"error": "Driving licence expiry date cannot be in the past."}), 400

    duplicate = DriverProfile.query.filter_by(license_number=lic).first()
    if duplicate and duplicate.id != profile.id:
        return jsonify({"error": "This driving licence number is already registered."}), 409

    try:
        user.full_name = full_name
        user.phone = phone
        profile.address = address
        profile.license_number = lic
        profile.license_expiry_date = expiry_date
        profile.verification_status = "pending"
        profile.rejection_reason = None
        profile.submitted_at = datetime.now(timezone.utc)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not submit verification details."}), 500

    return jsonify({
        "message": "Verification submitted for administrator review.",
        "user": user.to_dict(include_driver_profile=True),
        "driver_profile": profile.to_dict(),
    }), 200


@driver_bp.route("/earnings", methods=["GET"])
@role_required("driver")
def get_driver_earnings():
    today_utc = datetime.now(timezone.utc).date()
    week_start = today_utc - timedelta(days=6)
    month_start = today_utc.replace(day=1)
    completed = (
        Booking.query.filter_by(driver_id=g.current_user.id, status="completed")
        .order_by(Booking.updated_at.desc())
        .all()
    )

    today_trips = 0
    today_earnings = 0.0
    weekly_earnings = 0.0
    monthly_earnings = 0.0
    total_earnings = 0.0
    paid_total = 0.0
    pending_total = 0.0
    upi_total = 0.0
    cash_total = 0.0
    total_km = 0
    trips_payload = []

    for b in completed:
        amount = float(b.final_fare or b.estimated_fare or 0)
        total_earnings += amount
        km = b.trip_details.distance_km if b.trip_details and b.trip_details.distance_km is not None else 0
        duration_mins = (
            b.trip_details.actual_duration_minutes
            if b.trip_details and b.trip_details.actual_duration_minutes is not None
            else (b.estimated_duration_hours or 0) * 60
        )
        total_km += km
        comp_dt = (
            b.trip_details.trip_completed_at
            if b.trip_details and b.trip_details.trip_completed_at
            else b.updated_at
        )
        comp_date = comp_dt.date() if comp_dt else None
        if comp_date == today_utc:
            today_trips += 1
            today_earnings += amount
        if comp_date and comp_date >= week_start:
            weekly_earnings += amount
        if comp_date and comp_date >= month_start:
            monthly_earnings += amount

        payment_status = b.payment.payment_status if b.payment else "unpaid"
        payment_method = b.payment.payment_method if b.payment else None
        if payment_status == "paid":
            paid_total += amount
            if payment_method == "upi":
                upi_total += amount
            elif payment_method == "cash":
                cash_total += amount
        else:
            pending_total += amount

        trips_payload.append({
            "booking_id": b.id,
            "customer_id": b.customer_id,
            "customer_name": b.customer.full_name if b.customer else "Customer",
            "pickup_location": b.pickup_location,
            "destination": b.destination,
            "distance_km": km,
            "duration_minutes": duration_mins,
            "amount": round(amount, 2),
            "payment_status": payment_status,
            "payment_method": payment_method,
            "transaction_reference": b.payment.transaction_reference if b.payment else None,
            "completed_at": comp_dt.isoformat() if comp_dt else None,
        })

    return jsonify({
        "today_completed": today_trips,
        "today_earnings": round(today_earnings, 2),
        "weekly_earnings": round(weekly_earnings, 2),
        "monthly_earnings": round(monthly_earnings, 2),
        "total_completed": len(completed),
        "total_earnings": round(total_earnings, 2),
        "paid_total": round(paid_total, 2),
        "pending_total": round(pending_total, 2),
        "upi_total": round(upi_total, 2),
        "cash_total": round(cash_total, 2),
        "total_km": int(total_km),
        "average_rating": get_average_rating(g.current_user.id),
        "trips": trips_payload,
    }), 200


@driver_bp.route("/customers", methods=["GET"])
@role_required("driver")
def list_driver_customer_history():
    """Return privacy-safe history of previous customers served by this driver."""
    completed = (
        Booking.query.filter_by(driver_id=g.current_user.id, status="completed")
        .order_by(Booking.updated_at.desc())
        .all()
    )
    customers_map = {}
    for b in completed:
        if not b.customer:
            continue
        cid = b.customer_id
        entry = customers_map.get(cid)
        comp_dt = (
            b.trip_details.trip_completed_at
            if b.trip_details and b.trip_details.trip_completed_at
            else b.updated_at
        )
        rating_from_customer = Rating.query.filter_by(
            booking_id=b.id, reviewer_id=cid
        ).first()
        rating_by_driver = Rating.query.filter_by(
            booking_id=b.id, reviewer_id=g.current_user.id
        ).first()
        if not entry:
            entry = {
                "customer_id": cid,
                "full_name": b.customer.full_name,
                "total_trips": 0,
                "last_trip_at": comp_dt.isoformat() if comp_dt else None,
                "average_rating": get_average_rating(cid),
                "trips": [],
            }
            customers_map[cid] = entry
        entry["total_trips"] += 1
        entry["trips"].append({
            "booking_id": b.id,
            "pickup_location": b.pickup_location,
            "destination": b.destination,
            "completed_at": comp_dt.isoformat() if comp_dt else None,
            "final_fare": float(b.final_fare or b.estimated_fare or 0),
            "customer_rating": rating_from_customer.overall_rating if rating_from_customer else None,
            "customer_review": rating_from_customer.review if rating_from_customer else None,
            "my_rating": rating_by_driver.overall_rating if rating_by_driver else None,
        })
    return jsonify({
        "customers": list(customers_map.values()),
        "count": len(customers_map),
    }), 200


@driver_bp.route("/availability", methods=["PUT"])
@role_required("driver")
def update_availability():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    status = (data.get("availability_status") or "").strip().lower()
    if status not in VALID_AVAILABILITY:
        return jsonify({
            "error": "availability_status must be 'available', 'busy', or 'offline'."
        }), 400

    try:
        ok, message, profile = set_driver_manual_availability(g.current_user.id, status)
        if not profile:
            db.session.rollback()
            return jsonify({"error": message}), 404
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update availability status."}), 500

    if not ok:
        return jsonify({
            "error": message,
            "driver_profile": profile.to_dict(),
        }), 409

    return jsonify({
        "message": message,
        "offline_queued": bool(profile.manual_offline and profile.availability_status == "busy"),
        "driver_profile": profile.to_dict(),
    }), 200


@driver_bp.route("/bookings", methods=["GET"])
@role_required("driver")
def list_driver_bookings():
    status_filter = request.args.get("status", "").strip().lower()
    base_query = Booking.query.filter_by(driver_id=g.current_user.id)

    all_bookings = base_query.all()
    total_km = sum(
        b.trip_details.distance_km
        for b in all_bookings
        if b.trip_details and b.trip_details.distance_km is not None
    )
    summary = {
        "total_assigned": len(all_bookings),
        "pending_acceptance": sum(1 for b in all_bookings if b.status == "assigned"),
        "upcoming": sum(1 for b in all_bookings if b.status in ("assigned", "accepted")),
        "active_trips": sum(
            1 for b in all_bookings if b.status in ("accepted", "arrived", "in_progress")
        ),
        "completed_trips": sum(1 for b in all_bookings if b.status == "completed"),
        "rejected": sum(1 for b in all_bookings if b.status == "rejected"),
        "total_km_driven": int(total_km),
        "average_rating": get_average_rating(g.current_user.id),
    }

    query = base_query
    if status_filter:
        if status_filter not in VALID_BOOKING_STATUSES:
            return jsonify({"error": "Invalid status filter."}), 400
        query = query.filter_by(status=status_filter)

    bookings = query.order_by(Booking.scheduled_at.asc(), Booking.id.desc()).all()
    return jsonify({
        "bookings": [b.to_dict() for b in bookings],
        "summary": summary,
        "availability_status": get_effective_availability_status(
            g.current_user.driver_profile
        ),
        "verification_status": (
            g.current_user.driver_profile.verification_status
            if g.current_user.driver_profile
            else "pending"
        ),
    }), 200


def _expire_overdue_requests():
    now = datetime.now(timezone.utc)
    updated = (
        DriverBookingRequest.query.filter(
            DriverBookingRequest.status == "pending",
            DriverBookingRequest.expires_at.isnot(None),
            DriverBookingRequest.expires_at < now,
        ).update({"status": "expired", "responded_at": now}, synchronize_session=False)
    )
    if updated:
        db.session.commit()
    return updated


@driver_bp.route("/requests/expire", methods=["POST"])
@role_required("driver", "admin")
def expire_requests_endpoint():
    count = _expire_overdue_requests()
    return jsonify({"expired_count": count}), 200


@driver_bp.route("/open-bookings", methods=["GET"])
@role_required("driver")
def list_open_bookings():
    _expire_overdue_requests()
    # Hide bookings this driver already explicitly rejected
    rejected_ids = {
        r.booking_id
        for r in DriverBookingRequest.query.filter_by(
            driver_id=g.current_user.id, status="rejected"
        ).all()
    }
    preferred_ids = {
        r.booking_id
        for r in DriverBookingRequest.query.filter_by(
            driver_id=g.current_user.id, is_preferred=True
        ).all()
    }

    rows = (
        Booking.query.filter_by(status="pending", driver_id=None)
        .order_by(Booking.booking_type.asc(), Booking.scheduled_at.asc(), Booking.id.asc())
        .all()
    )

    payload = []
    for b in rows:
        if b.id in rejected_ids:
            continue
        item = b.to_dict()
        item["is_preferred_for_me"] = (
            b.id in preferred_ids or b.preferred_driver_id == g.current_user.id
        )
        # Do not expose private customer phone until accepted
        if item.get("customer"):
            item["customer"]["phone"] = None
            item["customer"]["email"] = None
        payload.append(item)

    # Sort preferred & instant requests first
    payload.sort(key=lambda x: (not x["is_preferred_for_me"], x["booking_type"] != "instant"))

    profile = g.current_user.driver_profile
    return jsonify({
        "bookings": payload,
        "count": len(payload),
        "availability_status": get_effective_availability_status(profile),
        "verification_status": profile.verification_status if profile else "pending",
    }), 200


@driver_bp.route("/bookings/<int:booking_id>/reject-request", methods=["POST"])
@role_required("driver")
def reject_open_request(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    now = datetime.now(timezone.utc)
    req = DriverBookingRequest.query.filter_by(
        booking_id=booking.id, driver_id=g.current_user.id
    ).first()
    if req:
        req.status = "rejected"
        req.responded_at = now
    else:
        db.session.add(
            DriverBookingRequest(
                booking_id=booking.id,
                driver_id=g.current_user.id,
                is_preferred=(booking.preferred_driver_id == g.current_user.id),
                status="rejected",
                responded_at=now,
            )
        )
    db.session.commit()
    return jsonify({"message": "Request declined. It remains open for other available drivers."}), 200


@driver_bp.route("/bookings/<int:booking_id>/claim", methods=["POST"])
@role_required("driver")
def claim_open_booking(booking_id: int):
    profile = g.current_user.driver_profile
    if not profile:
        return jsonify({"error": "Driver profile not found."}), 404
    if profile.verification_status != "approved":
        return jsonify({
            "error": "Your driving licence must be approved by an administrator before accepting jobs."
        }), 403
    if profile.availability_status != "available":
        return jsonify({
            "error": "Please switch your availability to 'Available' before accepting a job."
        }), 400

    # Prevent accepting conflicting active trip (checked under lock below too)
    conflict = get_active_booking_for_driver(g.current_user.id)
    if conflict:
        return jsonify({
            "error": f"Finish active Booking #{conflict.id} before accepting another job."
        }), 409

    now = datetime.now(timezone.utc)
    try:
        # Lock driver profile row first to prevent concurrent double-accept race conditions
        locked_profile = mark_driver_busy(g.current_user.id)
        if not locked_profile:
            db.session.rollback()
            return jsonify({"error": "Driver profile not found."}), 404
        if get_active_booking_for_driver(g.current_user.id):
            db.session.rollback()
            return jsonify({
                "error": "You already have an active booking and cannot accept another job right now."
            }), 409

        updated_rows = (
            Booking.query.filter(
                Booking.id == booking_id,
                Booking.status == "pending",
                Booking.driver_id.is_(None),
            ).update(
                {"driver_id": g.current_user.id, "status": "accepted"},
                synchronize_session=False,
            )
        )
        if updated_rows == 0:
            db.session.rollback()
            existing = db.session.get(Booking, booking_id)
            if not existing:
                return jsonify({"error": "Booking not found."}), 404
            return jsonify({
                "error": "This booking has already been taken by another driver or is no longer open."
            }), 409

        # Record accepted request & expire all other pending offers for this booking
        own_req = DriverBookingRequest.query.filter_by(
            booking_id=booking_id, driver_id=g.current_user.id
        ).first()
        if own_req:
            own_req.status = "accepted"
            own_req.responded_at = now
        else:
            db.session.add(
                DriverBookingRequest(
                    booking_id=booking_id,
                    driver_id=g.current_user.id,
                    status="accepted",
                    responded_at=now,
                )
            )
        DriverBookingRequest.query.filter(
            DriverBookingRequest.booking_id == booking_id,
            DriverBookingRequest.driver_id != g.current_user.id,
            DriverBookingRequest.status == "pending",
        ).update({"status": "expired", "responded_at": now}, synchronize_session=False)

        booking = db.session.get(Booking, booking_id)
        record_status_change(
            booking=booking,
            previous_status="pending",
            new_status="accepted",
            changed_by_id=g.current_user.id,
        )
        notify_user(
            booking.customer_id,
            f"Driver Accepted — Booking #{booking.id}",
            f"{g.current_user.full_name} accepted your {booking.booking_type} booking and is on the way.",
            booking.id,
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not claim booking."}), 500

    return jsonify({
        "message": "Booking accepted! Your status is now Busy until the trip finishes.",
        "availability_status": "busy",
        "booking": booking.to_dict(include_history=True),
    }), 200


@driver_bp.route("/bookings/<int:booking_id>/arrive", methods=["POST"])
@role_required("driver")
def mark_driver_arrived(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.driver_id != g.current_user.id:
        return jsonify({"error": "You can only update bookings assigned to you."}), 403
    if booking.status != "accepted":
        return jsonify({"error": "You can only mark arrival after accepting the booking."}), 400

    try:
        trip = _get_or_create_trip(booking)
        trip.driver_arrival_at = datetime.now(timezone.utc)
        transition_booking_status(booking, "arrived", g.current_user)
        notify_user(
            booking.customer_id,
            f"Driver Arrived — Booking #{booking.id}",
            f"{g.current_user.full_name} has arrived at your pickup location.",
            booking.id,
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not mark arrival."}), 500

    return jsonify({
        "message": "Arrival recorded. Please verify the vehicle and record starting odometer.",
        "booking": booking.to_dict(include_history=True),
    }), 200


@driver_bp.route("/bookings/<int:booking_id>/start", methods=["POST"])
@role_required("driver")
def start_trip_with_odometer(booking_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.driver_id != g.current_user.id:
        return jsonify({"error": "You can only start bookings assigned to you."}), 403
    if booking.status not in ("accepted", "arrived"):
        return jsonify({"error": f"Cannot start a trip while status is '{booking.status}'."}), 400

    vehicle_verified = bool(data.get("vehicle_verified", False))
    if not vehicle_verified:
        return jsonify({
            "error": "Please confirm that you verified the customer's vehicle before starting the trip."
        }), 400

    raw_start_odo = data.get("starting_odometer")
    if raw_start_odo is None or raw_start_odo == "":
        return jsonify({"error": "Starting odometer reading (km) is required to start the trip."}), 400
    try:
        start_odo = int(raw_start_odo)
    except (TypeError, ValueError):
        return jsonify({"error": "Starting odometer reading must be a whole number."}), 400
    if start_odo < 0 or start_odo > 9999999:
        return jsonify({"error": "Please enter a valid starting odometer reading."}), 400

    now = datetime.now(timezone.utc)
    try:
        trip = _get_or_create_trip(booking)
        if not trip.driver_arrival_at:
            trip.driver_arrival_at = now
        trip.vehicle_verified_at = now
        trip.trip_started_at = now
        trip.starting_odometer = start_odo
        trip.driver_odometer_confirmed_at = now

        transition_booking_status(booking, "in_progress", g.current_user)
        notify_user(
            booking.customer_id,
            f"Trip Started — Booking #{booking.id}",
            f"Trip started with starting odometer reading {start_odo:,} km.",
            booking.id,
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not start trip."}), 500

    return jsonify({
        "message": "Trip started and starting odometer recorded.",
        "booking": booking.to_dict(include_history=True),
    }), 200


@driver_bp.route("/bookings/<int:booking_id>/complete", methods=["POST"])
@role_required("driver")
def complete_trip_with_fare(booking_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.driver_id != g.current_user.id:
        return jsonify({"error": "You can only complete bookings assigned to you."}), 403
    if booking.status != "in_progress":
        return jsonify({"error": "Only an in-progress trip can be completed."}), 400

    trip = _get_or_create_trip(booking)
    if trip.starting_odometer is None:
        return jsonify({"error": "Starting odometer reading is missing for this trip."}), 400

    raw_end_odo = data.get("ending_odometer")
    if raw_end_odo is None or raw_end_odo == "":
        return jsonify({"error": "Ending odometer reading (km) is required to complete the trip."}), 400
    try:
        end_odo = int(raw_end_odo)
    except (TypeError, ValueError):
        return jsonify({"error": "Ending odometer reading must be a whole number."}), 400
    if end_odo < trip.starting_odometer:
        return jsonify({
            "error": (
                f"Ending odometer ({end_odo:,} km) cannot be less than "
                f"starting odometer ({trip.starting_odometer:,} km)."
            )
        }), 400

    now = datetime.now(timezone.utc)
    try:
        start_time = trip.trip_started_at or now
        elapsed_seconds = max(0, (now - start_time).total_seconds())
        actual_minutes = max(1, int(round(elapsed_seconds / 60)))

        trip.ending_odometer = end_odo
        trip.distance_km = end_odo - trip.starting_odometer
        trip.trip_completed_at = now
        trip.actual_duration_minutes = actual_minutes
        trip.driver_odometer_confirmed_at = now

        # Server-side fare calculation using immutable booking snapshot
        fare_breakdown = calculate_fare_from_minutes(
            duration_minutes=actual_minutes,
            minimum_hours=booking.snapshot_min_hours,
            minimum_charge=float(booking.snapshot_min_charge),
            additional_hourly_rate=float(booking.snapshot_extra_hourly_rate),
        )
        booking.billable_extra_hours = fare_breakdown["additional_billable_hours"]
        booking.final_fare = fare_breakdown["total_charge"]

        transition_booking_status(booking, "completed", g.current_user)
        updated_profile = recalculate_driver_availability(g.current_user.id)

        # Auto-create unpaid payment record with active UPI ID snapshot
        active_pricing = get_active_pricing_config()
        if not booking.payment:
            payment = Payment(
                booking_id=booking.id,
                customer_id=booking.customer_id,
                driver_id=booking.driver_id,
                amount=fare_breakdown["total_charge"],
                upi_id_snapshot=active_pricing.upi_id,
                payment_status="unpaid",
            )
            db.session.add(payment)
        else:
            booking.payment.amount = fare_breakdown["total_charge"]
            booking.payment.driver_id = booking.driver_id

        notify_user(
            booking.customer_id,
            f"Trip Completed — Invoice Ready (#{booking.id})",
            (
                f"Distance: {trip.distance_km} km. Final fare: ₹{fare_breakdown['total_charge']:.2f}. "
                "Please complete payment via UPI or Cash."
            ),
            booking.id,
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not complete trip."}), 500

    return jsonify({
        "message": "Trip completed and final invoice generated.",
        "availability_status": get_effective_availability_status(updated_profile),
        "booking": booking.to_dict(include_history=True),
        "fare_breakdown": fare_breakdown,
    }), 200


@driver_bp.route("/bookings/<int:booking_id>/status", methods=["PUT"])
@role_required("driver")
def update_booking_status(booking_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    new_status = (data.get("status") or "").strip().lower()
    if not new_status:
        return jsonify({"error": "Target booking status is required."}), 400

    # Enforce odometer & verification rules for trip start / complete
    if new_status == "in_progress":
        return jsonify({
            "error": "Use /api/driver/bookings/<id>/start with vehicle verification and starting odometer."
        }), 400
    if new_status == "completed":
        return jsonify({
            "error": "Use /api/driver/bookings/<id>/complete with ending odometer reading."
        }), 400

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.driver_id != g.current_user.id:
        return jsonify({"error": "You can only update bookings assigned to you."}), 403

    allowed_next = DRIVER_ALLOWED_TRANSITIONS.get(booking.status, set())
    if new_status not in allowed_next:
        return jsonify({
            "error": f"Drivers cannot change a booking from '{booking.status}' to '{new_status}'."
        }), 400

    try:
        if new_status == "accepted":
            conflict = get_active_booking_for_driver(
                g.current_user.id, exclude_booking_id=booking.id
            )
            if conflict:
                return jsonify({
                    "error": f"Finish active Booking #{conflict.id} before accepting another job."
                }), 409
            mark_driver_busy(g.current_user.id)
        elif new_status == "arrived":
            trip = _get_or_create_trip(booking)
            trip.driver_arrival_at = datetime.now(timezone.utc)
            mark_driver_busy(g.current_user.id)
        transition_booking_status(booking, new_status, g.current_user)
        if new_status == "rejected":
            recalculate_driver_availability(
                g.current_user.id, exclude_booking_id=booking.id
            )
        notify_user(
            booking.customer_id,
            f"Booking #{booking.id} Update",
            f"Your driver updated booking status to '{new_status.replace('_', ' ')}'.",
            booking.id,
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update booking status."}), 500

    return jsonify({
        "message": f"Booking status updated to '{new_status}'.",
        "availability_status": get_effective_availability_status(g.current_user.driver_profile),
        "booking": booking.to_dict(include_history=True),
    }), 200
