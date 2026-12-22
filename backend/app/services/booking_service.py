"""Centralized booking lifecycle rules, driver suggestions, and ratings helpers."""
from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy import func

from app.extensions import db
from app.models.booking import Booking
from app.models.booking_history import BookingStatusHistory
from app.models.driver import DriverProfile
from app.models.rating import Rating
from app.models.user import User
from app.services.availability_service import has_active_booking, mark_driver_busy

ALLOWED_TRANSITIONS: Dict[str, Set[str]] = {
    "pending": {"assigned", "accepted", "cancelled"},
    "assigned": {"accepted", "rejected", "cancelled", "assigned"},
    "accepted": {"arrived", "in_progress", "cancelled", "assigned"},
    "arrived": {"in_progress", "cancelled", "assigned"},
    "rejected": {"assigned", "cancelled"},
    "in_progress": {"completed"},
    "completed": set(),
    "cancelled": set(),
}

CUSTOMER_CANCELLABLE_STATUSES: Set[str] = {"pending", "assigned", "accepted", "arrived"}
ADMIN_CANCELLABLE_STATUSES: Set[str] = {
    "pending",
    "assigned",
    "accepted",
    "arrived",
    "rejected",
}
ASSIGNABLE_STATUSES: Set[str] = {"pending", "assigned", "accepted", "arrived", "rejected"}

DRIVER_ALLOWED_TRANSITIONS: Dict[str, Set[str]] = {
    "assigned": {"accepted", "rejected"},
    "accepted": {"arrived", "in_progress"},
    "arrived": {"in_progress"},
    "in_progress": {"completed"},
}


class BookingTransitionError(ValueError):
    """Raised when a booking status change violates business rules."""


def record_status_change(
    booking: Booking,
    previous_status,
    new_status: str,
    changed_by_id: int,
) -> BookingStatusHistory:
    entry = BookingStatusHistory(
        booking_id=booking.id,
        previous_status=previous_status,
        new_status=new_status,
        changed_by=changed_by_id,
    )
    db.session.add(entry)
    return entry


def transition_booking_status(
    booking: Booking,
    new_status: str,
    actor: User,
) -> Booking:
    current = booking.status
    allowed = ALLOWED_TRANSITIONS.get(current, set())
    if new_status not in allowed:
        raise BookingTransitionError(
            f"Cannot transition booking from '{current}' to '{new_status}'."
        )

    booking.status = new_status
    record_status_change(
        booking=booking,
        previous_status=current,
        new_status=new_status,
        changed_by_id=actor.id,
    )
    return booking


def validate_driver_for_assignment(
    driver_user: User,
    exclude_booking_id: Optional[int] = None,
) -> Tuple[bool, str]:
    if not driver_user or driver_user.role != "driver":
        return False, "Selected user is not a registered driver."
    if driver_user.account_status != "active":
        return False, "Selected driver account is deactivated."
    profile = driver_user.driver_profile
    if not profile:
        return False, "Selected driver does not have a driver profile."
    if profile.verification_status != "approved":
        return False, "Cannot assign an unverified driver. Approve verification first."
    if profile.availability_status != "available":
        return (
            False,
            f"Driver is currently '{profile.availability_status}' and cannot be assigned.",
        )
    if has_active_booking(driver_user.id, exclude_booking_id=exclude_booking_id):
        return (
            False,
            "Driver already has an active or assigned booking and is currently Busy.",
        )
    return True, ""


def assign_driver_to_booking(
    booking: Booking,
    driver_user: User,
    admin_actor: User,
) -> Booking:
    if booking.status not in ASSIGNABLE_STATUSES:
        raise BookingTransitionError(
            f"Cannot assign a driver while booking status is '{booking.status}'."
        )

    eligible, err_msg = validate_driver_for_assignment(
        driver_user, exclude_booking_id=booking.id
    )
    if not eligible:
        raise BookingTransitionError(err_msg)

    previous_status = booking.status
    booking.driver_id = driver_user.id
    booking.status = "assigned"
    mark_driver_busy(driver_user.id)
    record_status_change(
        booking=booking,
        previous_status=previous_status,
        new_status="assigned",
        changed_by_id=admin_actor.id,
    )
    return booking


def get_average_rating(user_id: int) -> Optional[float]:
    val = (
        db.session.query(func.avg(Rating.overall_rating))
        .filter(Rating.reviewee_id == user_id)
        .scalar()
    )
    return round(float(val), 2) if val is not None else None


def get_suggested_drivers(booking: Booking) -> List[Dict]:
    """Rank eligible drivers by availability, workload, rating, and experience."""
    profiles = (
        DriverProfile.query.join(User, DriverProfile.user_id == User.id)
        .filter(
            User.account_status == "active",
            DriverProfile.verification_status == "approved",
            DriverProfile.availability_status == "available",
        )
        .all()
    )

    suggestions = []
    for p in profiles:
        active_count = Booking.query.filter(
            Booking.driver_id == p.user_id,
            Booking.status.in_(["assigned", "accepted", "arrived", "in_progress"]),
            Booking.id != booking.id,
        ).count()
        completed_count = Booking.query.filter_by(
            driver_id=p.user_id, status="completed"
        ).count()
        avg_rating = get_average_rating(p.user_id)

        # Lower active workload + higher rating + experience ranks highest
        score = (
            100
            - active_count * 25
            + (avg_rating or 4.0) * 8
            + min(p.experience_years, 20) * 1.5
        )
        suggestions.append({
            "user_id": p.user_id,
            "driver_profile_id": p.id,
            "full_name": p.user.full_name,
            "phone": p.user.phone,
            "license_number": p.license_number,
            "experience_years": p.experience_years,
            "availability_status": p.availability_status,
            "active_assignments": active_count,
            "completed_trips": completed_count,
            "average_rating": avg_rating,
            "match_score": round(score, 1),
        })

    suggestions.sort(key=lambda item: (-item["match_score"], item["active_assignments"]))
    return suggestions
