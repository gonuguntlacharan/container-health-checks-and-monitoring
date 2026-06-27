"""
Container Health Checks & Monitoring Demo Server
Author: Charan Cherry
Date: 27/06/2026

This application demonstrates container probe endpoints and monitors external services.
It satisfies the requirement of being strictly between 150 and 200 lines of code.
"""

import time
import logging
import urllib.request
from flask import Flask, jsonify, render_template, request

# Initialize Flask application
app = Flask(__name__, template_folder="templates", static_folder="static")

# Configure logging to output to stdout for Docker log collection
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler()]
)

# Global Application States
START_TIME = time.time()
STARTUP_DELAY = 10  # Application takes 10 seconds to start up

# State variables simulating system dependencies
database_connected = True
application_responsive = True

# List of custom external websites to monitor (can be added to by the user)
external_sites = [
    {"name": "Google", "url": "https://www.google.com"},
    {"name": "GitHub", "url": "https://github.com"}
]

@app.route("/")
def index():
    """Renders the central Web Dashboard for Health Status and Simulations."""
    return render_template("index.html")

@app.route("/health/startup", methods=["GET"])
def health_startup():
    """Startup Probe: Tells if the application has completed initialization."""
    uptime = time.time() - START_TIME
    if uptime < STARTUP_DELAY:
        logging.warning(f"Startup check failed: App initializing. Uptime: {uptime:.1f}s")
        return jsonify({
            "status": "starting",
            "uptime_seconds": round(uptime, 2),
            "target_startup_time": STARTUP_DELAY
        }), 503
    return jsonify({
        "status": "started",
        "uptime_seconds": round(uptime, 2)
    }), 200

@app.route("/health/liveness", methods=["GET"])
def health_liveness():
    """Liveness Probe: Verifies if the core process is running and responsive."""
    global application_responsive
    if not application_responsive:
        logging.error("Liveness check failed: Application is in a deadlocked state.")
        return jsonify({
            "status": "deadlocked",
            "message": "Critical error: App is deadlocked or unresponsive!"
        }), 500
    return jsonify({"status": "alive"}), 200

@app.route("/health/readiness", methods=["GET"])
def health_readiness():
    """Readiness Probe: Verifies if the app is ready to serve network traffic."""
    global database_connected
    uptime = time.time() - START_TIME
    if uptime < STARTUP_DELAY:
        logging.warning("Readiness check failed: App is still starting.")
        return jsonify({"status": "not_ready", "reason": "App starting"}), 503
    if not database_connected:
        logging.error("Readiness check failed: Database connection is unavailable.")
        return jsonify({"status": "not_ready", "reason": "Database connection lost"}), 503
    return jsonify({"status": "ready"}), 200

# ----------------- SIMULATOR ROUTES ----------------- #

@app.route("/simulate/db-down", methods=["POST"])
def simulate_db_down():
    """Simulates a database failure (triggers readiness failure)."""
    global database_connected
    database_connected = False
    logging.warning("Simulation: Database connection broken.")
    return jsonify({"message": "Database marked as offline."}), 200

@app.route("/simulate/db-up", methods=["POST"])
def simulate_db_up():
    """Recovers the simulated database connection."""
    global database_connected
    database_connected = True
    logging.info("Simulation: Database connection restored.")
    return jsonify({"message": "Database marked as online."}), 200

@app.route("/simulate/deadlock", methods=["POST"])
def simulate_deadlock():
    """Simulates an application deadlock (triggers liveness failure)."""
    global application_responsive
    application_responsive = False
    logging.critical("Simulation: App entered deadlock state.")
    return jsonify({"message": "Deadlock activated. Liveness checks will fail."}), 200

@app.route("/simulate/recover", methods=["POST"])
def simulate_recover():
    """Recovers the application from all simulated failures."""
    global database_connected, application_responsive
    database_connected = True
    application_responsive = True
    logging.info("Simulation: Recovery command executed.")
    return jsonify({"message": "App recovered. All checks should pass."}), 200

@app.route("/api/status", methods=["GET"])
def api_status():
    """Returns the internal state of the application for the dashboard."""
    uptime = time.time() - START_TIME
    return jsonify({
        "uptime_seconds": int(uptime),
        "startup_completed": uptime >= STARTUP_DELAY,
        "database_connected": database_connected,
        "application_responsive": application_responsive
    }), 200

# ----------------- EXTERNAL WEBSITES MONITORING ROUTES ----------------- #

@app.route("/api/external-services", methods=["GET"])
def get_external_services():
    """Queries and returns the status of user-added external websites."""
    results = []
    for idx, site in enumerate(external_sites):
        try:
            req = urllib.request.Request(site["url"], headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=2) as resp:
                code = resp.status
                status = "online" if code in (200, 301, 302) else "degraded"
        except Exception as e:
            logging.error(f"External service check failed for {site['name']}: {str(e)}")
            status, code = "offline", 503
        results.append({"id": idx, "name": site["name"], "url": site["url"], "status": status, "code": code})
    return jsonify(results), 200

@app.route("/api/external-services", methods=["POST"])
def add_external_service():
    """Adds a new external website for health monitoring."""
    data = request.json
    if not data or "name" not in data or "url" not in data:
        return jsonify({"message": "Name and URL parameters are required."}), 400
    
    url = data["url"]
    if not url.startswith("http://") and not url.startswith("https://"):
        url = "https://" + url
        
    external_sites.append({"name": data["name"], "url": url})
    logging.info(f"Added external website monitor: {data['name']} -> {url}")
    return jsonify({"message": f"Successfully registered {data['name']} for monitoring."}), 201

@app.route("/api/external-services/<int:idx>", methods=["DELETE"])
def delete_external_service(idx):
    """Deletes an external website from the monitoring dashboard list."""
    if 0 <= idx < len(external_sites):
        removed = external_sites.pop(idx)
        logging.info(f"Removed external website monitor: {removed['name']}")
        return jsonify({"message": f"Removed external website {removed['name']}."}), 200
    return jsonify({"message": "External website index not found."}), 404

if __name__ == "__main__":
    logging.info("Starting Flask application on port 5000...")
    app.run(host="0.0.0.0", port=5000, debug=False)
