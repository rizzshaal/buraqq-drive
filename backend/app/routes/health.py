"""Health check endpoints for API and PostgreSQL database."""
from flask import Blueprint, jsonify
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db

health_bp = Blueprint("health", __name__, url_prefix="/api")


@health_bp.route("/health", methods=["GET"])
def api_health():
    return jsonify({
        "status": "ok",
        "service": "buraqq-drive-api",
        "version": "1.0.0",
    }), 200


@health_bp.route("/db-health", methods=["GET"])
def db_health():
    try:
        row = db.session.execute(
            text("SELECT current_database(), current_user")
        ).fetchone()
        return jsonify({
            "status": "ok",
            "database": row[0],
            "user": row[1],
        }), 200
    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "error": "Database connection failed",
        }), 503
