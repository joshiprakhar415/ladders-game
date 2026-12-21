"""Task rules. Pure functions: no database, no web framework.

Times are stored in UTC and shown in IST (UTC+5:30, no daylight saving, so a fixed offset is exact).
Every "which day is this on?" question is answered in IST, never UTC: a task at 00:30 IST on the 9th is
19:00 UTC on the 8th, and it belongs to the 9th.

A task occupies the half-open time range [start, end). A task that ends exactly at midnight does not
touch the next day.
"""

import unicodedata
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), "IST")

MAX_NAME_LENGTH = 100
MAX_DESCRIPTION_LENGTH = 1000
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


# What a person can set. "Overdue" is never stored: a task is overdue when its end has passed and it is not
# completed, so it depends on the clock and the app works it out as time moves (src/lib/status.ts).
STATUSES = ("pending", "in_progress", "completed")
DEFAULT_STATUS = "pending"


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


def clean_description(text: str | None) -> str:
    """The optional description, trimmed. Line breaks are kept."""
    clean = (text or "").replace("\r\n", "\n").strip()
    if len(clean) > MAX_DESCRIPTION_LENGTH:
        raise TaskRuleError("description_too_long", f"Keep the description under {MAX_DESCRIPTION_LENGTH} characters.")
    return clean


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


def is_finished(status: str | None) -> bool:
    return status == "completed"


def is_long(start: datetime, end: datetime) -> bool:
    """A day or more: a project or a trip that runs in the background, not an appointment that blocks the time."""
    return end - start >= timedelta(days=1)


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
