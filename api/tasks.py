"""Task endpoints. Every route needs a logged-in user with a verified email and only ever sees that user's tasks."""

from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AwareDatetime, BaseModel

from api import ratelimit
from api import tasks_logic as rules
from api.auth import AuthUser, current_user, fail
from api.store import StoreUnavailable, Task, TaskStore, get_store

router = APIRouter(prefix="/api", tags=["tasks"])


def throttle(bucket: str, limit: int, window_seconds: int = 60):
    """A per-user speed limit. Keeps a runaway page or script from burning the free database quota."""

    def check(user: AuthUser = Depends(current_user)) -> None:
        if not ratelimit.allow(f"{bucket}:{user.uid}", limit, window_seconds):
            raise fail(429, "too_many_requests", "You're doing that too fast. Please wait a moment.")

    return check


def store_dep() -> TaskStore:
    try:
        return get_store()
    except StoreUnavailable:
        raise fail(503, "database_unavailable", "The database is not available right now.") from None


def rule_error(e: rules.TaskRuleError) -> HTTPException:
    return HTTPException(status_code=422, detail={"code": e.code, "message": e.message})


def iso(value: datetime) -> str:
    return value.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def stored_view(t: Task) -> dict[str, Any]:
    """A task as it is saved. Older tasks have no description or status, so they get the defaults."""
    return {
        "id": t["id"],
        "name": t["name"],
        "description": t.get("description") or "",
        "status": t.get("status") or rules.DEFAULT_STATUS,
        "start": iso(t["start"]),
        "end": iso(t["end"]),
        "months": t["months"],
        "createdAt": iso(t["createdAt"]),
    }


def task_view(t: Task) -> dict[str, Any]:
    """A stored task plus the calendar days (IST) it touches."""
    return {**stored_view(t), "days": [d.isoformat() for d in rules.days_touched(t["start"], t["end"])]}


def by_start(tasks: list[Task]) -> list[Task]:
    return sorted(tasks, key=lambda t: (t["start"], t["end"], t["id"]))


def not_found() -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "not_found", "message": "No such task."})


def find_clashes(store: TaskStore, uid: str, start: datetime, end: datetime, skip_id: str | None = None) -> list[Task]:
    """Unfinished tasks that share time with [start, end). Tasks of a day or more never clash, on either side:
    otherwise a week-long project would raise a warning for everything planned during it."""
    if rules.is_long(start, end):
        return []
    return by_start([
        t for t in store.list_by_months(uid, rules.months_touched(start, end))
        if t["id"] != skip_id
        and not rules.is_finished(t.get("status"))
        and not rules.is_long(t["start"], t["end"])
        and rules.overlaps(start, end, t["start"], t["end"])
    ])


Status = Literal["pending", "in_progress", "completed"]  # same values as rules.STATUSES


class TaskIn(BaseModel):
    name: str
    start: AwareDatetime
    end: AwareDatetime
    description: str = ""
    status: Status = "pending"
    confirm: bool = False


class TaskPatch(BaseModel):
    """Only the fields that change. Anything left out (or null) stays as it is."""

    name: str | None = None
    start: AwareDatetime | None = None
    end: AwareDatetime | None = None
    description: str | None = None
    status: Status | None = None
    confirm: bool = False


@router.post("/tasks", status_code=200, dependencies=[Depends(throttle("task-write", 60))])
def create_task(
    body: TaskIn,
    response: Response,
    confirm: bool = Query(False, description="Save even if the task overlaps others."),
    user: AuthUser = Depends(current_user),
    store: TaskStore = Depends(store_dep),
) -> dict[str, Any]:
    """Create a task. If it overlaps unfinished tasks and `confirm` is not true, nothing is saved: the reply has
    `saved: false` and lists the overlapping tasks so the app can ask, then send the same request with confirm=true."""
    try:
        name, start, end = rules.validate_task(body.name, body.start, body.end)
        description = rules.clean_description(body.description)
    except rules.TaskRuleError as e:
        raise rule_error(e) from None

    clashes = [] if rules.is_finished(body.status) else find_clashes(store, user.uid, start, end)
    if clashes and not (confirm or body.confirm):
        return {"saved": False, "warning": "overlap", "overlaps": [task_view(t) for t in clashes]}

    now = datetime.now(timezone.utc).replace(microsecond=0)
    data: Task = {
        "name": name, "description": description, "status": body.status,
        "start": start, "end": end, "months": rules.months_touched(start, end), "createdAt": now,
    }
    task_id = store.add(user.uid, data)
    response.status_code = 201
    return {"saved": True, "task": task_view({**data, "id": task_id}), "overlaps": [task_view(t) for t in clashes]}


@router.patch("/tasks/{task_id}", dependencies=[Depends(throttle("task-write", 60))])
def update_task(
    task_id: str,
    body: TaskPatch,
    user: AuthUser = Depends(current_user),
    store: TaskStore = Depends(store_dep),
) -> dict[str, Any]:
    """Edit, reschedule or change the status. New times get the same overlap warning as a new task."""
    old = store.get(user.uid, task_id) if task_id.strip() else None
    if old is None:
        raise not_found()
    try:
        name, start, end = rules.validate_task(
            old["name"] if body.name is None else body.name, body.start or old["start"], body.end or old["end"]
        )
        description = rules.clean_description(old.get("description") if body.description is None else body.description)
    except rules.TaskRuleError as e:
        raise rule_error(e) from None
    status = body.status or old.get("status") or rules.DEFAULT_STATUS

    moved = (start, end) != (old["start"], old["end"])
    if moved and not body.confirm and not rules.is_finished(status):
        clashes = find_clashes(store, user.uid, start, end, skip_id=task_id)
        if clashes:
            return {"saved": False, "warning": "overlap", "overlaps": [task_view(t) for t in clashes]}

    changes: Task = {
        "name": name, "description": description, "status": status,
        "start": start, "end": end, "months": rules.months_touched(start, end),
    }
    if not store.update(user.uid, task_id, changes):
        raise not_found()
    return {"saved": True, "task": task_view({**old, **changes}), "overlaps": []}


# Enough to catch everything that slipped, while keeping one request's database reads bounded.
OVERDUE_LOOKBACK = 200


@router.get("/tasks/overdue", dependencies=[Depends(throttle("task-read", 240))])
def list_overdue(user: AuthUser = Depends(current_user), store: TaskStore = Depends(store_dep)) -> dict[str, Any]:
    """Unfinished tasks whose end has passed, whatever month they are in. Looks at the 200 most recently ended tasks."""
    ended = store.list_ended(user.uid, datetime.now(timezone.utc), OVERDUE_LOOKBACK)
    return {"tasks": [task_view(t) for t in by_start(ended) if not rules.is_finished(t.get("status"))]}


@router.get("/tasks", dependencies=[Depends(throttle("task-read", 240))])
def list_tasks(
    month: str | None = Query(None, description="YYYY-MM"),
    day: str | None = Query(None, description="YYYY-MM-DD"),
    user: AuthUser = Depends(current_user),
    store: TaskStore = Depends(store_dep),
) -> dict[str, Any]:
    """Tasks touching a month or a day (in IST). Give exactly one of `month` or `day`."""
    if (month is None) == (day is None):
        raise HTTPException(status_code=422, detail={"code": "month_or_day", "message": "Give either month or day, not both."})
    try:
        if month is not None:
            key = rules.parse_month(month)
            tasks = store.list_by_months(user.uid, [key])
        else:
            the_day = rules.parse_day(day or "")
            key = the_day.isoformat()
            tasks = [
                t for t in store.list_by_months(user.uid, [the_day.strftime("%Y-%m")])
                if the_day in rules.days_touched(t["start"], t["end"])
            ]
    except rules.TaskRuleError as e:
        raise rule_error(e) from None
    return {"month" if month is not None else "day": key, "tasks": [task_view(t) for t in by_start(tasks)]}


@router.delete("/tasks/{task_id}", dependencies=[Depends(throttle("task-write", 60))])
def delete_task(task_id: str, user: AuthUser = Depends(current_user), store: TaskStore = Depends(store_dep)) -> dict[str, str]:
    if "/" in task_id or not task_id.strip():
        raise not_found()
    if not store.delete(user.uid, task_id):
        raise not_found()
    return {"status": "deleted"}


@router.get("/export", dependencies=[Depends(throttle("export", 6))])
def export_tasks(user: AuthUser = Depends(current_user), store: TaskStore = Depends(store_dep)) -> Response:
    """Your own backup: every task you have, as a JSON file."""
    import json

    tasks = [stored_view(t) for t in by_start(store.all(user.uid))]
    payload = {"exportedAt": iso(datetime.now(timezone.utc)), "user": {"uid": user.uid, "email": user.email}, "tasks": tasks}
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="tasks-backup.json"'},
    )
