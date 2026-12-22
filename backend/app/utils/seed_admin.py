"""Helper script to create or update the initial administrator account.

Usage (PowerShell):
    $env:ADMIN_EMAIL = "admin@buraqqdrive.com"
    $env:ADMIN_PASSWORD = "YourStrongPassword123"
    $env:ADMIN_NAME = "Buraqq Admin"
    $env:ADMIN_PHONE = "+91 9000000000"
    .\\venv\\Scripts\\python.exe -m app.utils.seed_admin
"""
import os
import sys

from app import create_app
from app.extensions import db
from app.models.user import User
from app.utils.validators import is_valid_email, normalize_email, validate_password


def seed_admin() -> int:
    raw_email = os.getenv("ADMIN_EMAIL", "")
    password = os.getenv("ADMIN_PASSWORD", "")
    full_name = os.getenv("ADMIN_NAME", "Buraqq Administrator").strip()
    phone = os.getenv("ADMIN_PHONE", "+91 9000000000").strip()

    if not is_valid_email(raw_email):
        print("Error: Set a valid ADMIN_EMAIL environment variable.", file=sys.stderr)
        return 1

    ok_pw, pw_err = validate_password(password)
    if not ok_pw:
        print(f"Error: ADMIN_PASSWORD invalid - {pw_err}", file=sys.stderr)
        return 1

    email = normalize_email(raw_email)
    app = create_app()
    with app.app_context():
        existing = User.query.filter_by(email=email).first()
        if existing:
            if existing.role != "admin":
                print(
                    f"Error: User {email} already exists with role '{existing.role}'.",
                    file=sys.stderr,
                )
                return 1
            print(f"Admin account already exists: {email} (id={existing.id})")
            return 0

        admin = User(
            full_name=full_name,
            email=email,
            phone=phone,
            role="admin",
            account_status="active",
        )
        admin.set_password(password)
        db.session.add(admin)
        db.session.commit()
        print(f"Created admin account: {email} (id={admin.id})")
        return 0


if __name__ == "__main__":
    raise SystemExit(seed_admin())
