"""Administrator endpoints: stats, users, drivers, suggestions, pricing, payments, analytics."""
from datetime import datetime, timezone
from decimal import Decimal
import uuid

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.audit_log import AdminAuditLog
from app.models.booking import Booking, VALID_BOOKING_STATUSES
from app.models.booking_history import BookingStatusHistory
from app.models.driver import (
    DriverProfile,
    VALID_AVAILABILITY,
    VALID_VERIFICATION,
)
from app.models.driver_request import DriverBookingRequest
from app.models.media_file import MediaFile
from app.models.payment import Payment, VALID_PAYMENT_STATUSES
from app.models.pricing_config import PricingConfig
from app.models.rating import Rating
from app.models.trip_detail import TripDetails
from app.models.user import User, VALID_ACCOUNT_STATUSES, VALID_ROLES
from app.models.vehicle import Vehicle
from app.services.audit_service import log_admin_action
from app.services.availability_service import recalculate_driver_availability
from app.services.booking_service import (
    ADMIN_CANCELLABLE_STATUSES,
    BookingTransitionError,
    assign_driver_to_booking,
    get_average_rating,
    get_suggested_drivers,
    transition_booking_status,
)
from app.services.notification_service import notify_user
from app.services.pricing_service import get_active_pricing_config
from app.utils.auth_decorators import role_required
from app.utils.validators import (
    clean_string,
    get_json_body,
    is_valid_email,
    is_valid_phone,
    normalize_email,
    validate_password,
)

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def _parse_pagination():
    try:
        page = max(1, int(request.args.get("page", 1)))
        per_page = min(100, max(1, int(request.args.get("per_page", 20))))
    except (TypeError, ValueError):
        return 1, 20
    return page, per_page


def _paginate_meta(pagination):
    return {
        "page": pagination.page,
        "per_page": pagination.per_page,
        "total": pagination.total,
        "pages": pagination.pages,
    }


@admin_bp.route("/dashboard", methods=["GET"])
@role_required("admin")
def admin_dashboard():
    total_revenue = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.payment_status == "paid")
        .scalar()
    )
    outstanding = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.payment_status.in_(["unpaid", "customer_confirmed", "driver_confirmed"]))
        .scalar()
    )
    stats = {
        "total_customers": User.query.filter_by(role="customer").count(),
        "total_drivers": User.query.filter_by(role="driver").count(),
        "verified_drivers": DriverProfile.query.filter_by(verification_status="approved").count(),
        "pending_driver_verification": DriverProfile.query.filter_by(
            verification_status="pending"
        ).count(),
        "available_drivers": DriverProfile.query.filter_by(availability_status="available").count(),
        "busy_drivers": DriverProfile.query.filter_by(availability_status="busy").count(),
        "available_verified_drivers": (
            DriverProfile.query.join(User, DriverProfile.user_id == User.id)
            .filter(
                User.account_status == "active",
                DriverProfile.verification_status == "approved",
                DriverProfile.availability_status == "available",
            )
            .count()
        ),
        "total_bookings": Booking.query.count(),
        "pending_bookings": Booking.query.filter_by(status="pending").count(),
        "upcoming_bookings": Booking.query.filter(
            Booking.status.in_(["pending", "assigned", "accepted"])
        ).count(),
        "assigned_bookings": Booking.query.filter_by(status="assigned").count(),
        "active_trips": Booking.query.filter(
            Booking.status.in_(["accepted", "arrived", "in_progress"])
        ).count(),
        "in_progress_trips": Booking.query.filter_by(status="in_progress").count(),
        "completed_bookings": Booking.query.filter_by(status="completed").count(),
        "cancelled_bookings": Booking.query.filter_by(status="cancelled").count(),
        "rejected_bookings": Booking.query.filter_by(status="rejected").count(),
        "total_revenue": float(total_revenue or 0),
        "outstanding_payments": float(outstanding or 0),
        "disputed_payments": Payment.query.filter_by(payment_status="disputed").count(),
        "instant_bookings": Booking.query.filter_by(booking_type="instant").count(),
        "scheduled_bookings": Booking.query.filter_by(booking_type="scheduled").count(),
        "favourite_requests": Booking.query.filter(Booking.preferred_driver_id.isnot(None)).count(),
        "rejected_requests": DriverBookingRequest.query.filter_by(status="rejected").count(),
    }
    recent_bookings = (
        Booking.query.order_by(Booking.created_at.desc(), Booking.id.desc())
        .limit(8)
        .all()
    )

    alerts = []
    if stats["pending_driver_verification"] > 0:
        alerts.append({
            "type": "verification",
            "title": f"{stats['pending_driver_verification']} driver verification request(s) pending",
            "action_tab": "drivers",
        })
    if stats["pending_bookings"] > 0:
        alerts.append({
            "type": "unassigned",
            "title": f"{stats['pending_bookings']} booking(s) waiting for a driver",
            "action_tab": "bookings",
        })
    if stats["disputed_payments"] > 0:
        alerts.append({
            "type": "dispute",
            "title": f"{stats['disputed_payments']} payment dispute(s) need review",
            "action_tab": "payments",
        })
    return jsonify({
        "stats": stats,
        "alerts": alerts,
        "recent_bookings": [b.to_dict() for b in recent_bookings],
    }), 200


@admin_bp.route("/users", methods=["GET"])
@role_required("admin")
def list_users():
    page, per_page = _parse_pagination()
    role_filter = request.args.get("role", "").strip().lower()
    status_filter = request.args.get("account_status", "").strip().lower()
    search = request.args.get("search", "").strip()

    query = User.query
    if role_filter:
        if role_filter not in VALID_ROLES:
            return jsonify({"error": "Invalid role filter."}), 400
        query = query.filter_by(role=role_filter)
    if status_filter:
        if status_filter not in VALID_ACCOUNT_STATUSES:
            return jsonify({"error": "Invalid account_status filter."}), 400
        query = query.filter_by(account_status=status_filter)
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(User.full_name.ilike(pattern), User.email.ilike(pattern), User.phone.ilike(pattern))
        )

    pagination = query.order_by(User.created_at.desc(), User.id.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    users_payload = []
    for u in pagination.items:
        item = u.to_dict(include_driver_profile=True)
        item["average_rating"] = get_average_rating(u.id)
        users_payload.append(item)
    return jsonify({"users": users_payload, "pagination": _paginate_meta(pagination)}), 200


@admin_bp.route("/customers/<int:customer_id>", methods=["GET"])
@role_required("admin")
def get_customer_detail(customer_id: int):
    customer = db.session.get(User, customer_id)
    if not customer or customer.role != "customer":
        return jsonify({"error": "Customer not found."}), 404
    bookings = (
        Booking.query.filter_by(customer_id=customer.id)
        .order_by(Booking.created_at.desc())
        .limit(20)
        .all()
    )
    vehicles = Vehicle.query.filter_by(customer_id=customer.id).all()
    ratings = (
        Rating.query.filter_by(reviewee_id=customer.id)
        .order_by(Rating.created_at.desc())
        .limit(20)
        .all()
    )
    payload = customer.to_dict()
    payload["average_rating"] = get_average_rating(customer.id)
    payload["completed_trips"] = Booking.query.filter_by(
        customer_id=customer.id, status="completed"
    ).count()
    return jsonify({
        "customer": payload,
        "bookings": [b.to_dict() for b in bookings],
        "vehicles": [v.to_dict() for v in vehicles],
        "ratings": [r.to_dict() for r in ratings],
    }), 200


@admin_bp.route("/users/<int:user_id>/status", methods=["PUT"])
@role_required("admin")
def update_user_account_status(user_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    new_status = (data.get("account_status") or "").strip().lower()
    if new_status not in VALID_ACCOUNT_STATUSES:
        return jsonify({"error": "account_status must be 'active' or 'inactive'."}), 400

    user = db.session.get(User, user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404
    if user.id == g.current_user.id and new_status == "inactive":
        return jsonify({"error": "You cannot deactivate your own admin account."}), 400

    try:
        user.account_status = new_status
        log_admin_action(
            g.current_user.id,
            f"user_account_{new_status}",
            "user",
            user.id,
            f"Changed {user.email} account status to {new_status}.",
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update account status."}), 500

    return jsonify({
        "message": f"Account status updated to '{new_status}'.",
        "user": user.to_dict(include_driver_profile=True),
    }), 200


@admin_bp.route("/drivers", methods=["POST"])
@role_required("admin")
def create_driver_account():
    """Admin-only endpoint to create a new driver account (starts as Pending verification)."""
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    full_name = clean_string(data.get("full_name"), min_len=2, max_len=120)
    raw_email = data.get("email", "")
    phone = clean_string(data.get("phone"), min_len=7, max_len=30)
    temp_password = data.get("temporary_password") or data.get("password") or ""
    raw_license = clean_string(data.get("license_number"), min_len=3, max_len=80)
    languages = (data.get("languages_spoken") or "").strip()[:255] or None
    service_areas = (data.get("service_areas") or "").strip()[:255] or None
    bio = (data.get("bio") or "").strip()[:1000] or None

    if not full_name:
        return jsonify({"error": "Full name must be between 2 and 120 characters."}), 400
    if not is_valid_email(raw_email):
        return jsonify({"error": "Please provide a valid email address."}), 400
    if not phone or not is_valid_phone(phone):
        return jsonify({"error": "Please provide a valid phone number."}), 400

    ok_pw, pw_err = validate_password(temp_password)
    if not ok_pw:
        return jsonify({"error": pw_err}), 400

    try:
        experience_years = int(data.get("experience_years", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Experience years must be a whole number."}), 400
    if experience_years < 0 or experience_years > 80:
        return jsonify({"error": "Experience years must be between 0 and 80."}), 400

    email = normalize_email(raw_email)
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists."}), 409

    # Normalize digits for duplicate phone check (does not alter existing records)
    norm_phone = "".join(ch for ch in phone if ch.isdigit())
    for existing_user in User.query.with_entities(User.phone).all():
        existing_digits = "".join(ch for ch in (existing_user.phone or "") if ch.isdigit())
        if existing_digits and existing_digits == norm_phone:
            return jsonify({"error": "An account with this phone number already exists."}), 409

    license_number = raw_license.upper() if raw_license else f"PENDING-{uuid.uuid4().hex[:8].upper()}"
    if DriverProfile.query.filter_by(license_number=license_number).first():
        return jsonify({"error": "This driving licence number is already registered."}), 409

    try:
        driver_user = User(
            full_name=full_name,
            email=email,
            phone=phone,
            role="driver",
            account_status="active",
        )
        driver_user.set_password(temp_password)
        db.session.add(driver_user)
        db.session.flush()

        profile = DriverProfile(
            user_id=driver_user.id,
            license_number=license_number,
            experience_years=experience_years,
            languages_spoken=languages,
            service_areas=service_areas,
            bio=bio,
            availability_status="offline",
            verification_status="pending",
        )
        db.session.add(profile)
        db.session.flush()

        log_admin_action(
            g.current_user.id,
            "create_driver_account",
            "driver_profile",
            profile.id,
            f"Created driver account {email} (user_id={driver_user.id}).",
        )
        notify_user(
            driver_user.id,
            "Welcome to Buraqq Drive",
            "Please complete your driver profile and upload your verification documents in Profile → Verification.",
        )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Email or driving licence number is already registered."}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not create driver account."}), 500

    return jsonify({
        "message": f"Driver account created for {driver_user.full_name}. Initial status is Pending verification.",
        "driver": profile.to_dict(include_user=True),
    }), 201


@admin_bp.route("/drivers", methods=["GET"])
@role_required("admin")
def list_drivers():
    page, per_page = _parse_pagination()
    verification = request.args.get("verification_status", "").strip().lower()
    availability = request.args.get("availability_status", "").strip().lower()
    search = request.args.get("search", "").strip()

    query = DriverProfile.query.join(User, DriverProfile.user_id == User.id)
    if verification:
        if verification not in VALID_VERIFICATION:
            return jsonify({"error": "Invalid verification_status filter."}), 400
        query = query.filter(DriverProfile.verification_status == verification)
    if availability:
        if availability not in VALID_AVAILABILITY:
            return jsonify({"error": "Invalid availability_status filter."}), 400
        query = query.filter(DriverProfile.availability_status == availability)
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                User.full_name.ilike(pattern),
                User.email.ilike(pattern),
                DriverProfile.license_number.ilike(pattern),
            )
        )

    pagination = query.order_by(DriverProfile.created_at.desc(), DriverProfile.id.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    drivers_payload = []
    for d in pagination.items:
        item = d.to_dict(include_user=True)
        item["average_rating"] = get_average_rating(d.user_id)
        item["completed_trips"] = Booking.query.filter_by(
            driver_id=d.user_id, status="completed"
        ).count()
        drivers_payload.append(item)

    return jsonify({"drivers": drivers_payload, "pagination": _paginate_meta(pagination)}), 200


@admin_bp.route("/drivers/<int:driver_id>", methods=["GET"])
@role_required("admin")
def get_driver_detail(driver_id: int):
    profile = db.session.get(DriverProfile, driver_id)
    if not profile:
        return jsonify({"error": "Driver profile not found."}), 404
    docs = (
        MediaFile.query.filter_by(entity_type="driver_doc", entity_id=profile.id)
        .order_by(MediaFile.created_at.desc())
        .all()
    )
    trips = (
        Booking.query.filter_by(driver_id=profile.user_id)
        .order_by(Booking.created_at.desc())
        .limit(20)
        .all()
    )
    ratings = (
        Rating.query.filter_by(reviewee_id=profile.user_id)
        .order_by(Rating.created_at.desc())
        .limit(20)
        .all()
    )
    payload = profile.to_dict(include_user=True)
    payload["average_rating"] = get_average_rating(profile.user_id)
    payload["completed_trips"] = Booking.query.filter_by(
        driver_id=profile.user_id, status="completed"
    ).count()
    return jsonify({
        "driver": payload,
        "documents": [m.to_dict() for m in docs],
        "bookings": [b.to_dict() for b in trips],
        "ratings": [r.to_dict() for r in ratings],
    }), 200


@admin_bp.route("/drivers/<int:driver_id>/verification", methods=["PUT"])
@role_required("admin")
def update_driver_verification(driver_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    new_status = (data.get("verification_status") or "").strip().lower()
    if new_status not in VALID_VERIFICATION:
        return jsonify({
            "error": "Invalid verification_status value."
        }), 400

    rejection_reason = clean_string(data.get("rejection_reason"), min_len=2, max_len=500)
    verification_notes = clean_string(data.get("verification_notes"), min_len=2, max_len=500)

    profile = db.session.get(DriverProfile, driver_id)
    if not profile:
        return jsonify({"error": "Driver profile not found."}), 404

    try:
        profile.verification_status = new_status
        if new_status in ("rejected", "resubmission_required"):
            profile.rejection_reason = rejection_reason or "Please review and resubmit your documents."
        else:
            profile.rejection_reason = None
        if verification_notes is not None:
            profile.verification_notes = verification_notes

        log_admin_action(
            g.current_user.id,
            f"driver_verification_{new_status}",
            "driver_profile",
            profile.id,
            f"Licence {profile.license_number} set to {new_status}. {rejection_reason or ''}".strip(),
        )
        notify_user(
            profile.user_id,
            f"Driver Verification: {new_status.replace('_', ' ').title()}",
            rejection_reason or f"Your verification status is now '{new_status.replace('_', ' ')}'.",
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update driver verification."}), 500

    return jsonify({
        "message": f"Driver verification updated to '{new_status.replace('_', ' ')}'.",
        "driver": profile.to_dict(include_user=True),
    }), 200


@admin_bp.route("/drivers/suggestions/<int:booking_id>", methods=["GET"])
@role_required("admin")
def suggest_drivers(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    return jsonify({
        "booking_id": booking.id,
        "suggestions": get_suggested_drivers(booking),
    }), 200


@admin_bp.route("/bookings", methods=["GET"])
@role_required("admin")
def list_all_bookings():
    page, per_page = _parse_pagination()
    status_filter = request.args.get("status", "").strip().lower()
    search = request.args.get("search", "").strip()
    include_history = request.args.get("include_history", "false").lower() == "true"

    query = Booking.query
    if status_filter:
        if status_filter not in VALID_BOOKING_STATUSES:
            return jsonify({"error": "Invalid status filter."}), 400
        query = query.filter(Booking.status == status_filter)
    if search:
        pattern = f"%{search}%"
        Customer = db.aliased(User)
        Driver = db.aliased(User)
        query = (
            query.join(Customer, Booking.customer_id == Customer.id)
            .outerjoin(Driver, Booking.driver_id == Driver.id)
            .filter(
                or_(
                    Booking.pickup_location.ilike(pattern),
                    Booking.destination.ilike(pattern),
                    Customer.full_name.ilike(pattern),
                    Customer.email.ilike(pattern),
                    Driver.full_name.ilike(pattern),
                )
            )
        )

    pagination = query.order_by(Booking.created_at.desc(), Booking.id.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return jsonify({
        "bookings": [b.to_dict(include_history=include_history) for b in pagination.items],
        "pagination": _paginate_meta(pagination),
    }), 200


@admin_bp.route("/bookings/<int:booking_id>/assign", methods=["PUT"])
@role_required("admin")
def assign_driver(booking_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    raw_driver_id = data.get("driver_id")
    try:
        driver_user_id = int(raw_driver_id)
    except (TypeError, ValueError):
        return jsonify({"error": "driver_id must be an integer."}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    driver_user = db.session.get(User, driver_user_id)
    if not driver_user:
        return jsonify({"error": "Driver user account not found."}), 404

    try:
        previous_driver_id = booking.driver_id
        assign_driver_to_booking(booking, driver_user, g.current_user)
        if previous_driver_id and previous_driver_id != driver_user.id:
            recalculate_driver_availability(
                previous_driver_id, exclude_booking_id=booking.id
            )
        log_admin_action(
            g.current_user.id,
            "assign_driver",
            "booking",
            booking.id,
            f"Assigned driver {driver_user.full_name} (id={driver_user.id}).",
        )
        notify_user(
            driver_user.id,
            f"New Assignment — Booking #{booking.id}",
            f"Pickup: {booking.pickup_location} → {booking.destination}.",
            booking.id,
        )
        notify_user(
            booking.customer_id,
            f"Driver Assigned — Booking #{booking.id}",
            f"{driver_user.full_name} has been assigned to your booking.",
            booking.id,
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not assign driver to booking."}), 500

    return jsonify({
        "message": "Driver assigned successfully.",
        "booking": booking.to_dict(include_history=True),
    }), 200


@admin_bp.route("/bookings/<int:booking_id>/cancel", methods=["PUT"])
@role_required("admin")
def admin_cancel_booking(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.status not in ADMIN_CANCELLABLE_STATUSES:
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
        log_admin_action(
            g.current_user.id,
            "cancel_booking",
            "booking",
            booking.id,
            "Cancelled by administrator.",
        )
        db.session.commit()
    except BookingTransitionError as exc:
        db.session.rollback()
        return jsonify({"error": str(exc)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not cancel booking."}), 500

    return jsonify({
        "message": "Booking cancelled by administrator.",
        "booking": booking.to_dict(include_history=True),
    }), 200


@admin_bp.route("/bookings/history", methods=["GET"])
@role_required("admin")
def list_booking_history():
    page, per_page = _parse_pagination()
    booking_id = request.args.get("booking_id", "").strip()

    query = BookingStatusHistory.query
    if booking_id:
        try:
            query = query.filter_by(booking_id=int(booking_id))
        except ValueError:
            return jsonify({"error": "booking_id must be an integer."}), 400

    pagination = query.order_by(
        BookingStatusHistory.created_at.desc(), BookingStatusHistory.id.desc()
    ).paginate(page=page, per_page=per_page, error_out=False)

    return jsonify({
        "history": [entry.to_dict() for entry in pagination.items],
        "pagination": _paginate_meta(pagination),
    }), 200


# ---------------- Pricing Management ----------------
@admin_bp.route("/pricing", methods=["GET"])
@role_required("admin")
def get_pricing_history():
    active = get_active_pricing_config()
    history = PricingConfig.query.order_by(PricingConfig.id.desc()).all()
    return jsonify({
        "active": active.to_dict(),
        "history": [p.to_dict() for p in history],
    }), 200


@admin_bp.route("/pricing", methods=["PUT"])
@role_required("admin")
def update_pricing():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    try:
        min_hours = int(data.get("minimum_hours"))
        min_charge = Decimal(str(data.get("minimum_charge")))
        extra_rate = Decimal(str(data.get("additional_hourly_rate")))
    except Exception:
        return jsonify({"error": "Valid numeric values are required for pricing."}), 400

    upi_id = clean_string(data.get("upi_id"), min_len=4, max_len=120)
    if min_hours < 1 or min_hours > 24:
        return jsonify({"error": "minimum_hours must be between 1 and 24."}), 400
    if min_charge < 0 or extra_rate < 0:
        return jsonify({"error": "Charges cannot be negative."}), 400
    if not upi_id or "@" not in upi_id:
        return jsonify({"error": "Please provide a valid UPI ID (e.g. name@upi)."}), 400

    try:
        PricingConfig.query.filter_by(is_active=True).update(
            {"is_active": False}, synchronize_session=False
        )
        new_cfg = PricingConfig(
            minimum_hours=min_hours,
            minimum_charge=min_charge,
            additional_hourly_rate=extra_rate,
            upi_id=upi_id,
            is_active=True,
            updated_by=g.current_user.id,
            effective_from=datetime.now(timezone.utc),
        )
        db.session.add(new_cfg)
        db.session.flush()
        log_admin_action(
            g.current_user.id,
            "update_pricing",
            "pricing_config",
            new_cfg.id,
            f"Min {min_hours}h / ₹{min_charge} / +₹{extra_rate}/h / UPI: {upi_id}",
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update pricing configuration."}), 500

    return jsonify({
        "message": "Pricing updated. Existing booking snapshots remain unchanged.",
        "active": new_cfg.to_dict(),
    }), 200


# ---------------- Payment Management ----------------
@admin_bp.route("/payments", methods=["GET"])
@role_required("admin")
def list_payments():
    page, per_page = _parse_pagination()
    status_filter = request.args.get("payment_status", "").strip().lower()
    query = Payment.query
    if status_filter:
        if status_filter not in VALID_PAYMENT_STATUSES:
            return jsonify({"error": "Invalid payment_status filter."}), 400
        query = query.filter_by(payment_status=status_filter)

    pagination = query.order_by(Payment.created_at.desc(), Payment.id.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return jsonify({
        "payments": [p.to_dict(include_booking_info=True) for p in pagination.items],
        "pagination": _paginate_meta(pagination),
    }), 200


@admin_bp.route("/payments/<int:payment_id>/resolve", methods=["PUT"])
@role_required("admin")
def resolve_payment(payment_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    target_status = (data.get("payment_status") or "").strip().lower()
    notes = clean_string(data.get("resolution_notes"), min_len=3, max_len=500)
    if target_status not in ("paid", "unpaid", "disputed"):
        return jsonify({"error": "payment_status must be 'paid', 'unpaid', or 'disputed'."}), 400
    if not notes:
        return jsonify({"error": "Please provide resolution notes."}), 400

    payment = db.session.get(Payment, payment_id)
    if not payment:
        return jsonify({"error": "Payment record not found."}), 404

    now = datetime.now(timezone.utc)
    try:
        payment.payment_status = target_status
        payment.resolution_notes = notes
        payment.resolved_by = g.current_user.id
        payment.resolved_at = now
        if target_status == "paid":
            payment.customer_confirmed_at = payment.customer_confirmed_at or now
            payment.driver_confirmed_at = payment.driver_confirmed_at or now

        log_admin_action(
            g.current_user.id,
            f"resolve_payment_{target_status}",
            "payment",
            payment.id,
            f"Booking #{payment.booking_id} set to {target_status}. Notes: {notes}",
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not resolve payment."}), 500

    return jsonify({
        "message": f"Payment resolved as '{target_status}'.",
        "payment": payment.to_dict(include_booking_info=True),
    }), 200


# ---------------- Analytics, Ratings Review & Audit Logs ----------------
@admin_bp.route("/analytics", methods=["GET"])
@role_required("admin")
def get_analytics():
    total_distance = (
        db.session.query(func.coalesce(func.sum(TripDetails.distance_km), 0)).scalar()
    )
    total_revenue = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.payment_status == "paid")
        .scalar()
    )

    # Daily bookings (last 14 days)
    daily_rows = (
        db.session.query(
            func.to_char(Booking.created_at, "YYYY-MM-DD").label("day"),
            func.count(Booking.id).label("count"),
        )
        .group_by("day")
        .order_by("day")
        .limit(14)
        .all()
    )

    # Monthly bookings & revenue
    monthly_rows = (
        db.session.query(
            func.to_char(Booking.created_at, "YYYY-MM").label("month"),
            func.count(Booking.id).label("bookings"),
            func.coalesce(func.sum(Booking.final_fare), 0).label("revenue"),
        )
        .group_by("month")
        .order_by("month")
        .limit(12)
        .all()
    )

    # Popular locations
    popular_pickups = (
        db.session.query(Booking.pickup_location, func.count(Booking.id).label("count"))
        .group_by(Booking.pickup_location)
        .order_by(func.count(Booking.id).desc())
        .limit(6)
        .all()
    )

    # Driver performance leaderboard
    driver_rows = DriverProfile.query.join(User, DriverProfile.user_id == User.id).all()
    driver_perf = []
    for dp in driver_rows:
        completed = Booking.query.filter_by(driver_id=dp.user_id, status="completed").all()
        km = sum(
            b.trip_details.distance_km
            for b in completed
            if b.trip_details and b.trip_details.distance_km is not None
        )
        driver_perf.append({
            "driver_name": dp.user.full_name,
            "completed_trips": len(completed),
            "total_km": int(km),
            "average_rating": get_average_rating(dp.user_id),
            "verification_status": dp.verification_status,
        })
    driver_perf.sort(key=lambda x: (-x["completed_trips"], -(x["average_rating"] or 0)))

    total_reqs = DriverBookingRequest.query.count()
    accepted_reqs = DriverBookingRequest.query.filter_by(status="accepted").count()
    rejected_reqs = DriverBookingRequest.query.filter_by(status="rejected").count()
    acceptance_rate = round((accepted_reqs / total_reqs) * 100, 1) if total_reqs else 0.0

    return jsonify({
        "summary": {
            "total_distance_km": int(total_distance or 0),
            "total_paid_revenue": float(total_revenue or 0),
            "total_ratings": Rating.query.count(),
            "reported_ratings": Rating.query.filter_by(reported=True).count(),
            "instant_bookings": Booking.query.filter_by(booking_type="instant").count(),
            "scheduled_bookings": Booking.query.filter_by(booking_type="scheduled").count(),
            "favourite_requests": Booking.query.filter(Booking.preferred_driver_id.isnot(None)).count(),
            "rejected_requests": rejected_reqs,
            "driver_acceptance_rate": acceptance_rate,
        },
        "daily_bookings": [{"date": r.day, "count": r.count} for r in daily_rows],
        "monthly_bookings": [
            {"month": r.month, "bookings": r.bookings, "revenue": float(r.revenue or 0)}
            for r in monthly_rows
        ],
        "popular_locations": [
            {"location": loc, "count": cnt} for loc, cnt in popular_pickups
        ],
        "driver_performance": driver_perf[:10],
    }), 200


@admin_bp.route("/ratings", methods=["GET"])
@role_required("admin")
def list_ratings():
    reported_only = request.args.get("reported", "false").lower() == "true"
    query = Rating.query
    if reported_only:
        query = query.filter_by(reported=True)
    items = query.order_by(Rating.created_at.desc()).limit(50).all()
    return jsonify({"ratings": [r.to_dict() for r in items]}), 200


@admin_bp.route("/audit-logs", methods=["GET"])
@role_required("admin")
def list_audit_logs():
    page, per_page = _parse_pagination()
    pagination = AdminAuditLog.query.order_by(
        AdminAuditLog.created_at.desc(), AdminAuditLog.id.desc()
    ).paginate(page=page, per_page=per_page, error_out=False)
    return jsonify({
        "logs": [entry.to_dict() for entry in pagination.items],
        "pagination": _paginate_meta(pagination),
    }), 200
