"""Sends the verification and password-reset emails through SMTP (Gmail by default), Brevo or Resend.

Firebase Auth can create the secure links but has no SMTP setting of its own, so the API asks Firebase for the
link and sends the email itself. Configure with environment variables:

  MAIL_PROVIDER   "smtp", "brevo" or "resend"
  MAIL_FROM       sender address (for Gmail SMTP: the same Gmail address you log in with)
  MAIL_FROM_NAME  optional display name

For "brevo" / "resend":
  MAIL_API_KEY    the provider's API key (secret)

For "smtp":
  SMTP_PASSWORD   the password (for Gmail: an App Password, secret)
  SMTP_HOST       default smtp.gmail.com
  SMTP_PORT       default 465 (SSL); any other port uses STARTTLS
  SMTP_USER       default MAIL_FROM
"""

import html
import json
import logging
import os
import smtplib
import ssl
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import formataddr

log = logging.getLogger("api.mailer")

APP_NAME = "Snakes, Ladders & Logs"
TIMEOUT_SECONDS = 10


class MailNotConfigured(Exception):
    pass


class MailError(Exception):
    """Sending failed. `hint` is a safe, human-readable reason (never holds secrets or links)."""

    def __init__(self, message: str, hint: str = ""):
        super().__init__(message)
        self.hint = hint


def _secret() -> str:
    """The credential for the chosen provider: the SMTP password, or the API key."""
    if os.environ.get("MAIL_PROVIDER", "").lower() == "smtp":
        return os.environ.get("SMTP_PASSWORD", "")
    return os.environ.get("MAIL_API_KEY", "")


def is_configured() -> bool:
    return bool(os.environ.get("MAIL_PROVIDER") and _secret() and os.environ.get("MAIL_FROM"))


def _smtp_send(password: str, sender: str, name: str, to: str, subject: str, html_body: str, text_body: str) -> None:
    host = os.environ.get("SMTP_HOST") or "smtp.gmail.com"
    explicit = os.environ.get("SMTP_PORT")
    try:
        ports = [int(explicit)] if explicit else [465, 587]  # unset: try SSL first, then STARTTLS
    except ValueError:
        raise MailError("SMTP_PORT is not a number", "SMTP_PORT must be a number such as 465 or 587.") from None
    user = os.environ.get("SMTP_USER") or sender
    password = password.replace(" ", "")  # Google shows App Passwords in groups of four

    msg = EmailMessage()
    msg["From"] = formataddr((name, sender))
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    last: Exception | None = None
    for port in ports:
        context = ssl.create_default_context()
        try:
            if port == 465:
                server = smtplib.SMTP_SSL(host, port, timeout=TIMEOUT_SECONDS, context=context)
            else:
                server = smtplib.SMTP(host, port, timeout=TIMEOUT_SECONDS)
            with server:
                if port != 465:
                    server.starttls(context=context)
                server.login(user, password)
                server.send_message(msg)
            return
        except smtplib.SMTPAuthenticationError:
            log.error("SMTP login was refused (for Gmail use an App Password, not your normal password)")
            raise MailError(
                "smtp login refused",
                "Gmail refused the login. Check MAIL_FROM and that SMTP_PASSWORD is a Gmail App Password.",
            ) from None
        except (smtplib.SMTPException, OSError) as e:
            # Log the error type only: the message must never be dumped, it can hold the secret link.
            log.error("SMTP send failed on port %s: %s", port, type(e).__name__)
            last = e
    kind = type(last).__name__ if last else "unknown"
    raise MailError("could not send through SMTP", f"Could not send through SMTP ({kind}) on ports {', '.join(map(str, ports))}.") from None


def _post(url: str, headers: dict[str, str], body: dict) -> None:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "ladders-game/0.1", **headers},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
            resp.read()
    except urllib.error.HTTPError as e:
        # Log the provider's reason, never the request (it holds the secret link).
        log.error("mail provider rejected the email: %s %s", e.code, e.read()[:300])
        raise MailError(f"provider returned {e.code}", f"The mail provider rejected the email (HTTP {e.code}).") from None
    except (urllib.error.URLError, TimeoutError) as e:
        log.error("could not reach mail provider: %s", e)
        raise MailError("could not reach the mail provider") from None


def send_email(to: str, subject: str, html_body: str, text_body: str) -> None:
    provider = os.environ.get("MAIL_PROVIDER", "").lower()
    key = _secret()
    sender = os.environ.get("MAIL_FROM", "")
    name = os.environ.get("MAIL_FROM_NAME", APP_NAME)
    if not (provider and key and sender):
        raise MailNotConfigured()

    if provider == "smtp":
        _smtp_send(key, sender, name, to, subject, html_body, text_body)
    elif provider == "brevo":
        _post(
            "https://api.brevo.com/v3/smtp/email",
            {"api-key": key},
            {"sender": {"name": name, "email": sender}, "to": [{"email": to}], "subject": subject, "htmlContent": html_body, "textContent": text_body},
        )
    elif provider == "resend":
        _post(
            "https://api.resend.com/emails",
            {"Authorization": f"Bearer {key}"},
            {"from": f"{name} <{sender}>", "to": [to], "subject": subject, "html": html_body, "text": text_body},
        )
    else:
        raise MailNotConfigured()


def _layout(heading: str, intro: str, button: str, link: str, outro: str) -> tuple[str, str]:
    h, i, b, o = (html.escape(x) for x in (heading, intro, button, outro))
    safe_link = html.escape(link, quote=True)
    page = (
        '<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#2b2d42">'
        f'<h1 style="color:#4a7c3a;font-size:22px;margin:0 0 16px">{h}</h1><p style="line-height:1.5">{i}</p>'
        f'<p style="margin:24px 0"><a href="{safe_link}" style="background:#7fb069;color:#2b2d42;font-weight:700;text-decoration:none;'
        f'padding:12px 20px;border-radius:10px;display:inline-block;border:2px solid #2b2d42">{b}</a></p>'
        f'<p style="font-size:13px;color:#555">Button not working? Copy this link into your browser:<br>'
        f'<span style="word-break:break-all">{safe_link}</span></p><p style="font-size:13px;color:#555">{o}</p></div>'
    )
    text = f"{heading}\n\n{intro}\n\n{link}\n\n{outro}\n"
    return page, text


def send_verification_email(to: str, link: str) -> None:
    page, text = _layout(
        f"Verify your email for {APP_NAME}",
        "Thanks for signing up! Confirm this is your email address to start using your account.",
        "Verify email",
        link,
        "If you didn't create an account, you can ignore this email.",
    )
    send_email(to, f"Verify your email for {APP_NAME}", page, text)


def send_password_reset_email(to: str, link: str) -> None:
    page, text = _layout(
        f"Reset your {APP_NAME} password",
        "We got a request to reset your password. Use the button below to choose a new one.",
        "Reset password",
        link,
        "If you didn't ask for this, you can ignore this email: your password stays the same.",
    )
    send_email(to, f"Reset your {APP_NAME} password", page, text)
