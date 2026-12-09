"""FastAPI entry point. On Vercel every /api/* request is routed here (see vercel.json)."""

import logging
import os
import re

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from firebase_admin import auth
from firebase_admin.exceptions import FirebaseError
from pydantic import BaseModel, Field

from api import diagnostics, mailer, ratelimit, tasks
from api.auth import AuthUser, current_user, fail, signed_in_user
from api.firebase_admin_client import firebase_status, get_app

log = logging.getLogger("api")

app = FastAPI(title="Ladders Game API", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.include_router(tasks.router)
app.include_router(diagnostics.router)



@app.exception_handler(RequestValidationError)
async def bad_input(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """One error shape for every 422: {detail: {code, message}}, which is what the web app reads."""
    fields = {str(part) for err in exc.errors() for part in err.get("loc", ())[1:2]}
    what = f" ({', '.join(sorted(fields))})" if fields else ""
    return JSONResponse(
        status_code=422,
        content={"detail": {"code": "invalid_input", "message": f"Some of the details aren't valid{what}. Check them and try again."}},
    )


VERSION = "0.5.0"
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$")


def app_url() -> str:
    """Where the web app lives; email links send people back here."""
    explicit = os.environ.get("APP_URL")
    if explicit:
        return explicit.rstrip("/")
    vercel = os.environ.get("VERCEL_PROJECT_PRODUCTION_URL")
    return f"https://{vercel}" if vercel else "http://localhost:5173"


def make_link(kind: str, email: str, return_to: str) -> str:
    """Ask Firebase for a one-time email link. Falls back to Firebase's default landing page if the app's
    domain is not yet in the Firebase 'authorized domains' list."""
    generate = auth.generate_email_verification_link if kind == "verify" else auth.generate_password_reset_link
    settings = auth.ActionCodeSettings(url=f"{app_url()}{return_to}")
    try:
        return generate(email, action_code_settings=settings, app=get_app())
    except (FirebaseError, ValueError) as e:
        log.warning("link with return URL failed (%s); retrying without it", type(e).__name__)
        return generate(email, app=get_app())


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


@app.get("/api/health")
def health() -> dict[str, str]:
    """Liveness check; also reports whether the Firebase service account loaded."""
    return {"status": "ok", "firebase": firebase_status(), "version": VERSION}


@app.get("/api/me")
def me(user: AuthUser = Depends(current_user)) -> dict[str, object]:
    """Who am I? Needs a valid login with a verified email."""
    return {"uid": user.uid, "email": user.email, "email_verified": user.email_verified}


@app.post("/api/auth/send-verification")
def send_verification(user: AuthUser = Depends(signed_in_user)) -> dict[str, str]:
    """Email the signed-in user a verification link."""
    if user.email_verified:
        return {"status": "already_verified"}
    if not user.email:
        raise fail(400, "no_email", "This account has no email address.")
    if not ratelimit.allow(f"verify:{user.uid}", limit=3, window_seconds=600):
        raise fail(429, "too_many_requests", "Please wait a few minutes before asking for another email.")
    if not mailer.is_configured():
        raise fail(503, "email_not_configured", "Email sending is not set up yet.")
    try:
        link = make_link("verify", user.email, "/login?verified=1")
        mailer.send_verification_email(user.email, link)
    except mailer.MailError as e:
        why = f" ({e.hint})" if e.hint else ""
        raise fail(502, "email_failed", f"We couldn't send the email{why}. Please try again in a moment.") from None
    except (FirebaseError, ValueError) as e:
        log.error("could not create the verification link: %s %s", type(e).__name__, e)
        raise fail(502, "email_failed", f"We couldn't send the email (could not create the link: {type(e).__name__}).") from None
    return {"status": "sent"}


class ResetRequest(BaseModel):
    email: str = Field(max_length=320)


@app.post("/api/auth/password-reset")
def password_reset(body: ResetRequest, request: Request) -> dict[str, str]:
    """Email a password-reset link. Always answers the same way, so nobody can use it to find out
    which emails have accounts."""
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail={"code": "invalid_email", "message": "Enter a valid email address."})
    ok = {"status": "ok"}
    if not (ratelimit.allow(f"reset-ip:{client_ip(request)}", 10, 600) and ratelimit.allow(f"reset-email:{email}", 3, 600)):
        raise fail(429, "too_many_requests", "Please wait a few minutes before trying again.")
    if not mailer.is_configured():
        log.error("password reset requested but email sending is not configured")
        return ok
    try:
        link = make_link("reset", email, "/login?reset=1")
        mailer.send_password_reset_email(email, link)
    except auth.UserNotFoundError:
        pass  # no such account: say nothing
    except (mailer.MailError, FirebaseError) as e:
        log.error("password reset email failed: %s", type(e).__name__)
    return ok
