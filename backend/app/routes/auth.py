"""Authentication, password reset, and profile endpoints."""
from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from flask import Blueprint, current_app, g, jsonify
from flask_jwt_extended import create_access_token
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.utils.auth_decorators import auth_required
from app.utils.validators import (
    clean_string,
    get_json_body,
    is_valid_email,
    is_valid_phone,
    normalize_email,
    validate_password,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@auth_bp.route("/register", methods=["POST"])
def register():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    # Public self-registration is allowed only for customers.
    requested_role = data.get("role") or "customer"

    if not isinstance(requested_role, str):
        return jsonify({"error": "Invalid account role."}), 400

    requested_role = requested_role.strip().lower()

    allowed_roles = {"customer", "driver", "admin"}

    if requested_role not in allowed_roles:
        return jsonify({"error": "Invalid account role."}), 400

    if requested_role != "customer":
        return jsonify({
            "error": "Driver and administrator accounts can only be created by an administrator."
        }), 403

    full_name = clean_string(data.get("full_name"), min_len=2, max_len=120)
    raw_email = data.get("email", "")
    phone = clean_string(data.get("phone"), min_len=7, max_len=30)
    password = data.get("password", "")

    if not full_name:
        return jsonify({"error": "Full name must be between 2 and 120 characters."}), 400

    if not is_valid_email(raw_email):
        return jsonify({"error": "Please provide a valid email address."}), 400

    if not phone or not is_valid_phone(phone):
        return jsonify({"error": "Please provide a valid phone number."}), 400

    ok_pw, pw_err = validate_password(password)
    if not ok_pw:
        return jsonify({"error": pw_err}), 400

    email = normalize_email(raw_email)

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists."}), 409

    try:
        user = User(
            full_name=full_name,
            email=email,
            phone=phone,
            role="customer",
            account_status="active",
        )
        user.set_password(password)
        db.session.add(user)
        db.session.commit()

    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "An account with this email already exists."}), 409

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not complete registration."}), 500

    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role},
    )

    return jsonify({
        "message": "Registration successful.",
        "access_token": access_token,
        "user": user.to_dict(include_driver_profile=True),
    }), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    raw_email = data.get("email", "")
    password = data.get("password", "")

    if not is_valid_email(raw_email) or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required."}), 400

    email = normalize_email(raw_email)
    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password."}), 401

    if user.account_status != "active":
        return jsonify({
            "error": "Your account has been deactivated. Contact support."
        }), 403

    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role},
    )

    return jsonify({
        "message": "Login successful.",
        "access_token": access_token,
        "user": user.to_dict(include_driver_profile=True),
    }), 200


@auth_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    raw_email = data.get("email", "")

    if not is_valid_email(raw_email):
        return jsonify({"error": "Please provide a valid email address."}), 400

    email = normalize_email(raw_email)
    user = User.query.filter_by(email=email, account_status="active").first()

    response_payload = {
        "message": (
            "If an active account matches that email, a password reset token has been generated."
        )
    }

    if user:
        raw_token = secrets.token_urlsafe(32)
        expiry_minutes = current_app.config["PASSWORD_RESET_EXPIRY_MINUTES"]

        reset_record = PasswordResetToken(
            user_id=user.id,
            token_hash=_hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=expiry_minutes),
        )

        try:
            db.session.add(reset_record)
            db.session.commit()

        except Exception:
            db.session.rollback()
            return jsonify({
                "error": "Could not process password reset request."
            }), 500

        if current_app.config["EXPOSE_RESET_TOKEN_IN_DEV"]:
            response_payload["dev_reset_token"] = raw_token
            response_payload["expires_in_minutes"] = expiry_minutes

    return jsonify(response_payload), 200


@auth_bp.route("/reset-password", methods=["POST"])
def reset_password():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    raw_token = clean_string(data.get("token"), min_len=10, max_len=256)
    new_password = data.get("new_password", "")

    if not raw_token:
        return jsonify({"error": "Reset token is required."}), 400

    ok_pw, pw_err = validate_password(new_password)
    if not ok_pw:
        return jsonify({"error": pw_err}), 400

    now = datetime.now(timezone.utc)
    token_hash = _hash_token(raw_token)

    reset_record = PasswordResetToken.query.filter_by(
        token_hash=token_hash
    ).first()

    if (
        not reset_record
        or reset_record.used_at is not None
        or reset_record.expires_at < now
    ):
        return jsonify({
            "error": "Invalid or expired password reset token."
        }), 400

    user = db.session.get(User, reset_record.user_id)

    if not user or user.account_status != "active":
        return jsonify({
            "error": "Account not eligible for password reset."
        }), 400

    try:
        user.set_password(new_password)
        reset_record.used_at = now
        db.session.commit()

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not reset password."}), 500

    return jsonify({
        "message": "Password has been reset successfully."
    }), 200


@auth_bp.route("/me", methods=["GET"])
@auth_required
def get_me():
    return jsonify({
        "user": g.current_user.to_dict(include_driver_profile=True)
    }), 200


@auth_bp.route("/me", methods=["PUT"])
@auth_required
def update_me():
    data = get_json_body()

    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    forbidden_fields = {
        "role",
        "account_status",
        "password_hash",
        "id",
        "email",
    }

    if forbidden_fields.intersection(data.keys()):
        return jsonify({
            "error": "You are not allowed to modify restricted account fields."
        }), 403

    user = g.current_user
    updated = False

    if "full_name" in data:
        full_name = clean_string(
            data.get("full_name"),
            min_len=2,
            max_len=120,
        )

        if not full_name:
            return jsonify({
                "error": "Full name must be between 2 and 120 characters."
            }), 400

        user.full_name = full_name
        updated = True

    if "phone" in data:
        phone = clean_string(
            data.get("phone"),
            min_len=7,
            max_len=30,
        )

        if not phone or not is_valid_phone(phone):
            return jsonify({
                "error": "Please provide a valid phone number."
            }), 400

        user.phone = phone
        updated = True

    if "address" in data:
        raw_addr = data.get("address")

        if raw_addr is None or (
            isinstance(raw_addr, str) and not raw_addr.strip()
        ):
            user.address = None
            updated = True

        elif isinstance(raw_addr, str) and len(raw_addr.strip()) <= 500:
            user.address = raw_addr.strip()
            updated = True

        else:
            return jsonify({
                "error": "Address must not exceed 500 characters."
            }), 400

    if not updated:
        return jsonify({
            "error": "No valid fields provided to update."
        }), 400

    try:
        db.session.commit()

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update profile."}), 500

    return jsonify({
        "message": "Profile updated successfully.",
        "user": user.to_dict(include_driver_profile=True),
    }), 200


@auth_bp.route("/change-password", methods=["PUT"])
@auth_required
def change_password():
    data = get_json_body()

    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    current_password = data.get("current_password", "")
    new_password = data.get("new_password", "")

    if (
        not isinstance(current_password, str)
        or not g.current_user.check_password(current_password)
    ):
        return jsonify({
            "error": "Current password is incorrect."
        }), 400

    ok_pw, pw_err = validate_password(new_password)

    if not ok_pw:
        return jsonify({"error": pw_err}), 400

    try:
        g.current_user.set_password(new_password)
        db.session.commit()

    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not change password."}), 500

    return jsonify({
        "message": "Password changed successfully."
    }), 200


@auth_bp.route("/logout", methods=["POST"])
@auth_required
def logout():
    return jsonify({
        "message": "Logged out successfully."
    }), 200
