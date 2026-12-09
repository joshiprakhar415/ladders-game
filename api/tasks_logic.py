"""Task rules. Pure functions: no database, no web framework.

Times are stored in UTC and shown in IST (UTC+5:30, no daylight saving, so a fixed offset is exact).
Every "which day is this on?" question is answered in IST, never UTC: a task at 00:30 IST on the 9th is
19:00 UTC on the 8th, and it belongs to the 9th.

A task occupies the half-open time range [start, end). A task that ends exactly at midnight does not
touch the next day.
"""

import unicodedata
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), "IST")

MAX_NAME_LENGTH = 100
MAX_DURATION = timedelta(days=366)
# Years the calendar accepts. Outside this the IST conversion can overflow and nobody plans that far.
MIN_START = datetime(2000, 1, 1, tzinfo=timezone.utc)
MAX_END = datetime(2101, 1, 1, tzinfo=timezone.utc)


class TaskRuleError(ValueError):
    """A task breaks a rule. `code` is stable for the frontend; the message is for people."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class ObjectType:
    type: str
    label: str
    priority: int  # 1 is checked first
    rule: str  # plain-language rule, shown in the app


# The one place that decides what a task looks like on the board. The frontend reads this through the API.
# "Days" = calendar days the task touches in IST. Rules are checked in priority order.
OBJECT_TYPES: tuple[ObjectType, ...] = (
    ObjectType("log", "Log", 1, "Touches 4 or more days"),
    ObjectType("ladder", "Ladder", 2, "2–3 days and crosses into the next month"),
    ObjectType("snake", "Snake", 3, "2–3 days, within one month"),
    ObjectType("tree", "Tree", 4, "Starts and ends on the same day"),
)


def object_type(day_count: int, month_count: int = 1) -> str:
    """Object type for a task that touches `day_count` calendar days (IST) across `month_count` months."""
    if day_count < 1 or month_count < 1:
        raise ValueError("a task touches at least one day")
    if day_count >= 4:
        return "log"
    if day_count == 1:
        return "tree"
    return "ladder" if month_count > 1 else "snake"


def to_utc_minute(value: datetime) -> datetime:
    """UTC, with seconds and microseconds dropped: tasks are exact to the minute."""
    if value.tzinfo is None or value.utcoffset() is None:
        raise TaskRuleError("timezone_required", "Times must include a timezone.")
    try:
        return value.astimezone(timezone.utc).replace(second=0, microsecond=0)
    except OverflowError:  # year 1 or 9999 with an offset
        raise TaskRuleError("date_out_of_range", "Pick a date between 2000 and 2100.") from None


def validate_task(name: str, start: datetime, end: datetime) -> tuple[str, datetime, datetime]:
    """Check the rules and return the cleaned (name, start, end) with times in UTC."""
    # Drop invisible characters (zero-width spaces and other "format" characters) so a name can't look empty.
    clean = " ".join("".join(ch for ch in name if unicodedata.category(ch) != "Cf").split())
    if not clean:
        raise TaskRuleError("name_required", "Give the task a name.")
    if len(clean) > MAX_NAME_LENGTH:
        raise TaskRuleError("name_too_long", f"Keep the name under {MAX_NAME_LENGTH} characters.")
    s, e = to_utc_minute(start), to_utc_minute(end)
    if s < MIN_START or e > MAX_END:
        raise TaskRuleError("date_out_of_range", "Pick a date between 2000 and 2100.")
    if e <= s:
        if end > start:  # only the seconds were dropped
            raise TaskRuleError("too_short", "A task must last at least one minute.")
        raise TaskRuleError("end_before_start", "The end must be after the start.")
    if e - s > MAX_DURATION:
        raise TaskRuleError("too_long", "A task can last at most 366 days.")
    return clean, s, e


def days_touched(start: datetime, end: datetime) -> list[date]:
    """Calendar days (IST) a task touches, in order. The end instant itself is not included."""
    first = start.astimezone(IST).date()
    last = (end.astimezone(IST) - timedelta(microseconds=1)).date()
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def months_touched(start: datetime, end: datetime) -> list[str]:
    """Months (IST) a task touches as "YYYY-MM", in order. This is what lets one query fetch a month."""
    seen: list[str] = []
    for d in days_touched(start, end):
        key = d.strftime("%Y-%m")
        if key not in seen:
            seen.append(key)
    return seen


def classify(start: datetime, end: datetime) -> dict[str, object]:
    days = days_touched(start, end)
    months = months_touched(start, end)
    return {
        "type": object_type(len(days), len(months)),
        "dayCount": len(days),
        "days": [d.isoformat() for d in days],
        "months": months,
    }


def overlaps(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    """True if two tasks share any time. Back-to-back tasks (one ends when the other starts) do not overlap."""
    return a_start < b_end and b_start < a_end


def parse_month(value: str) -> str:
    """Validate "YYYY-MM" and return it unchanged."""
    try:
        parsed = datetime.strptime(value, "%Y-%m")
    except ValueError:
        raise TaskRuleError("invalid_month", "Use a month like 2026-12.") from None
    if len(value) != 7:
        raise TaskRuleError("invalid_month", "Use a month like 2026-12.")
    return parsed.strftime("%Y-%m")


def parse_day(value: str) -> date:
    """Validate "YYYY-MM-DD"."""
    try:
        if len(value) != 10:
            raise ValueError
        return date.fromisoformat(value)
    except ValueError:
        raise TaskRuleError("invalid_day", "Use a day like 2026-12-08.") from None
