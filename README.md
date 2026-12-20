# Clear Air Window — Ahmedabad Campus Cricket Air-Quality Advisor

> **Built for WeMakeDevs Winter Hacks (Bharat Builds Tour · Dec 17–20, 2026)**
> Helping a campus cricket captain pick the safest ground and practice window during winter smog—even when nearby air-quality stations report unevenly or go stale.

---

## The Problem & The "Hard Part"

During winter in Ahmedabad, morning and evening temperature inversions trap PM2.5 close to the ground. A captain checking an AQI app sees two misleading numbers:
- **Ground A** shows **AQI 128**, but the nearest station is **9.2 km away** and **last reported 3 hours 40 minutes ago**.
- **Ground B** shows **AQI 142**, from a station **0.6 km next door** updated **12 minutes ago**.

Raw AQI alone misleads the captain. **Clear Air Window** solves this with a **Distance + Staleness Confidence Model**:
1. **Haversine Distance Decay** — Down-weights readings from distant stations that miss local traffic/construction plumes.
2. **Freshness Decay** — Down-weights stale readings during rapid winter smog shifts.
3. **Uncertainty Band (`[minAqi, maxAqi]`)** — Widens the expected AQI range when confidence drops, ranking grounds by **worst-case safe score** rather than naive raw AQI.
4. **Best Practice Windows** — Combines live hourly Open-Meteo Air Quality forecasts with station confidence to pick the best 2-hour cricket session (Early Morning, Late Morning, Afternoon, Evening).

---

## AWS Architecture

| Service | Role |
|---|---|
| **Amazon EventBridge** | Triggers the ingestion Lambda every 15 minutes (`rate(15 minutes)`) |
| **AWS Lambda (Ingest)** | Fetches live hourly PM2.5/PM10/US-AQI from Open-Meteo Air Quality API for Ahmedabad grounds, computes Haversine station distance, staleness, and confidence scores, and persists to DynamoDB |
| **Amazon DynamoDB** | Stores `GROUND#<id>` snapshots (`TS#<iso>`) with TTL and fast latest-reading queries |
| **AWS Lambda (API)** | Serves `/health`, `/grounds`, `/grounds/{id}/history`, `/ingest`, and `/simulate` over HTTP API Gateway with CORS |
| **AWS Amplify** | Hosts the React + Vite + Tailwind CSS dashboard (`frontend/`) |

---

## Project Structure

```text
clear-air-window/
├── backend/                 # AWS SAM + Python 3.12 Lambdas + Confidence Engine
│   ├── src/
│   │   ├── scoring.py       # Haversine distance, staleness decay, confidence & window ranking
│   │   ├── grounds_data.py  # Ahmedabad cricket grounds & reference station topology
│   │   ├── open_meteo.py    # Live Open-Meteo Air Quality API client + fallback
│   │   ├── ingest_handler.py# EventBridge -> Lambda -> DynamoDB ingestion
│   │   ├── api_handler.py   # API Gateway -> Lambda -> DynamoDB query & simulator
│   │   └── local_server.py  # Local HTTP dev server (zero AWS account needed to test)
│   ├── tests/
│   │   └── test_scoring.py  # Unit tests for confidence & ranking logic
│   ├── template.yaml        # AWS SAM template (DynamoDB, 2 Lambdas, EventBridge, HTTP API)
│   └── requirements.txt
├── frontend/                # React + Vite + Tailwind dashboard (AWS Amplify)
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js
│   │   └── components/
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── amplify.yml              # AWS Amplify monorepo build spec
└── .gitignore
```

---

## Quick Local Run

### 1. Backend (Local API)
```bash
cd backend
python -m unittest discover -s tests
python src/local_server.py
# Runs on http://127.0.0.1:8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5173
```

---

## AI Coding Tools Used
- Built with assistance from Antigravity (AI coding assistant) for scaffolding, confidence-scoring math review, AWS SAM template setup, and React UI implementation.
