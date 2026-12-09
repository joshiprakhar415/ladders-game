"""Tests your Gmail SMTP settings from your own computer. Run:  .venv\Scripts\python scripts\smtp_check.py
It asks for the address and App Password (typed hidden, never saved) and sends one test email to yourself."""

import getpass
import smtplib
import ssl
from email.message import EmailMessage

sender = input("Gmail address (the MAIL_FROM value): ").strip()
password = getpass.getpass("App Password (hidden, spaces are fine): ").replace(" ", "")
print(f"Password length: {len(password)} (a Gmail App Password has 16 characters)")

for port in (465, 587):
    print(f"\n--- smtp.gmail.com port {port} ---")
    try:
        ctx = ssl.create_default_context()
        if port == 465:
            server = smtplib.SMTP_SSL("smtp.gmail.com", port, timeout=20, context=ctx)
        else:
            server = smtplib.SMTP("smtp.gmail.com", port, timeout=20)
        with server:
            if port == 587:
                server.starttls(context=ctx)
            server.login(sender, password)
            msg = EmailMessage()
            msg["From"], msg["To"], msg["Subject"] = sender, sender, "SMTP test from Snakes, Ladders & Logs"
            msg.set_content("If you can read this, Gmail SMTP works with these settings.")
            server.send_message(msg)
        print("OK: login worked and the test email was sent. Check your inbox.")
    except Exception as e:  # noqa: BLE001 - this is a diagnostic tool
        print(f"FAILED: {type(e).__name__}: {e}")
