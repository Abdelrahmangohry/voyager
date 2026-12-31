# Voyager — Retro-Future Arcade Game

[![CI](https://github.com/Abdelrahmangohry/voyager/actions/workflows/ci.yml/badge.svg)](https://github.com/Abdelrahmangohry/voyager/actions/workflows/ci.yml)

**Voyager** is a retro-future arcade space exploration game where players pilot a craft as Astronaut 311-C to connect stars in all 12 Zodiac constellations within a shrinking time limit—earning a place on a persistent global leaderboard backed by Cloud Firestore.

## Highlights & Architecture

- **Multi-Agent Workflows & `SKILL.md` Orchestration:** Built using a coordinated multi-agent workflow defined in [`.agents/skills/orchestration/SKILL.md`](.agents/skills/orchestration/SKILL.md), separating the HTML5 Canvas game engine (`public/game.js`), leaderboard/API server (`public/leaderboard.js`, `main.py`), and validation/deployment via a shared `window.Voyager` global bridge.
- **Google Cloud Run (`--max-instances=1`, `.gcloudignore`, Service Accounts):** Containerless source deployment (`gcloud run deploy --source .`) running Flask + Gunicorn (`Procfile`), capped at `--max-instances=1` for cost control, with `.gcloudignore` excluding `.venv/`, `.agents/`, `__pycache__/`, and local artifacts, and authenticating to Firestore via Application Default Credentials / Cloud Run Service Accounts (no hardcoded credentials).
- **Firestore Transactions & API Rate Limiting (`400` / `429`) + Input Validation:**
  - `POST /api/scores` validates payload size (`<= 512` bytes), JSON structure, strict field allowlist (`name`, `score`), 3-character alphanumeric callsign (`^[A-Z0-9]{3}$`), and integer score bounds (`0` to `10,000,000`), returning `400` on invalid input.
  - Enforces a thread-safe per-IP rate limit (1 request every 3 seconds using `X-Forwarded-For` + `threading.Lock`) and an atomic Firestore transaction daily write cap (`100` writes/UTC day in `meta/daily-<YYYY-MM-DD>`), returning `429` when exceeded.
- **Model Context Protocol (`Chrome DevTools MCP`) & Antigravity CLI (`agy`):** Designed for automated browser verification and local/cloud workflows using Chrome DevTools MCP and the Antigravity CLI (`agy`).

## Project Structure

```text
voyager/
├── .agents/skills/orchestration/SKILL.md  # Multi-agent orchestration & security contract
├── public/                                # Static frontend (HTML5 Canvas, CSS3, JS)
├── main.py                                # Flask API + static server + Firestore transactions
├── Procfile                               # Gunicorn entrypoint (single worker for in-memory rate limit)
├── requirements.txt                       # flask, gunicorn, google-cloud-firestore
├── .gcloudignore                          # Excludes .venv/, .agents/, __pycache__/, *.md
└── .gitignore                             # Excludes .venv/, __pycache__/, *.pyc, .DS_Store
```

## Run Locally

```bash
python -m venv .venv
# On Windows: .venv\Scripts\activate
# On macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

The server listens on `PORT` (default `8080`). Note that Firestore calls require Application Default Credentials (or a local Firestore emulator).

## Deploy to Google Cloud Run

```bash
gcloud run deploy voyager \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --max-instances=1
```
