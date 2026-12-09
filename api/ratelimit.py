"""Tiny in-memory rate limiter for the email routes.

Vercel may run several copies of the API, each with its own memory, so this is a best-effort brake against
accidental spamming, not a hard guarantee. A shared limiter is planned for the hardening phase.
"""

import time
from collections import defaultdict, deque

_hits: dict[str, deque[float]] = defaultdict(deque)


def allow(key: str, limit: int, window_seconds: int, now: float | None = None) -> bool:
    """Record one hit for `key`; return False when it has already had `limit` hits inside the window."""
    t = time.monotonic() if now is None else now
    q = _hits[key]
    while q and q[0] <= t - window_seconds:
        q.popleft()
    if len(q) >= limit:
        return False
    q.append(t)
    return True


def reset() -> None:
    _hits.clear()
