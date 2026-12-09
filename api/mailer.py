"""Sends the verification and password-reset emails through Brevo or Resend.

Firebase Auth can create the secure links but has no SMTP setting of its own, so the API asks Firebase for the
link and sends the email itself. Configure with environment variables:

  MAIL_PROVIDER   "brevo" or "resend"
  MAIL_API_KEY    the provider's API key (secret)
  MAIL_FROM       sender address, must be verified at the provider
  MAIL_FROM_NAME  optional display name
"""

import html
import json
import logging
import os
import urllib.error
import urllib.request

log = logging.getLogger("api.mailer")

APP_NAME = "Snakes, Ladders & Logs"
TIMEOUT_SECONDS = 10


class MailNotConfigured(Exception):
    pass


class MailError(Exception):
    pass


def is_configured() -> bool:
    return bool(os.environ.get("MAIL_PROVIDER") and os.environ.get("MAIL_API_KEY") and os.environ.get("MAIL_FROM"))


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
        raise MailError(f"provider returned {e.code}") from None
    except (urllib.error.URLError, TimeoutError) as e:
        log.error("could not reach mail provider: %s", e)
        raise MailError("could not reach the mail provider") from None


def send_email(to: str, subject: str, html_body: str, text_body: str) -> None:
    provider = os.environ.get("MAIL_PROVIDER", "").lower()
    key = os.environ.get("MAIL_API_KEY", "")
    sender = os.environ.get("MAIL_FROM", "")
    name = os.environ.get("MAIL_FROM_NAME", APP_NAME)
    if not (provider and key and sender):
        raise MailNotConfigured()

    if provider == "brevo":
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
