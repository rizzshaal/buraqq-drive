"""In-app notification endpoints."""
from flask import Blueprint, g, jsonify

from app.extensions import db
from app.models.notification import Notification
from app.utils.auth_decorators import auth_required

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notifications_bp.route("/", methods=["GET"])
@notifications_bp.route("", methods=["GET"])
@auth_required
def list_notifications():
    items = (
        Notification.query.filter_by(user_id=g.current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(30)
        .all()
    )
    unread = Notification.query.filter_by(
        user_id=g.current_user.id, is_read=False
    ).count()
    return jsonify({
        "notifications": [n.to_dict() for n in items],
        "unread_count": unread,
    }), 200


@notifications_bp.route("/<int:notif_id>/read", methods=["PUT"])
@auth_required
def mark_read(notif_id: int):
    notif = db.session.get(Notification, notif_id)
    if not notif or notif.user_id != g.current_user.id:
        return jsonify({"error": "Notification not found."}), 404
    notif.is_read = True
    db.session.commit()
    return jsonify({"notification": notif.to_dict()}), 200


@notifications_bp.route("/read-all", methods=["PUT"])
@auth_required
def mark_all_read():
    Notification.query.filter_by(user_id=g.current_user.id, is_read=False).update(
        {"is_read": True}, synchronize_session=False
    )
    db.session.commit()
    return jsonify({"message": "All notifications marked as read."}), 200
