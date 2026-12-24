from unittest.mock import MagicMock, patch

import pytest

from notifications import NotificationDeliveryError, send_notification


def test_smtp_notification_uses_starttls_and_sends_message(monkeypatch):
    monkeypatch.setenv("FORGR_ENV", "production")
    monkeypatch.setenv("FORGR_NOTIFICATION_PROVIDER", "smtp")
    monkeypatch.setenv("FORGR_SMTP_HOST", "smtp.example.test")
    monkeypatch.setenv("FORGR_SMTP_PORT", "587")
    monkeypatch.setenv("FORGR_SMTP_USER", "sender@example.test")
    monkeypatch.setenv("FORGR_SMTP_PASSWORD", "smtp-password")
    monkeypatch.setenv("FORGR_SMTP_FROM", "noreply@example.test")
    smtp = MagicMock()
    context_manager = MagicMock()
    context_manager.__enter__.return_value = smtp

    with patch("notifications.smtplib.SMTP", return_value=context_manager) as smtp_factory:
        send_notification("student@example.test", "Activate account", "https://app.example.test/invite")

    smtp_factory.assert_called_once_with("smtp.example.test", 587, timeout=10)
    smtp.starttls.assert_called_once()
    smtp.login.assert_called_once_with("sender@example.test", "smtp-password")
    sent_message = smtp.send_message.call_args.args[0]
    assert sent_message["To"] == "student@example.test"
    assert sent_message["Subject"] == "Activate account"
    assert "https://app.example.test/invite" in sent_message.get_content()


def test_production_log_provider_fails_instead_of_claiming_delivery(monkeypatch):
    monkeypatch.setenv("FORGR_ENV", "production")
    monkeypatch.setenv("FORGR_NOTIFICATION_PROVIDER", "log")

    with pytest.raises(NotificationDeliveryError, match="not configured"):
        send_notification("student@example.test", "Activate account", "one-time-token")


def test_smtp_configuration_errors_are_explicit(monkeypatch):
    monkeypatch.setenv("FORGR_ENV", "production")
    monkeypatch.setenv("FORGR_NOTIFICATION_PROVIDER", "smtp")
    monkeypatch.delenv("FORGR_SMTP_HOST", raising=False)
    monkeypatch.delenv("FORGR_SMTP_USER", raising=False)
    monkeypatch.delenv("FORGR_SMTP_PASSWORD", raising=False)
    monkeypatch.delenv("FORGR_SMTP_FROM", raising=False)

    with pytest.raises(NotificationDeliveryError, match="SMTP host"):
        send_notification("student@example.test", "Activate account", "one-time-token")
