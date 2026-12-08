"""FastAPI entry point. On Vercel every /api/* request is routed here (see vercel.json)."""

from fastapi import FastAPI

from api.firebase_admin_client import firebase_status

app = FastAPI(title="Ladders Game API", docs_url="/api/docs", openapi_url="/api/openapi.json")

VERSION = "0.1.0"


@app.get("/api/health")
def health() -> dict[str, str]:
    """Liveness check; also reports whether the Firebase service account loaded."""
    return {"status": "ok", "firebase": firebase_status(), "version": VERSION}
