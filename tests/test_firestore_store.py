"""The Firestore store can't run without real credentials, so these tests use a fake database to check
the queries and writes it builds."""

from unittest.mock import MagicMock

from google.api_core.exceptions import NotFound

from api.store import FirestoreStore


def make():
    store = FirestoreStore.__new__(FirestoreStore)
    store._db = MagicMock()
    col = store._db.collection.return_value.document.return_value.collection.return_value
    return store, col


def test_tasks_live_under_the_users_own_document():
    store, _col = make()
    store._col("u1")
    store._db.collection.assert_called_with("users")
    store._db.collection.return_value.document.assert_called_with("u1")
    store._db.collection.return_value.document.return_value.collection.assert_called_with("tasks")


def test_add_writes_one_document_and_returns_its_id():
    store, col = make()
    col.document.return_value.id = "abc"
    assert store.add("u1", {"name": "x"}) == "abc"
    col.document.return_value.set.assert_called_once_with({"name": "x"})


def test_one_month_uses_array_contains():
    store, col = make()
    col.where.return_value.stream.return_value = []
    store.list_by_months("u1", ["2026-12"])
    f = col.where.call_args.kwargs["filter"]
    assert (f.field_path, f.op_string, f.value) == ("months", "array_contains", "2026-12")


def test_several_months_use_one_array_contains_any_query():
    store, col = make()
    col.where.return_value.stream.return_value = []
    store.list_by_months("u1", ["2026-12", "2027-01"])
    assert col.where.call_count == 1
    f = col.where.call_args.kwargs["filter"]
    assert (f.field_path, f.op_string, f.value) == ("months", "array_contains_any", ["2026-12", "2027-01"])


def test_listed_documents_carry_their_id():
    store, col = make()
    snap = MagicMock(id="t9")
    snap.to_dict.return_value = {"name": "x"}
    col.where.return_value.stream.return_value = [snap]
    assert store.list_by_months("u1", ["2026-12"]) == [{"name": "x", "id": "t9"}]


def test_delete_is_a_single_write_that_requires_the_document_to_exist():
    store, col = make()
    assert store.delete("u1", "t1") is True
    store._db.write_option.assert_called_once_with(exists=True)
    col.document.assert_called_with("t1")
    col.document.return_value.delete.assert_called_once_with(option=store._db.write_option.return_value)


def test_deleting_a_missing_document_returns_false():
    store, col = make()
    col.document.return_value.delete.side_effect = NotFound("gone")
    assert store.delete("u1", "t1") is False


def test_ended_tasks_use_one_bounded_single_field_query():
    store, col = make()
    query = col.where.return_value.order_by.return_value.limit
    query.return_value.stream.return_value = []
    now = object()
    assert store.list_ended("u1", now, 200) == []
    f = col.where.call_args.kwargs["filter"]
    assert (f.field_path, f.op_string, f.value) == ("end", "<=", now)
    col.where.return_value.order_by.assert_called_once_with("end", direction="DESCENDING")
    query.assert_called_once_with(200)


def test_get_returns_none_for_a_missing_document():
    store, col = make()
    col.document.return_value.get.return_value = MagicMock(exists=False)
    assert store.get("u1", "t1") is None


def test_update_changes_fields_and_reports_a_missing_document():
    store, col = make()
    assert store.update("u1", "t1", {"name": "y"}) is True
    col.document.return_value.update.assert_called_once_with({"name": "y"})
    col.document.return_value.update.side_effect = NotFound("gone")
    assert store.update("u1", "t1", {"name": "y"}) is False
