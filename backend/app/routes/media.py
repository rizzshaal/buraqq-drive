"""Secure private media upload and authenticated RBAC-checked file serving."""
import os
import uuid

from flask import Blueprint, current_app, g, jsonify, request, send_file
from werkzeug.utils import secure_filename

from app.extensions import db
from app.models.booking import Booking
from app.models.driver import DriverProfile
from app.models.media_file import MediaFile, VALID_CATEGORIES, VALID_ENTITY_TYPES
from app.models.vehicle import Vehicle
from app.utils.auth_decorators import auth_required

media_bp = Blueprint("media", __name__, url_prefix="/api/media")

MIME_BY_EXT = {
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}


def _has_valid_image_magic(head_bytes: bytes, ext: str) -> bool:
    if ext in ("jpg", "jpeg"):
        return head_bytes.startswith(b"\xff\xd8\xff")
    if ext == "png":
        return head_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == "webp":
        return len(head_bytes) >= 12 and head_bytes[:4] == b"RIFF" and head_bytes[8:12] == b"WEBP"
    return False


def _ensure_upload_dir() -> str:
    folder = current_app.config["UPLOAD_FOLDER"]
    os.makedirs(folder, exist_ok=True)
    return folder


def _can_upload(user, entity_type: str, entity_id: int):
    if entity_type == "driver_doc":
        dp = db.session.get(DriverProfile, entity_id)
        if not dp:
            return None, "Driver profile not found.", 404
        if user.role != "admin" and dp.user_id != user.id:
            return None, "You can only upload documents to your own driver profile.", 403
        return dp.user_id, None, 200

    if entity_type == "vehicle":
        veh = db.session.get(Vehicle, entity_id)
        if not veh:
            return None, "Vehicle not found.", 404
        if user.role != "admin" and veh.customer_id != user.id:
            return None, "You can only upload photos for your own vehicle.", 403
        return veh.customer_id, None, 200

    if entity_type == "trip":
        b = db.session.get(Booking, entity_id)
        if not b:
            return None, "Booking not found.", 404
        if user.role == "admin":
            return b.customer_id, None, 200
        if user.role == "driver" and b.driver_id == user.id:
            return b.customer_id, None, 200
        if user.role == "customer" and b.customer_id == user.id:
            return b.customer_id, None, 200
        return None, "Access denied for this trip.", 403

    if entity_type == "user_avatar":
        if user.role != "admin" and entity_id != user.id:
            return None, "You can only upload your own profile photograph.", 403
        return entity_id, None, 200

    return None, "Invalid entity type.", 400


def _can_view(user, media: MediaFile) -> bool:
    if user.role == "admin":
        return True
    if media.owner_user_id == user.id or media.uploaded_by == user.id:
        return True

    if media.entity_type == "user_avatar":
        # Authenticated users may view profile avatars in booking/profile cards
        return True

    if media.entity_type == "driver_doc":
        # Sensitive identity/licence docs are strictly private to owner + admin.
        # Only driver profile_photo is visible to customers with a booking assigned to that driver.
        if media.category != "profile_photo":
            return False
        dp = db.session.get(DriverProfile, media.entity_id)
        if not dp:
            return False
        return (
            Booking.query.filter_by(customer_id=user.id, driver_id=dp.user_id).first()
            is not None
        )

    if media.entity_type == "vehicle":
        if user.role == "driver":
            return (
                Booking.query.filter(
                    Booking.vehicle_id == media.entity_id,
                    (Booking.driver_id == user.id) | (Booking.status == "pending"),
                ).first()
                is not None
            )
        return False

    if media.entity_type == "trip":
        b = db.session.get(Booking, media.entity_id)
        if not b:
            return False
        return b.customer_id == user.id or b.driver_id == user.id

    return False


@media_bp.route("/upload", methods=["POST"])
@auth_required
def upload_media():
    if "file" not in request.files:
        return jsonify({"error": "No file attached."}), 400

    file_obj = request.files["file"]
    if not file_obj or not file_obj.filename:
        return jsonify({"error": "Empty filename."}), 400

    entity_type = (request.form.get("entity_type") or "").strip().lower()
    raw_entity_id = request.form.get("entity_id", "")
    category = (request.form.get("category") or "").strip().lower()

    if entity_type not in VALID_ENTITY_TYPES:
        return jsonify({"error": "entity_type must be driver_doc, vehicle, trip, or user_avatar."}), 400
    try:
        entity_id = int(raw_entity_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid entity_id is required."}), 400
    if category not in VALID_CATEGORIES[entity_type]:
        return jsonify({"error": f"Invalid category for {entity_type}."}), 400

    owner_user_id, err, status_code = _can_upload(g.current_user, entity_type, entity_id)
    if err:
        return jsonify({"error": err}), status_code

    safe_orig = secure_filename(file_obj.filename)
    if "." not in safe_orig:
        return jsonify({"error": "Only JPG, PNG, and WEBP image files are allowed."}), 400
    ext = safe_orig.rsplit(".", 1)[1].lower()
    if ext not in current_app.config["ALLOWED_IMAGE_EXTENSIONS"]:
        return jsonify({"error": "Only JPG, PNG, and WEBP image files are allowed."}), 400

    data = file_obj.read()
    max_bytes = current_app.config["MAX_CONTENT_LENGTH"]
    if not data or len(data) > max_bytes:
        return jsonify({"error": f"Image size must be between 1 byte and {max_bytes // (1024 * 1024)} MB."}), 400
    if not _has_valid_image_magic(data[:16], ext):
        return jsonify({"error": "Uploaded file is not a valid image."}), 400

    stored_name = f"{uuid.uuid4().hex}.{ext}"
    upload_dir = _ensure_upload_dir()
    dest_path = os.path.join(upload_dir, stored_name)

    try:
        with open(dest_path, "wb") as out:
            out.write(data)

        record = MediaFile(
            owner_user_id=owner_user_id,
            entity_type=entity_type,
            entity_id=entity_id,
            category=category,
            stored_filename=stored_name,
            original_filename=safe_orig[:255],
            mime_type=MIME_BY_EXT[ext],
            file_size=len(data),
            uploaded_by=g.current_user.id,
        )
        db.session.add(record)
        db.session.commit()
    except Exception:
        db.session.rollback()
        if os.path.exists(dest_path):
            os.remove(dest_path)
        return jsonify({"error": "Could not store uploaded image."}), 500

    return jsonify({
        "message": "Image uploaded securely.",
        "media": record.to_dict(),
    }), 201


@media_bp.route("/list", methods=["GET"])
@auth_required
def list_media():
    entity_type = (request.args.get("entity_type") or "").strip().lower()
    raw_entity_id = request.args.get("entity_id", "")
    if entity_type not in VALID_ENTITY_TYPES:
        return jsonify({"error": "Invalid entity_type."}), 400
    try:
        entity_id = int(raw_entity_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid entity_id."}), 400

    rows = (
        MediaFile.query.filter_by(entity_type=entity_type, entity_id=entity_id)
        .order_by(MediaFile.created_at.desc())
        .all()
    )
    visible = [m.to_dict() for m in rows if _can_view(g.current_user, m)]
    return jsonify({"files": visible}), 200


@media_bp.route("/<int:media_id>/file", methods=["GET"])
@auth_required
def serve_media(media_id: int):
    media = db.session.get(MediaFile, media_id)
    if not media:
        return jsonify({"error": "File not found."}), 404
    if not _can_view(g.current_user, media):
        return jsonify({"error": "Access denied."}), 403

    full_path = os.path.join(current_app.config["UPLOAD_FOLDER"], media.stored_filename)
    if not os.path.exists(full_path):
        return jsonify({"error": "Stored file is missing."}), 404

    response = send_file(full_path, mimetype=media.mime_type, as_attachment=False)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "private, max-age=300"
    return response


@media_bp.route("/<int:media_id>", methods=["DELETE"])
@auth_required
def delete_media(media_id: int):
    media = db.session.get(MediaFile, media_id)
    if not media:
        return jsonify({"error": "File not found."}), 404
    if g.current_user.role != "admin" and media.uploaded_by != g.current_user.id:
        return jsonify({"error": "You can only delete files you uploaded."}), 403

    full_path = os.path.join(current_app.config["UPLOAD_FOLDER"], media.stored_filename)
    try:
        db.session.delete(media)
        db.session.commit()
        if os.path.exists(full_path):
            os.remove(full_path)
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not delete file."}), 500

    return jsonify({"message": "File removed."}), 200
