"""Firebase Admin SDK setup.

The service-account key is read from the FIREBASE_SERVICE_ACCOUNT environment
variable (the full JSON, or the JSON base64-encoded). It is never stored in the repo.
"""

import base64
import json
import os
from functools import lru_cache

import firebase_admin
from firebase_admin import credentials


def _load_service_account() -> dict | None:
    raw = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
    if not raw:
        return None
    if not raw.startswith("{"):
        raw = base64.b64decode(raw).decode("utf-8")
    return json.loads(raw)


@lru_cache(maxsize=1)
def get_app() -> firebase_admin.App | None:
    info = _load_service_account()
    if info is None:
        return None
    return firebase_admin.initialize_app(credentials.Certificate(info))


def firebase_status() -> str:
    try:
        return "connected" if get_app() else "not configured"
    except Exception:  # bad JSON or invalid key: report it, don't crash health
        return "error"
