"""Public/shared pricing endpoints (read-only)."""
from flask import Blueprint, jsonify, request

from app.services.pricing_service import calculate_estimate, get_active_pricing_config

pricing_bp = Blueprint("pricing", __name__, url_prefix="/api/pricing")


@pricing_bp.route("/current", methods=["GET"])
def current_pricing():
    cfg = get_active_pricing_config()
    return jsonify({"pricing": cfg.to_dict()}), 200


@pricing_bp.route("/estimate", methods=["GET"])
def estimate_fare():
    raw_hours = request.args.get("hours", "2")
    try:
        hours = int(raw_hours)
    except (TypeError, ValueError):
        return jsonify({"error": "hours must be a whole number."}), 400
    if hours < 1 or hours > 72:
        return jsonify({"error": "hours must be between 1 and 72."}), 400

    cfg = get_active_pricing_config()
    breakdown = calculate_estimate(hours, cfg)
    return jsonify({
        "pricing": cfg.to_dict(),
        "estimate": breakdown,
    }), 200
