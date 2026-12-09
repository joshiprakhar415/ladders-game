from datetime import datetime, timedelta, timezone

import pytest

from api import tasks_logic as r

IST = r.IST
UTC = timezone.utc


def ist(y, mo, d, h=0, mi=0):
    return datetime(y, mo, d, h, mi, tzinfo=IST)


def days(start, end):
    return [d.isoformat() for d in r.days_touched(start, end)]


# ---------------------------------------------------------------- time zone
def test_ist_is_five_thirty_ahead_of_utc():
    assert ist(2026, 12, 8, 5, 30).astimezone(UTC) == datetime(2026, 12, 8, 0, 0, tzinfo=UTC)


def test_the_day_is_decided_in_ist_not_utc():
    # 19:00 UTC on the 8th is 00:30 IST on the 9th: this task belongs to the 9th.
    start = datetime(2026, 12, 8, 19, 0, tzinfo=UTC)
    end = datetime(2026, 12, 8, 20, 0, tzinfo=UTC)
    assert days(start, end) == ["2026-12-09"]
    # 18:30 UTC is exactly 00:00 IST, the start of the 9th.
    assert days(datetime(2026, 12, 8, 18, 30, tzinfo=UTC), datetime(2026, 12, 8, 19, 30, tzinfo=UTC)) == ["2026-12-09"]
    # 18:29 UTC is still the 8th in IST.
    assert days(datetime(2026, 12, 8, 18, 29, tzinfo=UTC), datetime(2026, 12, 8, 18, 30, tzinfo=UTC)) == ["2026-12-08"]


# ---------------------------------------------------------------- midnight
def test_task_crossing_midnight_touches_two_days():
    assert days(ist(2026, 12, 8, 23, 0), ist(2026, 12, 9, 1, 0)) == ["2026-12-08", "2026-12-09"]
    assert r.classify(ist(2026, 12, 8, 23, 0), ist(2026, 12, 9, 1, 0))["type"] == "snake"


def test_ending_exactly_at_midnight_does_not_touch_the_next_day():
    assert days(ist(2026, 12, 9, 22, 0), ist(2026, 12, 10, 0, 0)) == ["2026-12-09"]
    assert r.classify(ist(2026, 12, 9, 22, 0), ist(2026, 12, 10, 0, 0))["type"] == "tree"


def test_one_minute_past_midnight_does_touch_the_next_day():
    assert days(ist(2026, 12, 9, 22, 0), ist(2026, 12, 10, 0, 1)) == ["2026-12-09", "2026-12-10"]


def test_starting_exactly_at_midnight_belongs_to_that_day():
    assert days(ist(2026, 12, 9, 0, 0), ist(2026, 12, 9, 0, 1)) == ["2026-12-09"]


def test_a_full_24_hour_day_is_one_day():
    assert days(ist(2026, 12, 9, 0, 0), ist(2026, 12, 10, 0, 0)) == ["2026-12-09"]


def test_24_hours_starting_mid_day_is_two_days():
    assert days(ist(2026, 12, 9, 9, 0), ist(2026, 12, 10, 9, 0)) == ["2026-12-09", "2026-12-10"]


# ---------------------------------------------------------------- object rules
@pytest.mark.parametrize(
    "start, end, count, kind",
    [
        (ist(2026, 12, 1, 9), ist(2026, 12, 1, 17), 1, "tree"),
        (ist(2026, 12, 1, 0), ist(2026, 12, 2, 0), 1, "tree"),  # a full day is still one day
        (ist(2026, 12, 1, 0), ist(2026, 12, 3, 0), 2, "snake"),  # 2 days, one month
        (ist(2026, 12, 1, 0), ist(2026, 12, 4, 0), 3, "snake"),  # exactly 3 days, one month
        (ist(2026, 12, 1, 0), ist(2026, 12, 5, 0), 4, "log"),  # exactly 4 days: first log
        (ist(2026, 12, 1, 9), ist(2026, 12, 5, 9), 5, "log"),  # exactly 96 hours, but it touches 5 calendar days
        (ist(2026, 12, 1, 0), ist(2026, 12, 8, 0), 7, "log"),
        (ist(2026, 12, 1, 0), ist(2026, 12, 9, 0), 8, "log"),  # no upper limit: long tasks are still logs
        (ist(2026, 12, 1, 0), ist(2026, 12, 4, 0, 1), 4, "log"),  # 3 days and 1 minute tips into a 4th day
        (ist(2026, 12, 30, 12), ist(2027, 1, 1, 12), 3, "ladder"),  # 3 days, crosses Dec -> Jan
        (ist(2026, 12, 31, 23), ist(2027, 1, 1, 1), 2, "ladder"),  # 2 days, crosses the month end
        (ist(2026, 11, 30, 12), ist(2026, 12, 1, 12), 2, "ladder"),
        (ist(2026, 12, 30, 12), ist(2026, 12, 31, 12), 2, "snake"),  # ends on the last day: still one month
        (ist(2026, 12, 31, 20), ist(2027, 1, 1, 0), 1, "tree"),  # ends at midnight: never enters January
        (ist(2026, 12, 29, 0), ist(2027, 1, 2, 0), 4, "log"),  # 4+ days wins over crossing months
    ],
)
def test_object_type_rules(start, end, count, kind):
    result = r.classify(start, end)
    assert result["dayCount"] == count
    assert result["type"] == kind


def test_rules_are_listed_in_priority_order():
    assert [(t.priority, t.type) for t in r.OBJECT_TYPES] == [(1, "log"), (2, "ladder"), (3, "snake"), (4, "tree")]


def test_every_day_and_month_count_gets_exactly_one_object():
    for days in range(1, 400):
        for months in range(1, 14):
            assert r.object_type(days, months) in {"tree", "snake", "ladder", "log"}


def test_zero_days_is_not_a_task():
    with pytest.raises(ValueError):
        r.object_type(0)


# ---------------------------------------------------------------- month ends and year change
def test_task_across_a_month_end_lists_both_months():
    assert r.months_touched(ist(2026, 12, 30, 22), ist(2026, 12, 31, 23)) == ["2026-12"]
    assert r.months_touched(ist(2026, 11, 30, 22), ist(2026, 12, 1, 2)) == ["2026-11", "2026-12"]


def test_dec_to_jan_changes_the_year():
    start, end = ist(2026, 12, 31, 20), ist(2027, 1, 1, 2)
    assert r.months_touched(start, end) == ["2026-12", "2027-01"]
    assert days(start, end) == ["2026-12-31", "2027-01-01"]


def test_ending_at_midnight_on_the_first_does_not_add_the_new_month():
    # Ends exactly at 00:00 on 1 Jan: it never touches January.
    assert r.months_touched(ist(2026, 12, 31, 20), ist(2027, 1, 1, 0)) == ["2026-12"]


def test_long_task_lists_every_month_in_between():
    assert r.months_touched(ist(2026, 11, 20), ist(2027, 2, 5)) == ["2026-11", "2026-12", "2027-01", "2027-02"]


def test_leap_day():
    assert days(ist(2028, 2, 28, 12), ist(2028, 3, 1, 12)) == ["2028-02-28", "2028-02-29", "2028-03-01"]
    assert days(ist(2027, 2, 28, 12), ist(2027, 3, 1, 12)) == ["2027-02-28", "2027-03-01"]
    assert r.months_touched(ist(2028, 2, 28, 12), ist(2028, 3, 1, 12)) == ["2028-02", "2028-03"]


def test_month_that_comes_from_ist_not_utc():
    # 20:00 UTC on 31 Dec is 01:30 IST on 1 Jan: January, not December.
    start = datetime(2026, 12, 31, 20, 0, tzinfo=UTC)
    assert r.months_touched(start, start + timedelta(hours=1)) == ["2027-01"]


# ---------------------------------------------------------------- overlap
def test_overlap_rules():
    a = (ist(2026, 12, 8, 9), ist(2026, 12, 8, 11))
    assert r.overlaps(*a, ist(2026, 12, 8, 10), ist(2026, 12, 8, 12))  # partial
    assert r.overlaps(*a, ist(2026, 12, 8, 9, 30), ist(2026, 12, 8, 10))  # inside
    assert r.overlaps(*a, ist(2026, 12, 8, 8), ist(2026, 12, 8, 12))  # contains
    assert r.overlaps(*a, *a)  # identical
    assert not r.overlaps(*a, ist(2026, 12, 8, 11), ist(2026, 12, 8, 12))  # back to back
    assert not r.overlaps(*a, ist(2026, 12, 8, 7), ist(2026, 12, 8, 9))  # back to back, other side
    assert not r.overlaps(*a, ist(2026, 12, 9, 9), ist(2026, 12, 9, 11))  # next day


def test_overlap_compares_instants_not_clock_readings():
    a = (ist(2026, 12, 8, 9), ist(2026, 12, 8, 11))
    same_time_in_utc = (datetime(2026, 12, 8, 4, 0, tzinfo=UTC), datetime(2026, 12, 8, 5, 30, tzinfo=UTC))
    assert r.overlaps(*a, *same_time_in_utc)


# ---------------------------------------------------------------- validation
def test_valid_task_is_cleaned():
    name, s, e = r.validate_task("  Write   report ", ist(2026, 12, 8, 9, 0), ist(2026, 12, 8, 10, 0))
    assert name == "Write report"
    assert s == datetime(2026, 12, 8, 3, 30, tzinfo=UTC) and e == datetime(2026, 12, 8, 4, 30, tzinfo=UTC)
    assert s.tzinfo is UTC or s.utcoffset() == timedelta(0)


def test_seconds_are_dropped():
    _, s, e = r.validate_task("x", datetime(2026, 12, 8, 3, 30, 45, 999, tzinfo=UTC), datetime(2026, 12, 8, 4, 30, 59, tzinfo=UTC))
    assert (s.second, s.microsecond, e.second) == (0, 0, 0)


@pytest.mark.parametrize("name", ["", "   ", "\n\t "])
def test_empty_name_is_rejected(name):
    with pytest.raises(r.TaskRuleError) as e:
        r.validate_task(name, ist(2026, 12, 8, 9), ist(2026, 12, 8, 10))
    assert e.value.code == "name_required"


def test_name_length_limit():
    r.validate_task("a" * 100, ist(2026, 12, 8, 9), ist(2026, 12, 8, 10))
    with pytest.raises(r.TaskRuleError) as e:
        r.validate_task("a" * 101, ist(2026, 12, 8, 9), ist(2026, 12, 8, 10))
    assert e.value.code == "name_too_long"


def test_end_must_be_after_start():
    t = ist(2026, 12, 8, 9)
    for end in (t, t - timedelta(minutes=1)):  # equal, earlier
        with pytest.raises(r.TaskRuleError) as e:
            r.validate_task("x", t, end)
        assert e.value.code == "end_before_start"
    with pytest.raises(r.TaskRuleError) as e:  # later, but in the same minute
        r.validate_task("x", t, t + timedelta(seconds=30))
    assert e.value.code == "too_short"


def test_naive_times_are_rejected():
    with pytest.raises(r.TaskRuleError) as e:
        r.validate_task("x", datetime(2026, 12, 8, 9), datetime(2026, 12, 8, 10))
    assert e.value.code == "timezone_required"


def test_duration_limit():
    start = ist(2026, 1, 1)
    r.validate_task("x", start, start + timedelta(days=366))
    with pytest.raises(r.TaskRuleError) as e:
        r.validate_task("x", start, start + timedelta(days=366, minutes=1))
    assert e.value.code == "too_long"


@pytest.mark.parametrize("value", ["2026-12", "1999-01"])
def test_month_parsing_ok(value):
    assert r.parse_month(value) == value


@pytest.mark.parametrize("value", ["2026-13", "2026-1", "2026-00", "abc", "", "2026-12-01", "26-12"])
def test_month_parsing_rejects(value):
    with pytest.raises(r.TaskRuleError):
        r.parse_month(value)


@pytest.mark.parametrize("value", ["2026-02-30", "2026-12-8", "2026-12", "x", "", "2026-13-01"])
def test_day_parsing_rejects(value):
    with pytest.raises(r.TaskRuleError):
        r.parse_day(value)


def test_day_parsing_ok():
    assert r.parse_day("2028-02-29").isoformat() == "2028-02-29"
