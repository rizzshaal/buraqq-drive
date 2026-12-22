"""Input validation helpers for Buraqq Drive API requests."""
from datetime import datetime, timezone
import re
from typing import Optional, Tuple

from flask import request

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
PHONE_REGEX = re.compile(r"^\+?[0-9\-\s()]{7,20}$")


def get_json_body() -> Optional[dict]:
    """Return request body as a dict if valid JSON object, else None."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data


def normalize_email(email: str) -> str:
    return email.strip().lower()


def is_valid_email(email: str) -> bool:
    if not isinstance(email, str):
        return False
    return bool(EMAIL_REGEX.match(email.strip()))


def is_valid_phone(phone: str) -> bool:
    if not isinstance(phone, str):
        return False
    return bool(PHONE_REGEX.match(phone.strip()))


def validate_password(password: str) -> Tuple[bool, Optional[str]]:
    if not isinstance(password, str) or len(password) < 8:
        return False, "Password must be at least 8 characters long."
    if len(password) > 128:
        return False, "Password must not exceed 128 characters."
    if not any(ch.isalpha() for ch in password) or not any(ch.isdigit() for ch in password):
        return False, "Password must contain at least one letter and one number."
    return True, None


def clean_string(value, min_len: int = 1, max_len: int = 255) -> Optional[str]:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    if len(cleaned) < min_len or len(cleaned) > max_len:
        return None
    return cleaned


def parse_iso_datetime(value: str) -> Optional[datetime]:
    """Parse an ISO-8601 datetime string into a timezone-aware UTC datetime."""
    if not isinstance(value, str) or not value.strip():
        return None
    raw = value.strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)
