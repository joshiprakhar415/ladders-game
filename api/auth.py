"""Login-token checking for the API.

Every protected route depends on `current_user`: it reads the `Authorization: Bearer <Firebase ID token>`
header, verifies it with Firebase (signature, expiry, revoked or disabled account) and rejects users whose
email is not verified. `signed_in_user` is the same check without the verified-email rule; it is only for the
"send me the verification email" route, which unverified users must be able to call.
"""

from dataclasses import dataclass
from typing import Any

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth

from api.firebase_admin_client import get_app

bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthUser:
    uid: str
    email: str | None
    email_verified: bool


def fail(status: int, code: str, message: str) -> HTTPException:
    headers = {"WWW-Authenticate": "Bearer"} if status == 401 else None
    return HTTPException(status_code=status, detail={"code": code, "message": message}, headers=headers)


def verify_token(token: str) -> dict[str, Any]:
    """Verify a Firebase ID token. Separate function so tests can replace it."""
    app = get_app()
    if app is None:
        raise RuntimeError("firebase not configured")
    return auth.verify_id_token(token, app=app, check_revoked=True)


def _authenticate(creds: HTTPAuthorizationCredentials | None) -> AuthUser:
    if creds is None or not creds.credentials:
        raise fail(401, "missing_token", "Please log in.")
    try:
        decoded = verify_token(creds.credentials)
    except auth.ExpiredIdTokenError:
        raise fail(401, "token_expired", "Your session expired. Please log in again.") from None
    except auth.RevokedIdTokenError:
        raise fail(401, "token_revoked", "Your session was ended. Please log in again.") from None
    except auth.UserDisabledError:
        raise fail(403, "user_disabled", "This account has been disabled.") from None
    except (auth.InvalidIdTokenError, auth.CertificateFetchError, ValueError):
        raise fail(401, "invalid_token", "Invalid login. Please log in again.") from None
    except RuntimeError:
        raise fail(503, "auth_unavailable", "Login service is not configured.") from None
    return AuthUser(uid=decoded["uid"], email=decoded.get("email"), email_verified=bool(decoded.get("email_verified")))


def signed_in_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> AuthUser:
    """Valid login, verified or not."""
    return _authenticate(creds)


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> AuthUser:
    """Valid login with a verified email. Use this on every data route."""
    user = _authenticate(creds)
    if not user.email_verified:
        raise fail(403, "email_not_verified", "Please verify your email address first.")
    return user
