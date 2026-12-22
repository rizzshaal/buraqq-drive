"""Flask application factory for Buraqq Drive."""
from dotenv import load_dotenv
from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

load_dotenv()

from app.config import Config
from app.extensions import cors, db, jwt


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Initialize extensions
    db.init_app(app)
    jwt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )

    # Register JWT error handlers for consistent JSON responses
    @jwt.unauthorized_loader
    def missing_token_callback(_reason):
        return jsonify({"error": "Authentication token is required."}), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(_reason):
        return jsonify({"error": "Invalid authentication token."}), 401

    @jwt.expired_token_loader
    def expired_token_callback(_jwt_header, _jwt_payload):
        return jsonify({"error": "Authentication token has expired."}), 401

    @jwt.revoked_token_loader
    def revoked_token_callback(_jwt_header, _jwt_payload):
        return jsonify({"error": "Authentication token has been revoked."}), 401

    # Register global error handlers (never expose internal tracebacks)
    @app.errorhandler(HTTPException)
    def handle_http_exception(err):
        return jsonify({"error": err.description or err.name}), err.code

    @app.errorhandler(Exception)
    def handle_unexpected_exception(_err):
        db.session.rollback()
        return jsonify({"error": "An unexpected server error occurred."}), 500

    # Import models so SQLAlchemy metadata is registered
    from app import models  # noqa: F401

    # Register blueprints
    from app.routes.admin import admin_bp
    from app.routes.auth import auth_bp
    from app.routes.bookings import bookings_bp
    from app.routes.driver import driver_bp
    from app.routes.favourites import favourites_bp
    from app.routes.health import health_bp
    from app.routes.media import media_bp
    from app.routes.notifications import notifications_bp
    from app.routes.payments import payments_bp
    from app.routes.pricing import pricing_bp
    from app.routes.profiles import profiles_bp
    from app.routes.ratings import ratings_bp
    from app.routes.vehicles import vehicles_bp

    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(bookings_bp)
    app.register_blueprint(driver_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(vehicles_bp)
    app.register_blueprint(pricing_bp)
    app.register_blueprint(payments_bp)
    app.register_blueprint(ratings_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(media_bp)
    app.register_blueprint(favourites_bp)
    app.register_blueprint(profiles_bp)

    return app
