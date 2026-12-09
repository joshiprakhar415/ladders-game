"""Lets the web app report its own crashes, so problems show up in the Vercel logs."""

import logging

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from api import ratelimit
from api.auth import AuthUser, current_user, fail

log = logging.getLogger("client")
router = APIRouter(prefix="/api", tags=["diagnostics"])


class ClientError(BaseModel):
    message: str = Field(max_length=300)
    where: str = Field(default="", max_length=200)
    stack: str = Field(default="", max_length=1500)


@router.post("/client-errors", status_code=202)
def client_error(body: ClientError, user: AuthUser = Depends(current_user)) -> dict[str, str]:
    """Record a browser-side error. Logged with a short user tag, never the email."""
    if not ratelimit.allow(f"client-error:{user.uid}", 10, 600):
        raise fail(429, "too_many_requests", "Too many error reports.")
    log.error("browser error user=%s where=%s message=%s stack=%s", user.uid[:6], body.where, body.message, body.stack.replace("\n", " | "))
    return {"status": "logged"}
