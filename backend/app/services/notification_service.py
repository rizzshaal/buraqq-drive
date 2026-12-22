"""Lightweight in-app notification helper."""
from typing import Optional

from app.extensions import db
from app.models.notification import Notification


def notify_user(
    user_id: Optional[int],
    title: str,
    message: str,
    booking_id: Optional[int] = None,
) -> None:
    if not user_id:
        return
    db.session.add(
        Notification(
            user_id=user_id,
            booking_id=booking_id,
            title=title[:140],
            message=message,
            is_read=False,
        )
    )
