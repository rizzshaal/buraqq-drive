"""Centralized, transaction-safe automatic driver availability management.

Rules enforced server-side:
- Active booking statuses locking a driver as Busy: assigned, accepted, arrived, in_progress.
- When a driver accepts or is assigned a booking -> availability becomes 'busy'.
- While the driver has any active booking -> stays 'busy'; cannot switch to 'available'.
- When a booking is completed or cancelled -> recalculates availability:
    - If another active booking exists -> remains 'busy'.
    - Else if manual_offline is True -> becomes 'offline' (preserves manual preference).
    - Else -> becomes 'available'.
- When a driver rejects an open request -> previous availability is preserved.
- Row-level locking (SELECT ... FOR UPDATE) prevents race conditions and double booking.
"""
from typing import Optional, Tuple

from app.extensions import db
from app.models.booking import Booking
from app.models.driver import DriverProfile

ACTIVE_BOOKING_STATUSES = ("assigned", "accepted", "arrived", "in_progress")


def get_active_booking_for_driver(
    driver_user_id: int,
    exclude_booking_id: Optional[int] = None,
) -> Optional[Booking]:
    """Return any active/conflicting booking currently held by this driver."""
    query = Booking.query.filter(
        Booking.driver_id == driver_user_id,
        Booking.status.in_(ACTIVE_BOOKING_STATUSES),
    )
    if exclude_booking_id is not None:
        query = query.filter(Booking.id != exclude_booking_id)
    return query.order_by(Booking.id.asc()).first()


def has_active_booking(
    driver_user_id: int,
    exclude_booking_id: Optional[int] = None,
) -> bool:
    return get_active_booking_for_driver(driver_user_id, exclude_booking_id) is not None


def _lock_driver_profile(driver_user_id: int) -> Optional[DriverProfile]:
    return (
        DriverProfile.query.filter_by(user_id=driver_user_id)
        .with_for_update()
        .first()
    )


def mark_driver_busy(driver_user_id: int) -> Optional[DriverProfile]:
    """Mark a driver Busy inside the active DB transaction (locks profile row)."""
    profile = _lock_driver_profile(driver_user_id)
    if not profile:
        return None
    profile.availability_status = "busy"
    return profile


def recalculate_driver_availability(
    driver_user_id: Optional[int],
    exclude_booking_id: Optional[int] = None,
) -> Optional[DriverProfile]:
    """Recalculate a driver's availability from remaining active bookings + manual preference."""
    if not driver_user_id:
        return None
    profile = _lock_driver_profile(driver_user_id)
    if not profile:
        return None

    if has_active_booking(driver_user_id, exclude_booking_id=exclude_booking_id):
        profile.availability_status = "busy"
    elif profile.manual_offline:
        profile.availability_status = "offline"
    else:
        profile.availability_status = "available"
    return profile


def set_driver_manual_availability(
    driver_user_id: int,
    target_status: str,
) -> Tuple[bool, str, Optional[DriverProfile]]:
    """Apply a driver's manual availability request while respecting active trips."""
    profile = _lock_driver_profile(driver_user_id)
    if not profile:
        return False, "Driver profile not found.", None

    active_booking = get_active_booking_for_driver(driver_user_id)

    if target_status == "available":
        if active_booking:
            profile.availability_status = "busy"
            return (
                False,
                f"You have an active booking (#{active_booking.id}) and must remain Busy until it finishes.",
                profile,
            )
        profile.manual_offline = False
        profile.availability_status = "available"
        return True, "Availability updated to 'available'.", profile

    if target_status == "offline":
        profile.manual_offline = True
        if active_booking:
            profile.availability_status = "busy"
            return (
                True,
                f"Offline mode queued. You will stay Busy until Booking #{active_booking.id} is completed, then switch to Offline.",
                profile,
            )
        profile.availability_status = "offline"
        return True, "Availability updated to 'offline'.", profile

    # Manual busy
    profile.manual_offline = False
    profile.availability_status = "busy"
    return True, "Availability updated to 'busy'.", profile


def get_effective_availability_status(profile: Optional[DriverProfile]) -> str:
    """Compute real-time effective availability status for read endpoints."""
    if not profile:
        return "offline"
    if has_active_booking(profile.user_id):
        return "busy"
    return profile.availability_status
