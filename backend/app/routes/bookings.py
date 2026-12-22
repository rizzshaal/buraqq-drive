"""Customer booking endpoints, invoice generation, and odometer confirmation."""
from datetime import datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

from app.extensions import db
from app.models.booking import Booking, VALID_BOOKING_STATUSES
from app.models.driver import DriverProfile
from app.models.driver_request import DriverBookingRequest
from app.models.trip_detail import TripDetails
from app.models.user import User
from app.models.vehicle import VALID_CATEGORIES, VALID_TRANSMISSIONS, Vehicle
from app.services.availability_service import recalculate_driver_availability
from app.services.booking_service import (
    BookingTransitionError,
    CUSTOMER_CANCELLABLE_STATUSES,
    get_average_rating,
    record_status_change,
    transition_booking_status,
)
from app.services.notification_service import notify_user
from app.services.pricing_service import (
    calculate_estimate,
    calculate_fare_from_minutes,
    get_active_pricing_config,
)
from app.utils.auth_decorators import auth_required, role_required
from app.utils.validators import clean_string, get_json_body, is_valid_phone, parse_iso_datetime

bookings_bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")


def _can_view_booking(user, booking: Booking) -> bool:
    if user.role == "admin":
        return True
    if user.role == "customer" and booking.customer_id == user.id:
        return True
    if user.role == "driver" and booking.driver_id == user.id:
        return True
    if user.role == "driver" and booking.status == "pending" and booking.driver_id is None:
        return True
    return False


@bookings_bp.route("/", methods=["POST"])
@bookings_bp.route("", methods=["POST"])
@role_required("customer")
def create_booking():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    pickup_location = clean_string(data.get("pickup_location"), min_len=3, max_len=255)
    destination = clean_string(data.get("destination"), min_len=3, max_len=255)
    raw_instructions = data.get("instructions")
    raw_pickup_notes = data.get("pickup_instructions")

    if not pickup_location:
        return jsonify({"error": "Pickup location must be between 3 and 255 characters."}), 400
    if not destination:
        return jsonify({"error": "Destination must be between 3 and 255 characters."}), 400
    if pickup_location.lower() == destination.lower():
        return jsonify({"error": "Pickup location and destination must be different."}), 400

    contact_name = clean_string(data.get("contact_name"), min_len=2, max_len=120) or g.current_user.full_name
    raw_phone = data.get("contact_phone")
    if raw_phone:
        contact_phone = clean_string(raw_phone, min_len=7, max_len=30)
        if not contact_phone or not is_valid_phone(contact_phone):
            return jsonify({"error": "Please provide a valid contact phone number."}), 400
    else:
        contact_phone = g.current_user.phone

    instructions = None
    if raw_instructions is not None:
        if not isinstance(raw_instructions, str) or len(raw_instructions.strip()) > 1000:
            return jsonify({"error": "Instructions must be text up to 1000 characters."}), 400
        instructions = raw_instructions.strip() or None

    pickup_instructions = None
    if raw_pickup_notes is not None:
        if not isinstance(raw_pickup_notes, str) or len(raw_pickup_notes.strip()) > 1000:
            return jsonify({"error": "Pickup instructions must be text up to 1000 characters."}), 400
        pickup_instructions = raw_pickup_notes.strip() or None

    booking_type = (data.get("booking_type") or "scheduled").strip().lower()
    if booking_type not in ("instant", "scheduled"):
        return jsonify({"error": "booking_type must be 'instant' or 'scheduled'."}), 400

    now_utc = datetime.now(timezone.utc)
    if booking_type == "instant":
        scheduled_at = now_utc
        request_expires_at = now_utc + timedelta(minutes=10)
    else:
        raw_scheduled = data.get("scheduled_at")
        if not raw_scheduled and data.get("booking_date") and data.get("booking_time"):
            raw_scheduled = f"{data['booking_date'].strip()}T{data['booking_time'].strip()}:00Z"

        scheduled_at = parse_iso_datetime(raw_scheduled) if raw_scheduled else None
        if not scheduled_at:
            return jsonify({"error": "Please provide a valid booking date and time."}), 400
        if scheduled_at < now_utc - timedelta(minutes=2):
            return jsonify({"error": "Booking date and time cannot be in the past."}), 400
        request_expires_at = None

    # Optional preferred favourite driver check (never force-assigns unavailable driver)
    preferred_driver = None
    preferred_driver_warning = None
    preferred_eligible = False
    raw_pref = data.get("preferred_driver_id")
    if raw_pref not in (None, ""):
        try:
            pref_id = int(raw_pref)
            cand = db.session.get(User, pref_id)
            if cand and cand.role == "driver":
                preferred_driver = cand
                dp = cand.driver_profile
                busy_now = (
                    Booking.query.filter(
                        Booking.driver_id == cand.id,
                        Booking.status.in_(["in_progress", "arrived"]),
                    ).first()
                    is not None
                )
                if cand.account_status != "active":
                    preferred_driver_warning = f"{cand.full_name} is currently inactive."
                elif not dp or dp.verification_status != "approved":
                    preferred_driver_warning = f"{cand.full_name} is not verified right now."
                elif dp.availability_status != "available" or busy_now:
                    preferred_driver_warning = f"{cand.full_name} is currently unavailable/occupied. Your request can go to other available drivers."
                else:
                    preferred_eligible = True
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid preferred_driver_id."}), 400

    # Check currently eligible drivers (active + verified + available + not in_progress/arrived)
    eligible_profiles = (
        DriverProfile.query.join(User, DriverProfile.user_id == User.id)
        .filter(
            User.account_status == "active",
            DriverProfile.verification_status == "approved",
            DriverProfile.availability_status == "available",
        )
        .all()
    )
    free_driver_ids = []
    for p in eligible_profiles:
        is_busy = (
            Booking.query.filter(
                Booking.driver_id == p.user_id,
                Booking.status.in_(["in_progress", "arrived"]),
            ).first()
            is not None
        )
        if not is_busy:
            free_driver_ids.append(p.user_id)

    allow_fallback = bool(data.get("allow_other_drivers", True))
    if booking_type == "instant" and not free_driver_ids:
        return jsonify({
            "error": "No drivers are currently available in your area.",
            "no_drivers_available": True,
        }), 409
    if preferred_driver and not preferred_eligible and not allow_fallback:
        return jsonify({
            "error": preferred_driver_warning or "Preferred driver is unavailable.",
            "preferred_driver_unavailable": True,
        }), 409

    # Active pricing config & server-side duration/estimate validation
    pricing = get_active_pricing_config()
    raw_hours = data.get("estimated_duration_hours", pricing.minimum_hours)
    try:
        estimated_hours = int(raw_hours)
    except (TypeError, ValueError):
        return jsonify({"error": "estimated_duration_hours must be a whole number."}), 400
    if estimated_hours < pricing.minimum_hours:
        return jsonify({
            "error": f"Minimum booking duration is {pricing.minimum_hours} hours."
        }), 400
    if estimated_hours > 72:
        return jsonify({"error": "Maximum booking duration is 72 hours."}), 400

    estimate = calculate_estimate(estimated_hours, pricing)

    # Resolve saved vehicle_id OR create inline vehicle (optional only for legacy API callers)
    vehicle = None
    raw_vehicle_id = data.get("vehicle_id")
    inline_vehicle = data.get("vehicle")

    try:
        if raw_vehicle_id:
            vehicle = db.session.get(Vehicle, int(raw_vehicle_id))
            if not vehicle or vehicle.customer_id != g.current_user.id:
                return jsonify({"error": "Selected vehicle not found in your account."}), 400
        elif isinstance(inline_vehicle, dict) and inline_vehicle.get("registration_number"):
            reg = clean_string(inline_vehicle.get("registration_number"), min_len=4, max_len=30)
            manufacturer = clean_string(inline_vehicle.get("manufacturer"), min_len=2, max_len=80)
            model = clean_string(inline_vehicle.get("model"), min_len=1, max_len=80)
            category = clean_string(inline_vehicle.get("category"), min_len=2, max_len=40) or "Other"
            colour = clean_string(inline_vehicle.get("colour"), min_len=2, max_len=40)
            transmission = (inline_vehicle.get("transmission_type") or "").strip().lower()
            v_notes = (inline_vehicle.get("notes") or "").strip() if isinstance(inline_vehicle.get("notes"), str) else None

            if not (reg and manufacturer and model and colour) or transmission not in VALID_TRANSMISSIONS:
                return jsonify({"error": "Please complete all required vehicle details."}), 400
            if category not in VALID_CATEGORIES:
                category = "Other"

            reg = reg.upper()
            vehicle = Vehicle.query.filter_by(
                customer_id=g.current_user.id, registration_number=reg
            ).first()
            if not vehicle:
                vehicle = Vehicle(
                    customer_id=g.current_user.id,
                    manufacturer=manufacturer,
                    model=model,
                    category=category,
                    registration_number=reg,
                    colour=colour,
                    transmission_type=transmission,
                    notes=v_notes or None,
                )
                db.session.add(vehicle)
                db.session.flush()

        booking = Booking(
            customer_id=g.current_user.id,
            driver_id=None,
            preferred_driver_id=preferred_driver.id if preferred_driver else None,
            booking_type=booking_type,
            request_expires_at=request_expires_at,
            vehicle_id=vehicle.id if vehicle else None,
            contact_name=contact_name,
            contact_phone=contact_phone,
            pickup_location=pickup_location,
            pickup_instructions=pickup_instructions,
            destination=destination,
            scheduled_at=scheduled_at,
            instructions=instructions,
            estimated_duration_hours=estimated_hours,
            pricing_config_id=pricing.id,
            snapshot_min_hours=pricing.minimum_hours,
            snapshot_min_charge=pricing.minimum_charge,
            snapshot_extra_hourly_rate=pricing.additional_hourly_rate,
            estimated_fare=estimate["total_charge"],
            billable_extra_hours=estimate["additional_billable_hours"],
            final_fare=None,
            status="pending",
        )
        db.session.add(booking)
        db.session.flush()

        db.session.add(
            TripDetails(
                booking_id=booking.id,
                estimated_duration_minutes=estimated_hours * 60,
            )
        )
        record_status_change(
            booking=booking,
            previous_status=None,
            new_status="pending",
            changed_by_id=g.current_user.id,
        )
        # Create per-driver booking requests & notify eligible drivers
        offered_ids = []
        if preferred_eligible and preferred_driver:
            offered_ids.append((preferred_driver.id, True))
        for did in free_driver_ids:
            if not (preferred_eligible and preferred_driver and did == preferred_driver.id):
                offered_ids.append((did, False))

        for did, is_pref in offered_ids:
            db.session.add(
                DriverBookingRequest(
                    booking_id=booking.id,
                    driver_id=did,
                    is_preferred=is_pref,
                    status="pending",
                    expires_at=request_expires_at,
                )
            )
            tag = "INSTANT" if booking_type == "instant" else "SCHEDULED"
            pref_note = " (Customer Favourite)" if is_pref else ""
            notify_user(
                did,
                f"New {tag} Request #{booking.id}{pref_note}",
                f"Pickup: {booking.pickup_location} → {booking.destination} · Est. ₹{estimate['total_charge']:.0f}",
                booking.id,
            )

        notify_user(
            g.current_user.id,
            f"Booking #{booking.id} Created",
            f"Estimated fare: ₹{estimate['total_charge']:.2f} for {estimated_hours} hrs. "
            + (preferred_driver_warning if preferred_driver_warning else "Sent to eligible drivers."),
            booking.id,
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not create booking."}), 500

    return jsonify({
        "message": (
            "Instant booking sent to available drivers!"
            if booking_type == "instant"
            else "Booking created successfully."
        ),
        "booking": booking.to_dict(include_history=True),
        "estimate": estimate,
        "offered_drivers_count": len(offered_ids),
        "preferred_driver_warning": preferred_driver_warning,
    }), 201


@bookings_bp.route("/", methods=["GET"])
@bookings_bp.route("", methods=["GET"])
@role_required("customer")
def list_customer_bookings():
    status_filter = request.args.get("status", "").strip().lower()
    base_query = Booking.query.filter_by(customer_id=g.current_user.id)

    all_bookings = base_query.all()
    total_km = sum(
        b.trip_details.distance_km
        for b in all_bookings
        if b.trip_details and b.trip_details.distance_km is not None
    )
    total_spent = sum(
        float(b.final_fare) for b in all_bookings if b.status == "completed" and b.final_fare is not None
    )

    summary = {
        "total": len(all_bookings),
        "pending": sum(1 for b in all_bookings if b.status == "pending"),
        "upcoming": sum(1 for b in all_bookings if b.status in ("pending", "assigned", "accepted")),
        "active": sum(
            1 for b in all_bookings if b.status in ("assigned", "accepted", "arrived", "in_progress")
        ),
        "completed": sum(1 for b in all_bookings if b.status == "completed"),
        "cancelled": sum(1 for b in all_bookings if b.status == "cancelled"),
        "total_km": int(total_km),
        "total_spent": round(total_spent, 2),
        "average_rating": get_average_rating(g.current_user.id),
    }

    query = base_query
    if status_filter:
        if status_filter not in VALID_BOOKING_STATUSES:
            return jsonify({"error": "Invalid status filter."}), 400
        query = query.filter_by(status=status_filter)

    bookings = query.order_by(Booking.created_at.desc(), Booking.id.desc()).all()
    return jsonify({
        "bookings": [b.to_dict() for b in bookings],
        "summary": summary,
    }), 200


@bookings_bp.route("/<int:booking_id>", methods=["GET"])
@auth_required
def get_booking_detail(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if not _can_view_booking(g.current_user, booking):
        return jsonify({"error": "You do not have permission to view this booking."}), 403
    return jsonify({"booking": booking.to_dict(include_history=True)}), 200


@bookings_bp.route("/<int:booking_id>/invoice", methods=["GET"])
@auth_required
def get_booking_invoice(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if not _can_view_booking(g.current_user, booking):
        return jsonify({"error": "You do not have permission to view this invoice."}), 403

    trip = booking.trip_details
    duration_minutes = (
        trip.actual_duration_minutes
        if trip and trip.actual_duration_minutes is not None
        else booking.estimated_duration_hours * 60
    )
    breakdown = calculate_fare_from_minutes(
        duration_minutes=duration_minutes,
        minimum_hours=booking.snapshot_min_hours,
        minimum_charge=float(booking.snapshot_min_charge),
        additional_hourly_rate=float(booking.snapshot_extra_hourly_rate),
    )

    return jsonify({
        "invoice": {
            "invoice_number": f"BD-{booking.id:05d}",
            "booking_id": booking.id,
            "is_final": booking.status == "completed" and booking.final_fare is not None,
            "status": booking.status,
            "customer": booking.to_dict()["customer"],
            "driver": booking.to_dict()["driver"],
            "vehicle": booking.vehicle.to_dict() if booking.vehicle else None,
            "pickup_location": booking.pickup_location,
            "destination": booking.destination,
            "scheduled_at": booking.scheduled_at.isoformat() if booking.scheduled_at else None,
            "trip_details": trip.to_dict() if trip else None,
            "fare_breakdown": breakdown,
            "final_total": float(booking.final_fare) if booking.final_fare is not None else breakdown["total_charge"],
            "payment": booking.payment.to_dict() if booking.payment else None,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
    }), 200


@bookings_bp.route("/<int:booking_id>/confirm-odometer", methods=["POST"])
@role_required("customer")
def confirm_odometer(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.customer_id != g.current_user.id:
        return jsonify({"error": "You can only confirm odometer readings for your own booking."}), 403
    if not booking.trip_details or booking.trip_details.starting_odometer is None:
        return jsonify({"error": "Odometer readings have not been recorded yet."}), 400

    booking.trip_details.customer_odometer_confirmed_at = datetime.now(timezone.utc)
    db.session.commit()
    return jsonify({
        "message": "Odometer reading confirmed.",
        "booking": booking.to_dict(include_history=True),
    }), 200


@bookings_bp.route("/<int:booking_id>/cancel", methods=["PUT"])
@role_required("customer")
def cancel_customer_booking(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.customer_id != g.current_user.id:
        return jsonify({"error": "You can only cancel your own bookings."}), 403
    if booking.status not in CUSTOMER_CANCELLABLE_STATUSES:
        return jsonify({
            "error": f"Booking cannot be cancelled once its status is '{booking.status}'."
        }), 400

    try:
        previous_driver_id = booking.driver_id
        transition_booking_status(booking, "cancelled", g.current_user)
        if previous_driver_id:
            recalculate_driver_availability(
                previous_driver_id, exclude_booking_id=booking.id
            )
        notify_user(
            previous_driver_id,
            f"Booking #{booking.id} Cancelled",
            "The customer cancelled this booking.",
            booking.id,
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not cancel booking."}), 500

    return jsonify({
        "message": "Booking cancelled successfully.",
        "booking": booking.to_dict(include_history=True),
    }), 200
