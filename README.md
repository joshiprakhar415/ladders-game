# Ladders Game

Vite + React + TypeScript frontend (static) and a Python FastAPI API in `/api`, deployed together on Vercel.
Firebase Auth + Firestore for users and data.

## Layout

```
src/            React app (placeholder page in Phase 1)
src/lib/        Firebase client setup
api/            FastAPI app — all /api/* requests route to api/index.py on Vercel
docs/           Art direction and sketches
firestore.rules Deny-all for now; the API uses the Admin SDK
vercel.json     Build settings + /api rewrite
```

## Local development

```powershell
npm install
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env.local   # fill in values
```

Run the two servers in separate terminals:

```powershell
.venv\Scripts\python -m uvicorn api.index:app --reload --port 8000
npm run dev
```

Vite proxies `/api` to port 8000, so open http://localhost:5173.

For the API to read `FIREBASE_SERVICE_ACCOUNT` locally, set it in your shell before starting uvicorn.

## Environment variables (set in Vercel → Settings → Environment Variables)

| Name | Secret? | What |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | **yes** | Service-account key JSON (one line or base64). Never commit it. |
| `VITE_FIREBASE_API_KEY` | no | Firebase web config |
| `VITE_FIREBASE_AUTH_DOMAIN` | no | Firebase web config |
| `VITE_FIREBASE_PROJECT_ID` | no | Firebase web config |
| `VITE_FIREBASE_APP_ID` | no | Firebase web config |

## Health check

`GET /api/health` → `{"status":"ok","firebase":"connected|not configured|error","version":"…"}`
