import datetime
import json
import os
import re
import threading
import time
from flask import Flask, jsonify, request, send_from_directory
from google.cloud import firestore

app = Flask(__name__, static_folder="public", static_url_path="")

NAME_RE = re.compile(r"^[A-Z0-9]{3}$")
MAX_BODY_BYTES = 512
MAX_SCORE = 10_000_000
RATE_LIMIT_SECONDS = 3.0
DAILY_WRITE_CAP = 100

_rate_lock = threading.Lock()
_last_post_by_ip = {}
_db_client = None


def get_db():
    global _db_client
    if _db_client is None:
        _db_client = firestore.Client()
    return _db_client


def get_client_ip():
    forwarded = request.headers.get("X-Forwarded-For", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr or "unknown"


@app.route("/", methods=["GET"])
def serve_index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/api/scores", methods=["GET"])
def get_scores():
    db = get_db()
    docs = (
        db.collection("scores")
        .order_by("score", direction=firestore.Query.DESCENDING)
        .limit(10)
        .stream()
    )
    results = []
    for doc in docs:
        data = doc.to_dict() or {}
        if "name" in data and "score" in data:
            results.append({"name": data["name"], "score": data["score"]})
    return jsonify(results), 200


@app.route("/api/scores", methods=["POST"])
def post_score():
    raw_body = request.get_data()
    if not raw_body or len(raw_body) > MAX_BODY_BYTES:
        return jsonify({"error": "Invalid request size"}), 400

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return jsonify({"error": "Invalid JSON"}), 400

    if not isinstance(payload, dict) or set(payload.keys()) != {"name", "score"}:
        return jsonify({"error": "Invalid fields"}), 400

    name = payload.get("name")
    score = payload.get("score")

    if not isinstance(name, str) or not NAME_RE.match(name):
        return jsonify({"error": "Invalid name"}), 400

    if isinstance(score, bool) or not isinstance(score, int) or score < 0 or score > MAX_SCORE:
        return jsonify({"error": "Invalid score"}), 400

    client_ip = get_client_ip()
    now = time.monotonic()
    with _rate_lock:
        last_ts = _last_post_by_ip.get(client_ip)
        if last_ts is not None and (now - last_ts) < RATE_LIMIT_SECONDS:
            return jsonify({"error": "Rate limit exceeded"}), 429
        _last_post_by_ip[client_ip] = now

    db = get_db()
    today_str = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    meta_ref = db.collection("meta").document(f"daily-{today_str}")
    score_ref = db.collection("scores").document()

    @firestore.transactional
    def record_in_transaction(transaction):
        snap = meta_ref.get(transaction=transaction)
        current_count = 0
        if snap.exists:
            current_count = snap.to_dict().get("count", 0)
        if current_count >= DAILY_WRITE_CAP:
            return False
        transaction.set(meta_ref, {"count": current_count + 1}, merge=True)
        transaction.set(
            score_ref,
            {
                "name": name,
                "score": score,
                "timestamp": firestore.SERVER_TIMESTAMP,
            },
        )
        return True

    if not record_in_transaction(db.transaction()):
        return jsonify({"error": "Daily write cap reached"}), 429

    return jsonify({"name": name, "score": score}), 201


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8080))
    app.run(host="0.0.0.0", port=port)
