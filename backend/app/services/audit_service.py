"""Helper for recording important administrative actions."""
from typing import Optional

from app.extensions import db
from app.models.audit_log import AdminAuditLog


def log_admin_action(
    admin_id: int,
    action: str,
    entity_type: str,
    entity_id: Optional[int] = None,
    details: Optional[str] = None,
) -> None:
    db.session.add(
        AdminAuditLog(
            admin_id=admin_id,
            action=action[:80],
            entity_type=entity_type[:40],
            entity_id=entity_id,
            details=details,
        )
    )
