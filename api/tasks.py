"""Task endpoints. Every route needs a logged-in user with a verified email and only ever sees that user's tasks."""

from datetime import datetime, timezone
from typing import Any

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


def task_view(t: Task) -> dict[str, Any]:
    """A stored task plus everything derived from it, so the frontend never has to work these out itself."""
    info = rules.classify(t["start"], t["end"])
    return {
        "id": t["id"],
        "name": t["name"],
        "start": iso(t["start"]),
        "end": iso(t["end"]),
        "months": t["months"],
        "createdAt": iso(t["createdAt"]),
        **info,
    }


def by_start(tasks: list[Task]) -> list[Task]:
    return sorted(tasks, key=lambda t: (t["start"], t["end"], t["id"]))


class TaskIn(BaseModel):
    name: str
    start: AwareDatetime
    end: AwareDatetime
    confirm: bool = False


@router.post("/tasks", status_code=200, dependencies=[Depends(throttle("task-write", 60))])
def create_task(
    body: TaskIn,
    response: Response,
    confirm: bool = Query(False, description="Save even if the task overlaps others."),
    user: AuthUser = Depends(current_user),
    store: TaskStore = Depends(store_dep),
) -> dict[str, Any]:
    """Create a task. If it overlaps existing tasks and `confirm` is not true, nothing is saved: the reply has
    `saved: false` and lists the overlapping tasks so the app can ask, then send the same request with confirm=true."""
    try:
        name, start, end = rules.validate_task(body.name, body.start, body.end)
    except rules.TaskRuleError as e:
        raise rule_error(e) from None

    months = rules.months_touched(start, end)
    clashes = by_start([t for t in store.list_by_months(user.uid, months) if rules.overlaps(start, end, t["start"], t["end"])])
    if clashes and not (confirm or body.confirm):
        return {"saved": False, "warning": "overlap", "overlaps": [task_view(t) for t in clashes]}

    now = datetime.now(timezone.utc).replace(microsecond=0)
    data: Task = {"name": name, "start": start, "end": end, "months": months, "createdAt": now}
    task_id = store.add(user.uid, data)
    response.status_code = 201
    return {"saved": True, "task": task_view({**data, "id": task_id}), "overlaps": [task_view(t) for t in clashes]}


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
        raise HTTPException(status_code=404, detail={"code": "not_found", "message": "No such task."})
    if not store.delete(user.uid, task_id):
        raise HTTPException(status_code=404, detail={"code": "not_found", "message": "No such task."})
    return {"status": "deleted"}


@router.get("/export", dependencies=[Depends(throttle("export", 6))])
def export_tasks(user: AuthUser = Depends(current_user), store: TaskStore = Depends(store_dep)) -> Response:
    """Your own backup: every task you have, as a JSON file."""
    import json

    tasks = [
        {"id": t["id"], "name": t["name"], "start": iso(t["start"]), "end": iso(t["end"]), "months": t["months"], "createdAt": iso(t["createdAt"])}
        for t in by_start(store.all(user.uid))
    ]
    payload = {"exportedAt": iso(datetime.now(timezone.utc)), "user": {"uid": user.uid, "email": user.email}, "tasks": tasks}
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="tasks-backup.json"'},
    )


@router.get("/tasks/classify", dependencies=[Depends(throttle("classify", 240))])
def classify_task(
    start: AwareDatetime,
    end: AwareDatetime,
    _user: AuthUser = Depends(current_user),
) -> dict[str, Any]:
    """What a time range would become, without saving anything. Powers the live preview in the create form."""
    try:
        _name, s, e = rules.validate_task("x", start, end)
    except rules.TaskRuleError as err:
        raise rule_error(err) from None
    return rules.classify(s, e)


@router.get("/object-types")
def list_object_types(_user: AuthUser = Depends(current_user)) -> dict[str, Any]:
    """The rule table, in the order the rules are checked."""
    return {
        "timezone": "Asia/Kolkata",
        "types": [{"type": t.type, "label": t.label, "priority": t.priority, "rule": t.rule} for t in rules.OBJECT_TYPES],
    }
