"""Where tasks are kept: users/{uid}/tasks/{id} in Firestore.

The API is the only thing that touches Firestore (browser access is blocked by the security rules), so the
data layer is a small interface with two implementations: Firestore for real, memory for tests.
"""

from datetime import datetime
from functools import lru_cache
from typing import Any, Protocol

from google.api_core.exceptions import NotFound
from google.cloud.firestore_v1.base_query import FieldFilter

from api.firebase_admin_client import get_app

Task = dict[str, Any]  # {id, name, description, status, start, end, months, createdAt}; times are timezone-aware UTC
# Tasks saved before December 2026 have no description or status; api/tasks.py fills in the defaults.


class StoreUnavailable(Exception):
    pass


class TaskStore(Protocol):
    def add(self, uid: str, data: Task) -> str: ...

    def list_by_months(self, uid: str, months: list[str]) -> list[Task]:
        """Tasks whose `months` share at least one entry with `months`."""

    def list_ended(self, uid: str, before: datetime, limit: int) -> list[Task]:
        """The most recently ended tasks whose end is at or before `before`."""

    def get(self, uid: str, task_id: str) -> Task | None: ...

    def update(self, uid: str, task_id: str, changes: Task) -> bool:
        """Change some fields. False if the task does not exist."""

    def delete(self, uid: str, task_id: str) -> bool:
        """True if a task was deleted, False if it did not exist."""

    def all(self, uid: str) -> list[Task]: ...


class FirestoreStore:
    def __init__(self) -> None:
        from firebase_admin import firestore

        app = get_app()
        if app is None:
            raise StoreUnavailable()
        self._db = firestore.client(app=app)

    def _col(self, uid: str):
        return self._db.collection("users").document(uid).collection("tasks")

    @staticmethod
    def _task(snap) -> Task:
        return {**snap.to_dict(), "id": snap.id}

    def add(self, uid: str, data: Task) -> str:
        ref = self._col(uid).document()
        ref.set(data)
        return ref.id

    def list_by_months(self, uid: str, months: list[str]) -> list[Task]:
        # One query however many months: array_contains(_any) needs no composite index.
        if len(months) == 1:
            query = self._col(uid).where(filter=FieldFilter("months", "array_contains", months[0]))
        else:
            query = self._col(uid).where(filter=FieldFilter("months", "array_contains_any", months))
        return [self._task(s) for s in query.stream()]

    def list_ended(self, uid: str, before: datetime, limit: int) -> list[Task]:
        # Filter and order on one field, so this needs no composite index.
        query = self._col(uid).where(filter=FieldFilter("end", "<=", before)).order_by("end", direction="DESCENDING").limit(limit)
        return [self._task(s) for s in query.stream()]

    def get(self, uid: str, task_id: str) -> Task | None:
        snap = self._col(uid).document(task_id).get()
        return self._task(snap) if snap.exists else None

    def update(self, uid: str, task_id: str, changes: Task) -> bool:
        try:
            self._col(uid).document(task_id).update(changes)  # fails if it is not there
        except NotFound:
            return False
        return True

    def delete(self, uid: str, task_id: str) -> bool:
        ref = self._col(uid).document(task_id)
        try:
            ref.delete(option=self._db.write_option(exists=True))  # one write, fails if it is not there
        except NotFound:
            return False
        return True

    def all(self, uid: str) -> list[Task]:
        return [self._task(s) for s in self._col(uid).stream()]


class MemoryStore:
    """Same behaviour, in memory. Used by the tests."""

    def __init__(self) -> None:
        self._data: dict[str, dict[str, Task]] = {}
        self._next = 0

    def add(self, uid: str, data: Task) -> str:
        self._next += 1
        task_id = f"t{self._next}"
        self._data.setdefault(uid, {})[task_id] = {**data, "id": task_id}
        return task_id

    def list_by_months(self, uid: str, months: list[str]) -> list[Task]:
        wanted = set(months)
        return [dict(t) for t in self._data.get(uid, {}).values() if wanted & set(t["months"])]

    def list_ended(self, uid: str, before: datetime, limit: int) -> list[Task]:
        ended = [dict(t) for t in self._data.get(uid, {}).values() if t["end"] <= before]
        return sorted(ended, key=lambda t: t["end"], reverse=True)[:limit]

    def get(self, uid: str, task_id: str) -> Task | None:
        t = self._data.get(uid, {}).get(task_id)
        return dict(t) if t else None

    def update(self, uid: str, task_id: str, changes: Task) -> bool:
        t = self._data.get(uid, {}).get(task_id)
        if t is None:
            return False
        t.update(changes)
        return True

    def delete(self, uid: str, task_id: str) -> bool:
        return self._data.get(uid, {}).pop(task_id, None) is not None

    def all(self, uid: str) -> list[Task]:
        return [dict(t) for t in self._data.get(uid, {}).values()]


@lru_cache(maxsize=1)
def _firestore_store() -> FirestoreStore:
    return FirestoreStore()


def get_store() -> TaskStore:
    """FastAPI dependency. Tests replace it with a MemoryStore."""
    return _firestore_store()

