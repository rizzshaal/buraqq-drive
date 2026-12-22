"""Customer vehicle management endpoints."""
from flask import Blueprint, g, jsonify
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.booking import Booking
from app.models.vehicle import VALID_CATEGORIES, VALID_TRANSMISSIONS, Vehicle
from app.utils.auth_decorators import role_required
from app.utils.validators import clean_string, get_json_body

vehicles_bp = Blueprint("vehicles", __name__, url_prefix="/api/vehicles")


@vehicles_bp.route("/", methods=["GET"])
@vehicles_bp.route("", methods=["GET"])
@role_required("customer")
def list_vehicles():
    vehicles = (
        Vehicle.query.filter_by(customer_id=g.current_user.id)
        .order_by(Vehicle.created_at.desc(), Vehicle.id.desc())
        .all()
    )
    return jsonify({"vehicles": [v.to_dict() for v in vehicles]}), 200


@vehicles_bp.route("/", methods=["POST"])
@vehicles_bp.route("", methods=["POST"])
@role_required("customer")
def create_vehicle():
    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    manufacturer = clean_string(data.get("manufacturer"), min_len=2, max_len=80)
    model = clean_string(data.get("model"), min_len=1, max_len=80)
    category = clean_string(data.get("category"), min_len=2, max_len=40)
    registration_number = clean_string(data.get("registration_number"), min_len=4, max_len=30)
    colour = clean_string(data.get("colour"), min_len=2, max_len=40)
    transmission_type = (data.get("transmission_type") or "").strip().lower()
    notes = (data.get("notes") or "").strip() if isinstance(data.get("notes"), str) else None

    if not manufacturer:
        return jsonify({"error": "Vehicle manufacturer is required."}), 400
    if not model:
        return jsonify({"error": "Vehicle model is required."}), 400
    if not category:
        return jsonify({"error": "Vehicle category is required."}), 400
    if category not in VALID_CATEGORIES:
        category = "Other"
    if not registration_number:
        return jsonify({"error": "Registration number is required."}), 400
    registration_number = registration_number.upper()
    if not colour:
        return jsonify({"error": "Vehicle colour is required."}), 400
    if transmission_type not in VALID_TRANSMISSIONS:
        return jsonify({"error": "Transmission type must be 'manual' or 'automatic'."}), 400
    if notes and len(notes) > 500:
        return jsonify({"error": "Vehicle notes must not exceed 500 characters."}), 400

    existing = Vehicle.query.filter_by(
        customer_id=g.current_user.id, registration_number=registration_number
    ).first()
    if existing:
        return jsonify({"error": "This vehicle registration number is already saved."}), 409

    try:
        vehicle = Vehicle(
            customer_id=g.current_user.id,
            manufacturer=manufacturer,
            model=model,
            category=category,
            registration_number=registration_number,
            colour=colour,
            transmission_type=transmission_type,
            notes=notes or None,
        )
        db.session.add(vehicle)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "This vehicle registration number is already saved."}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not save vehicle."}), 500

    return jsonify({
        "message": "Vehicle added successfully.",
        "vehicle": vehicle.to_dict(),
    }), 201


@vehicles_bp.route("/<int:vehicle_id>", methods=["PUT"])
@role_required("customer")
def update_vehicle(vehicle_id: int):
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({"error": "Vehicle not found."}), 404
    if vehicle.customer_id != g.current_user.id:
        return jsonify({"error": "You can only edit your own vehicles."}), 403

    data = get_json_body()
    if not data:
        return jsonify({"error": "Invalid JSON request body."}), 400

    if "manufacturer" in data:
        m = clean_string(data.get("manufacturer"), min_len=2, max_len=80)
        if not m:
            return jsonify({"error": "Valid manufacturer is required."}), 400
        vehicle.manufacturer = m
    if "model" in data:
        mod = clean_string(data.get("model"), min_len=1, max_len=80)
        if not mod:
            return jsonify({"error": "Valid model is required."}), 400
        vehicle.model = mod
    if "category" in data:
        cat = clean_string(data.get("category"), min_len=2, max_len=40)
        vehicle.category = cat if cat in VALID_CATEGORIES else "Other"
    if "registration_number" in data:
        reg = clean_string(data.get("registration_number"), min_len=4, max_len=30)
        if not reg:
            return jsonify({"error": "Valid registration number is required."}), 400
        reg = reg.upper()
        dup = Vehicle.query.filter_by(customer_id=g.current_user.id, registration_number=reg).first()
        if dup and dup.id != vehicle.id:
            return jsonify({"error": "This registration number is already saved."}), 409
        vehicle.registration_number = reg
    if "colour" in data:
        col = clean_string(data.get("colour"), min_len=2, max_len=40)
        if not col:
            return jsonify({"error": "Valid colour is required."}), 400
        vehicle.colour = col
    if "transmission_type" in data:
        tr = (data.get("transmission_type") or "").strip().lower()
        if tr not in VALID_TRANSMISSIONS:
            return jsonify({"error": "Transmission type must be manual or automatic."}), 400
        vehicle.transmission_type = tr
    if "notes" in data:
        vehicle.notes = (data.get("notes") or "").strip()[:500] or None
    if data.get("is_default") is True:
        Vehicle.query.filter_by(customer_id=g.current_user.id).update(
            {"is_default": False}, synchronize_session=False
        )
        vehicle.is_default = True

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "This registration number is already saved."}), 409
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not update vehicle."}), 500

    return jsonify({"message": "Vehicle updated.", "vehicle": vehicle.to_dict()}), 200


@vehicles_bp.route("/<int:vehicle_id>", methods=["DELETE"])
@role_required("customer")
def delete_vehicle(vehicle_id: int):
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({"error": "Vehicle not found."}), 404
    if vehicle.customer_id != g.current_user.id:
        return jsonify({"error": "You can only remove your own vehicles."}), 403

    active_booking = Booking.query.filter(
        Booking.vehicle_id == vehicle.id,
        Booking.status.in_(["pending", "assigned", "accepted", "arrived", "in_progress"]),
    ).first()
    if active_booking:
        return jsonify({
            "error": f"Cannot remove vehicle while it is used in active Booking #{active_booking.id}."
        }), 409

    try:
        db.session.delete(vehicle)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not delete vehicle."}), 500

    return jsonify({"message": "Vehicle removed successfully."}), 200
