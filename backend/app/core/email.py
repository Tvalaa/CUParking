from dataclasses import dataclass
from email.message import EmailMessage
import smtplib
from threading import RLock

from app.core.config import settings


@dataclass(frozen=True)
class LocalMail:
    recipient: str
    subject: str
    body: str


class LocalOutbox:
    """Local-only mail sink used when SMTP is not configured in development."""

    def __init__(self) -> None:
        self._messages: list[LocalMail] = []
        self._lock = RLock()

    def send(self, recipient: str, subject: str, body: str) -> None:
        with self._lock:
            self._messages.append(LocalMail(recipient=recipient, subject=subject, body=body))

    def latest_for(self, recipient: str) -> LocalMail | None:
        with self._lock:
            return next((message for message in reversed(self._messages) if message.recipient == recipient), None)

    def clear(self) -> None:
        with self._lock:
            self._messages.clear()


local_outbox = LocalOutbox()


def send_email(recipient: str, subject: str, body: str) -> None:
    if not settings.smtp_host:
        if settings.app_env.lower() == "development":
            local_outbox.send(recipient, subject, body)
            return
        raise RuntimeError("SMTP is not configured")

    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
        client.ehlo()
        if settings.smtp_starttls:
            client.starttls()
            client.ehlo()
        if settings.smtp_username:
            client.login(settings.smtp_username, settings.smtp_password or "")
        client.send_message(message)
