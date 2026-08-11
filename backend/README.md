# CUE TMS Backend

FastAPI backend for the CUE Transport Management System (TMS).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | FastAPI |
| Database | Oracle DB (via `python-oracledb`) |
| Config | `python-dotenv` |

---

## File Structure

```
cue-tms-backend/
├── config/
│   └── settings.py          # Loads env vars: DB config, UPLOAD_PATH
├── database/
│   └── connection.py        # Oracle connection pool (get_connection)
├── models/                  # ORM / data models (if any)
├── repositories/            # Raw DB query functions (per module)
├── routers/                 # FastAPI APIRouter per module (mounted directly on the app, no shared prefix)
│   ├── capture_title_router.py
│   ├── standard_auth_router.py
│   ├── inc_dec_notes_router.py
│   ├── transport_modification_router.py
│   ├── inlieu_router.py
│   ├── copy_wepe_router.py
│   ├── vetting_router.py
│   ├── link_delink_router.py
│   └── dashboard_router.py
├── schemas/                 # Pydantic request/response schemas (per module)
├── services/                # Business logic layer (per module)
├── utils/                   # Shared utilities
├── .env.local               # Local environment variables (gitignored)
├── .env.staging             # Staging environment variables (gitignored)
├── main.py                  # App entry point, CORS, router registration
└── requirements.txt         # Python dependencies
```

---

## Environment Configuration

Copy the relevant file to `.env` before running:

```bash
# For local development
copy .env.local .env

# For staging / server
copy .env.staging .env
```

### Environment Variables

| Variable | Local | Staging |
|----------|-------|---------|
| `API_BASE_URL` | `http://localhost:8000/` | `http://131.3.54.120/` |
| `UPLOAD_PATH` | `D:/miso/` | `/srv/` |
| `DB_HOST` | `localhost` | `131.3.54.122` |
| `DB_PORT` | `1521` | `1521` |
| `DB_SERVICE_NAME` | `FREEPDB1` | `ORCLPDB1` |
| `DB_USER` | `SYSTEM` | `SYSTEM` |
| `DB_PASSWORD` | `oracle` | *(set securely)* |

---

## Setup & Run

### 1. Create and activate virtual environment

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# Linux / macOS
source venv/bin/activate
```

### 2. Install dependencies

```bash
# Online
pip install -r requirements.txt

# Offline (using bundled packages)
pip install --no-index --find-links=offline_packages -r requirements.txt
```

### 3. Configure environment

```bash
copy .env.local .env        # Windows (local)
cp .env.local .env          # Linux/macOS (local)
```

### 4. Run the development server

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 5. Run on staging server

```bash
copy .env.staging .env
uvicorn main:app --host 0.0.0.0 --port 8000
```

---

## API Overview

Endpoints are mounted at their router prefixes directly (no shared `/api` prefix).

| Module | Prefix |
|--------|--------|
| Capture Title | `/capture-title` |
| Standard Authorisation | `/standard-authorisation` |
| Inc/Dec General Notes | `/inc-dec-notes` |
| Transport Modification | `/transport-modification` |
| In Lieu Authorisation | `/inlieu` |
| Copy WE/PE | `/copy-wepe` |
| Transport UE Vetting | `/vetting` |
| Link / Delink SUS-WE/PE | `/link-delink` |
| Dashboard | `/dashboard` |

Health check endpoints:
- `GET /health` — confirms the server is running
- `GET /health/db` — confirms DB connectivity

Interactive API docs (Swagger UI): [http://localhost:8000/docs](http://localhost:8000/docs)

---

## CORS Whitelist

The following origins are allowed:

- `http://localhost:5173` (local Vite dev server)
- `http://131.3.54.120` (staging — HTTP)
- `https://131.3.54.120` (staging — HTTPS)
