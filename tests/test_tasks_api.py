import json
from datetime import datetime, timedelta, timezone
from typing import get_args

import pytest
from fastapi.testclient import TestClient

from api import auth as api_auth
from api import index, ratelimit
from api import tasks_logic as rules
from api.store import MemoryStore, get_store
from api.tasks import Status, store_dep

HEADERS = {"Authorization": "Bearer fake"}
ALICE = {"uid": "alice", "email": "alice@example.com", "email_verified": True}
BOB = {"uid": "bob", "email": "bob@example.com", "email_verified": True}


@pytest.fixture
def env(monkeypatch):
    ratelimit.reset()
    store = MemoryStore()
    index.app.dependency_overrides[store_dep] = lambda: store
    who = {"claims": ALICE}
    monkeypatch.setattr(api_auth, "verify_token", lambda _t: who["claims"])
    yield type("Env", (), {"client": TestClient(index.app), "store": store, "who": who})
    index.app.dependency_overrides.clear()


def post(env, name="Write report", start="2026-12-08T09:00:00+05:30", end="2026-12-08T11:00:00+05:30", **extra):
    return env.client.post("/api/tasks", headers=HEADERS, json={"name": name, "start": start, "end": end, **extra})


# ---------------------------------------------------------------- creating
def test_create_a_task(env):
    r = post(env)
    assert r.status_code == 201
    body = r.json()
    assert body["saved"] is True and body["overlaps"] == []
    t = body["task"]
    assert t["name"] == "Write report"
    assert t["start"] == "2026-12-08T03:30:00Z" and t["end"] == "2026-12-08T05:30:00Z"  # stored in UTC
    assert t["months"] == ["2026-12"]
    assert t["days"] == ["2026-12-08"]
    assert t["status"] == "pending" and t["description"] == ""
    assert t["id"]


def test_stored_document_has_the_documented_shape(env):
    post(env)
    (doc,) = env.store.all("alice")
    assert set(doc) == {"id", "name", "description", "status", "start", "end", "months", "createdAt"}
    assert doc["start"].utcoffset().total_seconds() == 0


def test_dec_to_jan_task(env):
    t = post(env, start="2026-12-31T20:00:00+05:30", end="2027-01-01T02:00:00+05:30").json()["task"]
    assert t["months"] == ["2026-12", "2027-01"]
    assert env.client.get("/api/tasks?month=2027-01", headers=HEADERS).json()["tasks"][0]["id"] == t["id"]
    assert env.client.get("/api/tasks?month=2026-12", headers=HEADERS).json()["tasks"][0]["id"] == t["id"]


@pytest.mark.parametrize(
    "payload, code",
    [
        ({"name": ""}, "name_required"),
        ({"name": "   "}, "name_required"),
        ({"name": "x" * 101}, "name_too_long"),
        ({"end": "2026-12-08T09:00:00+05:30"}, "end_before_start"),
        ({"end": "2026-12-08T08:00:00+05:30"}, "end_before_start"),
        ({"end": "2028-01-01T00:00:00+05:30"}, "too_long"),
    ],
)
def test_bad_tasks_are_rejected_and_not_saved(env, payload, code):
    r = post(env, **{"name": "ok", **payload})
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == code
    assert env.store.all("alice") == []


def test_times_without_a_timezone_are_rejected(env):
    assert post(env, start="2026-12-08T09:00:00", end="2026-12-08T10:00:00").status_code == 422


def test_missing_or_garbage_fields_are_rejected(env):
    assert env.client.post("/api/tasks", headers=HEADERS, json={"name": "x"}).status_code == 422
    assert post(env, start="not a date").status_code == 422


# ---------------------------------------------------------------- overlap warning
def test_overlap_warns_and_saves_nothing_until_confirmed(env):
    post(env, name="First")
    r = post(env, name="Second", start="2026-12-08T10:00:00+05:30", end="2026-12-08T12:00:00+05:30")
    assert r.status_code == 200
    body = r.json()
    assert body["saved"] is False and body["warning"] == "overlap"
    assert [t["name"] for t in body["overlaps"]] == ["First"]
    assert len(env.store.all("alice")) == 1


def test_confirm_in_query_saves_anyway(env):
    post(env, name="First")
    r = env.client.post(
        "/api/tasks?confirm=true", headers=HEADERS,
        json={"name": "Second", "start": "2026-12-08T10:00:00+05:30", "end": "2026-12-08T12:00:00+05:30"},
    )
    assert r.status_code == 201 and r.json()["saved"] is True
    assert [t["name"] for t in r.json()["overlaps"]] == ["First"]
    assert len(env.store.all("alice")) == 2


def test_confirm_in_body_saves_anyway(env):
    post(env, name="First")
    r = post(env, name="Second", start="2026-12-08T10:00:00+05:30", end="2026-12-08T12:00:00+05:30", confirm=True)
    assert r.status_code == 201 and len(env.store.all("alice")) == 2


def test_back_to_back_tasks_do_not_warn(env):
    post(env)
    r = post(env, name="Next", start="2026-12-08T11:00:00+05:30", end="2026-12-08T12:00:00+05:30")
    assert r.status_code == 201 and r.json()["overlaps"] == []


def test_overlap_is_found_across_a_month_boundary(env):
    post(env, name="Night", start="2026-12-31T22:00:00+05:30", end="2027-01-01T02:00:00+05:30")
    r = post(env, name="Jan", start="2027-01-01T01:00:00+05:30", end="2027-01-01T03:00:00+05:30")
    assert r.json()["saved"] is False  # the new task only touches January, the old one touches both months


def test_tasks_of_a_day_or_more_never_clash(env):
    assert post(env, name="Project", start="2026-12-07T09:00:00+05:30", end="2026-12-12T18:00:00+05:30").status_code == 201
    assert post(env, name="Meeting inside it").status_code == 201
    assert post(env, name="Trip over both", start="2026-12-08T00:00:00+05:30", end="2026-12-09T00:00:00+05:30").status_code == 201


def test_other_users_tasks_never_cause_warnings(env):
    post(env, name="Alice's")
    env.who["claims"] = BOB
    assert post(env, name="Bob's").status_code == 201


# ---------------------------------------------------------------- listing
def test_list_a_month_in_start_order(env):
    post(env, name="Later", start="2026-12-20T09:00:00+05:30", end="2026-12-20T10:00:00+05:30")
    post(env, name="Earlier", start="2026-12-02T09:00:00+05:30", end="2026-12-02T10:00:00+05:30")
    post(env, name="January", start="2027-01-05T09:00:00+05:30", end="2027-01-05T10:00:00+05:30")
    r = env.client.get("/api/tasks?month=2026-12", headers=HEADERS)
    assert r.status_code == 200 and r.json()["month"] == "2026-12"
    assert [t["name"] for t in r.json()["tasks"]] == ["Earlier", "Later"]


def test_list_a_day(env):
    post(env, name="Morning", start="2026-12-08T09:00:00+05:30", end="2026-12-08T10:00:00+05:30")
    post(env, name="Other day", start="2026-12-09T09:00:00+05:30", end="2026-12-09T10:00:00+05:30")
    post(env, name="Spans", start="2026-12-07T20:00:00+05:30", end="2026-12-09T02:00:00+05:30", confirm=True)  # overlaps Morning
    names = [t["name"] for t in env.client.get("/api/tasks?day=2026-12-08", headers=HEADERS).json()["tasks"]]
    assert names == ["Spans", "Morning"]


def test_a_task_ending_at_midnight_is_not_listed_on_the_next_day(env):
    post(env, name="Late", start="2026-12-08T22:00:00+05:30", end="2026-12-09T00:00:00+05:30")
    assert env.client.get("/api/tasks?day=2026-12-09", headers=HEADERS).json()["tasks"] == []
    assert len(env.client.get("/api/tasks?day=2026-12-08", headers=HEADERS).json()["tasks"]) == 1


def test_day_is_in_ist_not_utc(env):
    # 00:30 IST on the 9th is 19:00 UTC on the 8th.
    post(env, name="Night", start="2026-12-09T00:30:00+05:30", end="2026-12-09T01:30:00+05:30")
    assert env.client.get("/api/tasks?day=2026-12-08", headers=HEADERS).json()["tasks"] == []
    assert len(env.client.get("/api/tasks?day=2026-12-09", headers=HEADERS).json()["tasks"]) == 1


@pytest.mark.parametrize("query", ["", "month=2026-12&day=2026-12-08", "month=2026-13", "month=abc", "day=2026-02-30", "day=2026-12"])
def test_list_needs_exactly_one_valid_filter(env, query):
    assert env.client.get(f"/api/tasks?{query}", headers=HEADERS).status_code == 422


# ---------------------------------------------------------------- deleting
def test_delete_a_task(env):
    tid = post(env).json()["task"]["id"]
    r = env.client.delete(f"/api/tasks/{tid}", headers=HEADERS)
    assert r.status_code == 200 and r.json() == {"status": "deleted"}
    assert env.client.get("/api/tasks?month=2026-12", headers=HEADERS).json()["tasks"] == []


def test_delete_missing_task_is_404(env):
    assert env.client.delete("/api/tasks/nope", headers=HEADERS).status_code == 404


def test_cannot_delete_someone_elses_task(env):
    tid = post(env).json()["task"]["id"]
    env.who["claims"] = BOB
    assert env.client.delete(f"/api/tasks/{tid}", headers=HEADERS).status_code == 404
    env.who["claims"] = ALICE
    assert len(env.client.get("/api/tasks?month=2026-12", headers=HEADERS).json()["tasks"]) == 1


def test_users_only_see_their_own_tasks(env):
    post(env, name="Alice's")
    env.who["claims"] = BOB
    assert env.client.get("/api/tasks?month=2026-12", headers=HEADERS).json()["tasks"] == []
    assert json.loads(env.client.get("/api/export", headers=HEADERS).text)["tasks"] == []


# ---------------------------------------------------------------- export
def test_export_is_a_json_download_of_my_tasks(env):
    post(env, name="B", start="2026-12-09T09:00:00+05:30", end="2026-12-09T10:00:00+05:30")
    post(env, name="A", start="2026-12-08T09:00:00+05:30", end="2026-12-08T10:00:00+05:30")
    r = env.client.get("/api/export", headers=HEADERS)
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"]
    data = json.loads(r.text)
    assert data["user"] == {"uid": "alice", "email": "alice@example.com"}
    assert [t["name"] for t in data["tasks"]] == ["A", "B"]
    assert set(data["tasks"][0]) == {"id", "name", "description", "status", "start", "end", "months", "createdAt"}


def test_export_with_no_tasks(env):
    assert json.loads(env.client.get("/api/export", headers=HEADERS).text)["tasks"] == []


# ---------------------------------------------------------------- description and status
def test_create_with_description_and_status(env):
    t = post(env, description="  Q4 numbers\nand charts ", status="in_progress").json()["task"]
    assert t["description"] == "Q4 numbers\nand charts" and t["status"] == "in_progress"


def test_status_values_match_the_rules():
    assert get_args(Status) == rules.STATUSES


@pytest.mark.parametrize("status", ["overdue", "done", ""])
def test_overdue_and_unknown_statuses_cannot_be_stored(env, status):
    assert post(env, status=status).status_code == 422
    assert env.store.all("alice") == []


def test_tasks_saved_before_status_existed_still_work(env):
    start = datetime(2026, 12, 8, 4, tzinfo=timezone.utc)
    tid = env.store.add("alice", {"name": "Old", "start": start, "end": start + timedelta(hours=1), "months": ["2026-12"], "createdAt": start})
    (t,) = env.client.get("/api/tasks?month=2026-12", headers=HEADERS).json()["tasks"]
    assert t["status"] == "pending" and t["description"] == ""
    assert patch(env, tid, status="completed").json()["task"]["status"] == "completed"
    assert json.loads(env.client.get("/api/export", headers=HEADERS).text)["tasks"][0]["status"] == "completed"


# ---------------------------------------------------------------- editing
def patch(env, tid, **changes):
    return env.client.patch(f"/api/tasks/{tid}", headers=HEADERS, json=changes)


def test_edit_only_changes_what_was_sent(env):
    before = post(env, description="keep me").json()["task"]
    after = patch(env, before["id"], name="Renamed").json()["task"]
    assert after == {**before, "name": "Renamed"}
    assert patch(env, before["id"], description="").json()["task"]["description"] == ""


def test_rescheduling_moves_the_task_between_months(env):
    tid = post(env).json()["task"]["id"]
    t = patch(env, tid, start="2027-01-04T09:00:00+05:30", end="2027-01-04T11:00:00+05:30").json()["task"]
    assert t["months"] == ["2027-01"] and t["days"] == ["2027-01-04"]
    assert env.client.get("/api/tasks?month=2026-12", headers=HEADERS).json()["tasks"] == []
    assert len(env.client.get("/api/tasks?month=2027-01", headers=HEADERS).json()["tasks"]) == 1


def test_moving_onto_another_task_warns_until_confirmed(env):
    post(env, name="First")
    tid = post(env, name="Second", start="2026-12-09T09:00:00+05:30", end="2026-12-09T10:00:00+05:30").json()["task"]["id"]
    times = {"start": "2026-12-08T10:00:00+05:30", "end": "2026-12-08T10:30:00+05:30"}
    r = patch(env, tid, **times).json()
    assert r["saved"] is False and [t["name"] for t in r["overlaps"]] == ["First"]
    assert env.store.get("alice", tid)["months"] == ["2026-12"] and env.store.get("alice", tid)["start"].day == 9
    assert patch(env, tid, **times, confirm=True).json()["saved"] is True


def test_a_task_never_clashes_with_itself_or_with_finished_tasks(env):
    tid = post(env).json()["task"]["id"]
    assert patch(env, tid, end="2026-12-08T12:00:00+05:30").json()["saved"] is True
    patch(env, tid, status="completed")
    assert post(env, name="Same time").status_code == 201


@pytest.mark.parametrize(
    "changes, code",
    [({"name": " "}, "name_required"), ({"end": "2026-12-08T08:00:00+05:30"}, "end_before_start"),
     ({"description": "x" * 1001}, "description_too_long"), ({"status": "overdue"}, "invalid_input")],
)
def test_bad_edits_are_rejected_and_not_saved(env, changes, code):
    tid = post(env).json()["task"]["id"]
    before = env.store.get("alice", tid)
    r = patch(env, tid, **changes)
    assert r.status_code == 422 and r.json()["detail"]["code"] == code
    assert env.store.get("alice", tid) == before


def test_cannot_edit_missing_or_someone_elses_task(env):
    tid = post(env).json()["task"]["id"]
    assert patch(env, "nope", name="x").status_code == 404
    env.who["claims"] = BOB
    assert patch(env, tid, name="Hacked").status_code == 404
    assert env.store.get("alice", tid)["name"] == "Write report"


# ---------------------------------------------------------------- overdue
def test_overdue_lists_unfinished_past_tasks_from_any_month(env):
    now = datetime.now(timezone.utc)

    def add(name, start_days, end_days, **extra):
        times = {"start": (now + timedelta(days=start_days)).isoformat(), "end": (now + timedelta(days=end_days)).isoformat()}
        assert post(env, name=name, confirm=True, **times, **extra).status_code == 201

    add("Long ago", -70, -69)
    add("Yesterday", -2, -1, status="in_progress")
    add("Finished", -2, -1, status="completed")
    add("Running", -1, 1)
    add("Future", 1, 2)
    r = env.client.get("/api/tasks/overdue", headers=HEADERS)
    assert [t["name"] for t in r.json()["tasks"]] == ["Long ago", "Yesterday"]


# ---------------------------------------------------------------- security
@pytest.mark.parametrize(
    "method, path",
    [("POST", "/api/tasks"), ("GET", "/api/tasks?month=2026-12"), ("DELETE", "/api/tasks/x"), ("GET", "/api/export"),
     ("PATCH", "/api/tasks/x"), ("GET", "/api/tasks/overdue")],
)
def test_every_task_route_needs_a_login(method, path):
    assert TestClient(index.app).request(method, path).status_code == 401


def test_unverified_users_cannot_use_tasks(env):
    env.who["claims"] = {"uid": "carol", "email": "c@example.com", "email_verified": False}
    r = env.client.get("/api/tasks?month=2026-12", headers=HEADERS)
    assert r.status_code == 403


def test_database_down_is_a_clean_503(monkeypatch):
    index.app.dependency_overrides.clear()
    monkeypatch.setattr(api_auth, "verify_token", lambda _t: ALICE)
    from api import store

    def down():
        raise store.StoreUnavailable()

    monkeypatch.setattr("api.tasks.get_store", down)
    r = TestClient(index.app).get("/api/tasks?month=2026-12", headers=HEADERS)
    assert r.status_code == 503 and r.json()["detail"]["code"] == "database_unavailable"



# ---------------------------------------------------------------- hardening
def test_export_is_rate_limited(env):
    codes = [env.client.get("/api/export", headers=HEADERS).status_code for _ in range(8)]
    assert codes[:6] == [200] * 6 and codes[6:] == [429, 429]


def test_limits_are_per_user(env):
    for _ in range(7):
        env.client.get("/api/export", headers=HEADERS)
    env.who["claims"] = BOB
    assert env.client.get("/api/export", headers=HEADERS).status_code == 200


def test_client_errors_are_logged_and_limited(env, caplog):
    body = {"message": "boom", "where": "/day/2026-12-08", "stack": "a\nb"}
    assert env.client.post("/api/client-errors", headers=HEADERS, json=body).status_code == 202
    assert "boom" in caplog.text and "alice@example.com" not in caplog.text
    codes = [env.client.post("/api/client-errors", headers=HEADERS, json=body).status_code for _ in range(10)]
    assert codes[-1] == 429


def test_client_errors_need_a_login(env):
    assert env.client.post("/api/client-errors", json={"message": "x"}).status_code == 401


# ---------------------------------------------------------------- hardening found by exploratory testing
@pytest.mark.parametrize(
    "start, end",
    [("9999-12-31T23:00:00Z", "9999-12-31T23:30:00Z"), ("0001-01-01T00:00:00+05:30", "0001-01-01T01:00:00+05:30"), ("1999-12-31T00:00:00Z", "1999-12-31T01:00:00Z")],
)
def test_extreme_dates_are_rejected_not_crashed(env, start, end):
    r = post(env, start=start, end=end)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "date_out_of_range"


def test_invisible_only_name_is_rejected(env):
    assert post(env, name="​​ ﻿").json()["detail"]["code"] == "name_required"


def test_sub_minute_task_gets_a_clear_message(env):
    r = post(env, start="2026-12-10T09:00:10Z", end="2026-12-10T09:00:50Z")
    assert r.status_code == 422 and r.json()["detail"]["code"] == "too_short"


def test_malformed_input_uses_the_same_error_shape(env):
    r = post(env, start="tomorrow")
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "invalid_input" and "start" in r.json()["detail"]["message"]
