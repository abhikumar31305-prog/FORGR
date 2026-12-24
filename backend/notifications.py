"""Notification boundary for account and operational email."""

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

logger = logging.getLogger("forgr.notifications")


class NotificationDeliveryError(RuntimeError):
    """Raised when an email cannot be delivered."""


def send_notification(recipient: str, subject: str, message: str) -> None:
    """Deliver email through configured SMTP or log metadata in development."""
    provider = os.getenv(
        "FORGR_NOTIFICATION_PROVIDER",
        "smtp" if os.getenv("FORGR_ENV", "development").lower() == "production" else "log",
    ).lower()
    if provider == "log":
        if os.getenv("FORGR_ENV", "development").lower() == "production":
            raise NotificationDeliveryError("Email delivery is not configured for production.")
        logger.info("notification_not_delivered", extra={"subject": subject})
        raise NotificationDeliveryError("The development log provider does not deliver email.")
    if provider != "smtp":
        raise NotificationDeliveryError(f"Unsupported notification provider: {provider}")

    host = os.getenv("FORGR_SMTP_HOST", "").strip()
    sender = os.getenv("FORGR_SMTP_FROM", "").strip()
    username = os.getenv("FORGR_SMTP_USER", "").strip()
    password = os.getenv("FORGR_SMTP_PASSWORD", "")
    if not host or not sender or bool(username) != bool(password):
        raise NotificationDeliveryError("SMTP host, sender, and a complete optional credential pair are required.")

    try:
        port = int(os.getenv("FORGR_SMTP_PORT", "587"))
        if not 1 <= port <= 65535:
            raise ValueError
    except ValueError as exc:
        raise NotificationDeliveryError("FORGR_SMTP_PORT must be a valid TCP port.") from exc

    email = EmailMessage()
    email["From"] = sender
    email["To"] = recipient
    email["Subject"] = subject
    email.set_content(message)

    try:
        with smtplib.SMTP(host, port, timeout=10) as server:
            server.ehlo()
            server.starttls(context=ssl.create_default_context())
            server.ehlo()
            if username:
                server.login(username, password)
            server.send_message(email)
    except (OSError, smtplib.SMTPException) as exc:
        logger.error(
            "notification_delivery_failed",
            extra={"subject": subject, "error_type": type(exc).__name__},
        )
        raise NotificationDeliveryError("Email delivery failed.") from exc


def account_action_url(path: str, token: str) -> str:
    """Build an account-action URL without logging or exposing the token."""
    from urllib.parse import urlencode

    base_url = os.getenv("FORGR_FRONTEND_URL", "").strip().rstrip("/")
    if not base_url:
        if os.getenv("FORGR_ENV", "development").lower() == "production":
            raise NotificationDeliveryError("FORGR_FRONTEND_URL must be configured in production.")
        base_url = "http://localhost:5173"
    return f"{base_url}{path}?{urlencode({'token': token})}"
