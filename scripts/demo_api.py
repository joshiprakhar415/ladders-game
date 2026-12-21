"""The real API with sample tasks in memory and no login, for trying the app locally at /demo.

Run `npm run demo:api` and `npm run dev`, then open http://localhost:5173/demo. Nothing is saved: stopping it
forgets every change. It only listens on this computer and is never part of the deployed site.
"""

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api import index, ratelimit  # noqa: E402
from api import tasks_logic as rules  # noqa: E402
from api.auth import AuthUser, current_user  # noqa: E402
from api.store import MemoryStore  # noqa: E402
from api.tasks import store_dep  # noqa: E402

USER = AuthUser(uid="demo", email="demo@example.com", email_verified=True)

# (name, description, status, start hour, length in hours), hours counted from the current hour
SAMPLES = [
    ("Client review", "Walk through the new calendar", "pending", -1, 3),
    ("Standup", "", "completed", -4, 0.5),
    ("Send invoice", "Invoice for November", "pending", -5, 1),
    ("Write test plan", "", "pending", 3, 2),
    ("Call the bank", "", "pending", 3, 0.25),
    ("Website redesign", "Month, week, day and status views", "pending", -60, 130),
    ("Family trip", "Train at 8 am", "pending", 90, 60),
    ("Pay rent", "", "pending", -24 * 9, 2),
    ("Quarter report", "Numbers, charts, summary", "pending", -24 * 35, 48),
    ("Dentist", "", "completed", -24 * 6, 1),
    ("Hiring round", "", "in_progress", 30, 72),
    ("Gym", "", "pending", 27, 1),
    ("Groceries", "", "pending", 28, 1),
    ("Book tickets", "", "pending", 29, 1),
    ("Plan January", "", "pending", 24 * 8, 24 * 6),
]


def seeded() -> MemoryStore:
    store = MemoryStore()
    hour = datetime.now(timezone.utc).replace(minute=30, second=0, microsecond=0)  # a whole hour in IST
    for name, description, status, offset, length in SAMPLES:
        start = hour + timedelta(hours=offset)
        end = start + timedelta(hours=length)
        store.add(USER.uid, {
            "name": name, "description": description, "status": status, "start": start, "end": end,
            "months": rules.months_touched(start, end), "createdAt": hour,
        })
    return store


if __name__ == "__main__":
    demo_store = seeded()
    ratelimit.reset()
    index.app.dependency_overrides[store_dep] = lambda: demo_store
    index.app.dependency_overrides[current_user] = lambda: USER
    uvicorn.run(index.app, host="127.0.0.1", port=8000)
