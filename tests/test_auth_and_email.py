import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from firebase_admin import auth

from api import index, mailer, ratelimit
from api import auth as api_auth

client = TestClient(index.app)

VERIFIED = {"uid": "u1", "email": "a@example.com", "email_verified": True}
UNVERIFIED = {"uid": "u2", "email": "b@example.com", "email_verified": False}
HEADERS = {"Authorization": "Bearer fake-token"}


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    ratelimit.reset()
    for name in ("MAIL_PROVIDER", "MAIL_API_KEY", "MAIL_FROM", "MAIL_FROM_NAME", "SMTP_PASSWORD", "SMTP_HOST", "SMTP_PORT", "SMTP_USER"):
        monkeypatch.delenv(name, raising=False)
    yield
    ratelimit.reset()


def login_as(monkeypatch, claims_or_error):
    def fake(_token):
        if isinstance(claims_or_error, Exception):
            raise claims_or_error
        return claims_or_error

    monkeypatch.setattr(api_auth, "verify_token", fake)


def configure_mail(monkeypatch):
    monkeypatch.setenv("MAIL_PROVIDER", "resend")
    monkeypatch.setenv("MAIL_API_KEY", "key")
    monkeypatch.setenv("MAIL_FROM", "noreply@example.com")


def spy_mail(monkeypatch):
    sent = []
    monkeypatch.setattr(mailer, "_post", lambda url, headers, body: sent.append((url, headers, body)))
    monkeypatch.setattr(index, "make_link", lambda kind, email, return_to: f"https://link.test/{kind}")
    return sent


# ---------------------------------------------------------------- health
def test_health_is_public():
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


# ---------------------------------------------------------------- token checking
def test_me_without_token_is_401():
    r = client.get("/api/me")
    assert r.status_code == 401
    assert r.json()["detail"]["code"] == "missing_token"
    assert r.headers["www-authenticate"] == "Bearer"


def test_me_with_wrong_scheme_is_401():
    assert client.get("/api/me", headers={"Authorization": "Basic abc"}).status_code == 401


@pytest.mark.parametrize(
    "error, status, code",
    [
        (auth.ExpiredIdTokenError("expired", None), 401, "token_expired"),
        (auth.RevokedIdTokenError("revoked"), 401, "token_revoked"),
        (auth.InvalidIdTokenError("bad"), 401, "invalid_token"),
        (ValueError("garbage"), 401, "invalid_token"),
        (auth.UserDisabledError("disabled"), 403, "user_disabled"),
        (RuntimeError("not configured"), 503, "auth_unavailable"),
    ],
)
def test_bad_tokens_are_rejected(monkeypatch, error, status, code):
    login_as(monkeypatch, error)
    r = client.get("/api/me", headers=HEADERS)
    assert r.status_code == status
    assert r.json()["detail"]["code"] == code


def test_unverified_user_is_rejected(monkeypatch):
    login_as(monkeypatch, UNVERIFIED)
    r = client.get("/api/me", headers=HEADERS)
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "email_not_verified"


def test_verified_user_gets_in(monkeypatch):
    login_as(monkeypatch, VERIFIED)
    r = client.get("/api/me", headers=HEADERS)
    assert r.status_code == 200
    assert r.json() == {"uid": "u1", "email": "a@example.com", "email_verified": True}


def test_every_route_except_the_public_ones_requires_login():
    public = {"/api/health", "/api/auth/password-reset", "/api/docs", "/api/openapi.json", "/api/docs/oauth2-redirect"}
    for route in index.app.routes:
        if not isinstance(route, APIRoute) or route.path in public:
            continue
        for method in route.methods:
            r = client.request(method, route.path)
            assert r.status_code == 401, f"{method} {route.path} is not protected"


# ---------------------------------------------------------------- verification email
def test_unverified_user_can_request_verification_email(monkeypatch):
    login_as(monkeypatch, UNVERIFIED)
    configure_mail(monkeypatch)
    sent = spy_mail(monkeypatch)
    r = client.post("/api/auth/send-verification", headers=HEADERS)
    assert r.status_code == 200 and r.json() == {"status": "sent"}
    url, headers, body = sent[0]
    assert url == "https://api.resend.com/emails"
    assert body["to"] == ["b@example.com"] and "https://link.test/verify" in body["html"]


def test_verification_needs_login(monkeypatch):
    assert client.post("/api/auth/send-verification").status_code == 401


def test_already_verified_sends_nothing(monkeypatch):
    login_as(monkeypatch, VERIFIED)
    configure_mail(monkeypatch)
    sent = spy_mail(monkeypatch)
    r = client.post("/api/auth/send-verification", headers=HEADERS)
    assert r.json() == {"status": "already_verified"} and sent == []


def test_verification_without_mail_setup_is_503(monkeypatch):
    login_as(monkeypatch, UNVERIFIED)
    r = client.post("/api/auth/send-verification", headers=HEADERS)
    assert r.status_code == 503 and r.json()["detail"]["code"] == "email_not_configured"


def test_verification_provider_failure_is_502(monkeypatch):
    login_as(monkeypatch, UNVERIFIED)
    configure_mail(monkeypatch)
    monkeypatch.setattr(index, "make_link", lambda *a: "https://link.test/verify")

    def boom(*a):
        raise mailer.MailError("down")

    monkeypatch.setattr(mailer, "_post", boom)
    r = client.post("/api/auth/send-verification", headers=HEADERS)
    assert r.status_code == 502 and r.json()["detail"]["code"] == "email_failed"


def test_verification_is_rate_limited(monkeypatch):
    login_as(monkeypatch, UNVERIFIED)
    configure_mail(monkeypatch)
    spy_mail(monkeypatch)
    codes = [client.post("/api/auth/send-verification", headers=HEADERS).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


# ---------------------------------------------------------------- password reset
def test_reset_rejects_invalid_email():
    assert client.post("/api/auth/password-reset", json={"email": "not-an-email"}).status_code == 422


def test_reset_sends_for_known_email(monkeypatch):
    configure_mail(monkeypatch)
    sent = spy_mail(monkeypatch)
    r = client.post("/api/auth/password-reset", json={"email": "  A@Example.com "})
    assert r.status_code == 200 and r.json() == {"status": "ok"}
    assert sent[0][2]["to"] == ["a@example.com"] and "https://link.test/reset" in sent[0][2]["html"]


def test_reset_answers_the_same_for_unknown_email(monkeypatch):
    configure_mail(monkeypatch)
    sent = spy_mail(monkeypatch)

    def unknown(kind, email, return_to):
        raise auth.UserNotFoundError("no user")

    monkeypatch.setattr(index, "make_link", unknown)
    known = client.post("/api/auth/password-reset", json={"email": "a@example.com"})
    unknown_r = client.post("/api/auth/password-reset", json={"email": "ghost@example.com"})
    assert known.status_code == unknown_r.status_code == 200
    assert known.json() == unknown_r.json() and sent == []


def test_reset_without_mail_setup_still_answers_ok():
    r = client.post("/api/auth/password-reset", json={"email": "a@example.com"})
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_reset_is_rate_limited_per_email(monkeypatch):
    configure_mail(monkeypatch)
    spy_mail(monkeypatch)
    codes = [client.post("/api/auth/password-reset", json={"email": "a@example.com"}).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


# ---------------------------------------------------------------- mailer
def test_brevo_payload(monkeypatch):
    monkeypatch.setenv("MAIL_PROVIDER", "brevo")
    monkeypatch.setenv("MAIL_API_KEY", "k")
    monkeypatch.setenv("MAIL_FROM", "me@example.com")
    sent = []
    monkeypatch.setattr(mailer, "_post", lambda url, headers, body: sent.append((url, headers, body)))
    mailer.send_verification_email("x@example.com", "https://l.test/?a=1&b=2")
    url, headers, body = sent[0]
    assert url == "https://api.brevo.com/v3/smtp/email" and headers == {"api-key": "k"}
    assert body["to"] == [{"email": "x@example.com"}] and body["sender"]["email"] == "me@example.com"
    assert "a=1&amp;b=2" in body["htmlContent"] and "https://l.test/?a=1&b=2" in body["textContent"]


def test_mailer_unconfigured_raises():
    assert not mailer.is_configured()
    with pytest.raises(mailer.MailNotConfigured):
        mailer.send_email("x@example.com", "s", "<p>h</p>", "t")


def test_unknown_provider_raises(monkeypatch):
    monkeypatch.setenv("MAIL_PROVIDER", "carrier-pigeon")
    monkeypatch.setenv("MAIL_API_KEY", "k")
    monkeypatch.setenv("MAIL_FROM", "me@example.com")
    with pytest.raises(mailer.MailNotConfigured):
        mailer.send_email("x@example.com", "s", "<p>h</p>", "t")


# ---------------------------------------------------------------- rate limiter
def test_rate_limiter_window():
    assert ratelimit.allow("k", 2, 60, now=0)
    assert ratelimit.allow("k", 2, 60, now=1)
    assert not ratelimit.allow("k", 2, 60, now=2)
    assert ratelimit.allow("k", 2, 60, now=61)  # first hit has aged out
    assert ratelimit.allow("other", 2, 60, now=2)


# ---------------------------------------------------------------- smtp
class FakeSMTP:
    instances: list = []

    def __init__(self, host, port, timeout=None, context=None):
        self.host, self.port, self.started_tls, self.login_args, self.sent = host, port, False, None, []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def starttls(self, context=None):
        self.started_tls = True

    def login(self, user, password):
        self.login_args = (user, password)

    def send_message(self, msg):
        self.sent.append(msg)


def smtp_env(monkeypatch):
    FakeSMTP.instances = []
    monkeypatch.setenv("MAIL_PROVIDER", "smtp")
    monkeypatch.setenv("SMTP_PASSWORD", "app-pass")
    monkeypatch.setenv("MAIL_FROM", "me@gmail.com")
    monkeypatch.setattr(mailer.smtplib, "SMTP_SSL", FakeSMTP)
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)


def test_smtp_needs_a_password_to_count_as_configured(monkeypatch):
    monkeypatch.setenv("MAIL_PROVIDER", "smtp")
    monkeypatch.setenv("MAIL_FROM", "me@gmail.com")
    assert not mailer.is_configured()
    monkeypatch.setenv("SMTP_PASSWORD", "x")
    assert mailer.is_configured()


def test_smtp_uses_gmail_defaults(monkeypatch):
    smtp_env(monkeypatch)
    mailer.send_verification_email("x@example.com", "https://l.test/?a=1&b=2")
    s = FakeSMTP.instances[0]
    assert (s.host, s.port, s.started_tls) == ("smtp.gmail.com", 465, False)
    assert s.login_args == ("me@gmail.com", "app-pass")
    msg = s.sent[0]
    assert msg["To"] == "x@example.com" and "me@gmail.com" in msg["From"]
    assert "https://l.test/?a=1&b=2" in msg.get_body(("plain",)).get_content()
    assert "<a href=" in msg.get_body(("html",)).get_content()


def test_smtp_other_port_uses_starttls(monkeypatch):
    smtp_env(monkeypatch)
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_USER", "login-name")
    mailer.send_email("x@example.com", "s", "<p>h</p>", "t")
    s = FakeSMTP.instances[0]
    assert (s.host, s.port, s.started_tls, s.login_args[0]) == ("smtp.example.com", 587, True, "login-name")


def test_smtp_failure_becomes_mail_error(monkeypatch):
    smtp_env(monkeypatch)

    def refuse(self, user, password):
        raise mailer.smtplib.SMTPAuthenticationError(535, b"bad")

    monkeypatch.setattr(FakeSMTP, "login", refuse)
    with pytest.raises(mailer.MailError):
        mailer.send_email("x@example.com", "s", "<p>h</p>", "t")


def test_smtp_bad_port_is_a_mail_error(monkeypatch):
    smtp_env(monkeypatch)
    monkeypatch.setenv("SMTP_PORT", "abc")
    with pytest.raises(mailer.MailError):
        mailer.send_email("x@example.com", "s", "<p>h</p>", "t")
