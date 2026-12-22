"""Entry point for running the Buraqq Drive Flask backend locally."""
import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    host = os.getenv("FLASK_HOST", "127.0.0.1")
    port = int(os.getenv("FLASK_PORT", "5000"))
    debug = app.config["DEBUG"]
    app.run(host=host, port=port, debug=debug)
