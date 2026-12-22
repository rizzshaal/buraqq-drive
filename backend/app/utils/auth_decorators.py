"""Authentication and role-based access control decorators."""
from functools import wraps
from typing import Optional

from flask import g, jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from app.extensions import db
from app.models.user import User


def get_current_user() -> Optional[User]:
    """Load the currently authenticated user from the database."""
    identity = get_jwt_identity()
    if identity is None:
        return None
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return None
    return db.session.get(User, user_id)


def role_required(*allowed_roles: str):
    """Require a valid JWT, an active user account, and one of allowed_roles."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = get_current_user()
            if not user:
                return jsonify({"error": "User account not found."}), 401
            if user.account_status != "active":
                return jsonify({"error": "Your account is deactivated."}), 403
            if allowed_roles and user.role not in allowed_roles:
                return jsonify({"error": "Access denied for your role."}), 403
            g.current_user = user
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def auth_required(fn):
    """Require a valid JWT and an active user account of any role."""
    return role_required()(fn)
