"""Two-party payment confirmation endpoints for Google Pay/UPI and Cash."""
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify

from app.extensions import db
from app.models.booking import Booking
from app.models.payment import Payment, VALID_PAYMENT_METHODS
from app.services.notification_service import notify_user
from app.utils.auth_decorators import auth_required, role_required
from app.utils.validators import clean_string, get_json_body

payments_bp = Blueprint("payments", __name__, url_prefix="/api/payments")


@payments_bp.route("/<int:booking_id>", methods=["GET"])
@auth_required
def get_payment(booking_id: int):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    user = g.current_user
    if not (
        user.role == "admin"
        or (user.role == "customer" and booking.customer_id == user.id)
        or (user.role == "driver" and booking.driver_id == user.id)
    ):
        return jsonify({"error": "Access denied."}), 403

    if not booking.payment:
        return jsonify({"payment": None}), 200
    return jsonify({"payment": booking.payment.to_dict()}), 200


@payments_bp.route("/<int:booking_id>/customer-confirm", methods=["POST"])
@role_required("customer")
def customer_confirm_payment(booking_id: int):
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.customer_id != g.current_user.id:
        return jsonify({"error": "You can only confirm payments for your own bookings."}), 403
    if booking.status != "completed":
        return jsonify({"error": "Payment can only be confirmed after trip completion."}), 400

    payment = booking.payment
    if not payment:
        return jsonify({"error": "Invoice/payment record has not been generated yet."}), 400
    if payment.payment_status == "paid":
        return jsonify({"error": "Payment is already verified as paid."}), 400

    method = (data.get("payment_method") or "").strip().lower()
    if method not in VALID_PAYMENT_METHODS:
        return jsonify({"error": "payment_method must be 'upi' or 'cash'."}), 400

    ref = None
    if method == "upi":
        ref = clean_string(data.get("transaction_reference"), min_len=4, max_len=120)
        if not ref:
            return jsonify({
                "error": "Please enter the UPI transaction reference number."
            }), 400

    try:
        payment.payment_method = method
        payment.transaction_reference = ref
        payment.customer_confirmed_at = datetime.now(timezone.utc)

        # Customer alone NEVER marks payment as verified/paid
        if payment.driver_confirmed_at is not None:
            payment.payment_status = "paid"
        else:
            payment.payment_status = "customer_confirmed"

        notify_user(
            booking.driver_id,
            f"Payment Submitted — Booking #{booking.id}",
            (
                f"Customer confirmed {method.upper()} payment of ₹{float(payment.amount):.2f}"
                + (f" (Ref: {ref})" if ref else "")
                + ". Please verify receipt independently."
            ),
            booking.id,
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not record payment confirmation."}), 500

    return jsonify({
        "message": (
            "Payment confirmed. Waiting for driver verification."
            if payment.payment_status != "paid"
            else "Payment verified by both parties."
        ),
        "payment": payment.to_dict(),
    }), 200


@payments_bp.route("/<int:booking_id>/driver-verify", methods=["POST"])
@role_required("driver")
def driver_verify_payment(booking_id: int):
    data = get_json_body() or {}
    received = data.get("received", True)
    dispute_reason = clean_string(data.get("dispute_reason"), min_len=3, max_len=500)

    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.driver_id != g.current_user.id:
        return jsonify({"error": "You can only verify payments for your assigned trips."}), 403
    if booking.status != "completed":
        return jsonify({"error": "Payment can only be verified after trip completion."}), 400

    payment = booking.payment
    if not payment:
        return jsonify({"error": "Payment record not found."}), 400

    try:
        if received:
            payment.driver_confirmed_at = datetime.now(timezone.utc)
            if payment.customer_confirmed_at is not None:
                payment.payment_status = "paid"
                payment.dispute_reason = None
                msg = "Payment verified as PAID."
                notify_user(
                    booking.customer_id,
                    f"Payment Verified — Booking #{booking.id}",
                    f"Driver confirmed receipt of ₹{float(payment.amount):.2f}. You can now rate your driver.",
                    booking.id,
                )
            else:
                payment.payment_status = "driver_confirmed"
                msg = "Driver receipt confirmed. Waiting for customer confirmation."
                notify_user(
                    booking.customer_id,
                    f"Driver Confirmed Receipt — Booking #{booking.id}",
                    "Please confirm your payment method to finalize the invoice.",
                    booking.id,
                )
        else:
            payment.payment_status = "disputed"
            payment.dispute_reason = dispute_reason or "Driver reported payment not received."
            msg = "Payment flagged as disputed for administrator review."
            notify_user(
                booking.customer_id,
                f"Payment Disputed — Booking #{booking.id}",
                payment.dispute_reason,
                booking.id,
            )

        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update payment verification."}), 500

    return jsonify({"message": msg, "payment": payment.to_dict()}), 200


@payments_bp.route("/<int:booking_id>/dispute", methods=["POST"])
@auth_required
def dispute_payment(booking_id: int):
    data = get_json_body() or {}
    reason = clean_string(data.get("reason"), min_len=3, max_len=500)
    if not reason:
        return jsonify({"error": "Please provide a reason for the dispute."}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking or not booking.payment:
        return jsonify({"error": "Booking payment not found."}), 404

    user = g.current_user
    if not (
        (user.role == "customer" and booking.customer_id == user.id)
        or (user.role == "driver" and booking.driver_id == user.id)
    ):
        return jsonify({"error": "Only the booking customer or driver can raise a dispute."}), 403

    try:
        booking.payment.payment_status = "disputed"
        booking.payment.dispute_reason = reason
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not flag dispute."}), 500

    return jsonify({
        "message": "Payment dispute raised. An administrator will review it.",
        "payment": booking.payment.to_dict(),
    }), 200
