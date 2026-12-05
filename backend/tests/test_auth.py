from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.email import local_outbox
from app.core.security import COOKIE_NAME
from app.main import app as fastapi_app
import app.models.auth  # noqa: F401


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    def override_db() -> Generator[Session, None, None]:
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "allowed_email_domain", "example.com")
    monkeypatch.setattr(settings, "public_base_url", "http://testserver")
    local_outbox.clear()
    fastapi_app.dependency_overrides[get_db] = override_db
    with TestClient(fastapi_app) as test_client:
        yield test_client
    fastapi_app.dependency_overrides.clear()
    local_outbox.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def get_mail_link(client: TestClient, email: str) -> str:
    response = client.get("/api/dev/mail/latest", headers={"X-Dev-Mail-For": email})
    assert response.status_code == 200
    return response.json()["link"]


def get_token(link: str) -> str:
    return link.split("token=", 1)[1]


def test_registration_verification_login_me_and_logout(client: TestClient) -> None:
    email = "driver@example.com"
    password = "A-long-password-123!"
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 202
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 401

    verify = client.post("/api/auth/verify", json={"token": get_token(get_mail_link(client, email))})
    assert verify.status_code == 200
    assert client.post("/api/auth/verify", json={"token": get_token(get_mail_link(client, email))}).status_code == 400

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    cookie = login.cookies.get(COOKIE_NAME)
    assert cookie and len(cookie) >= 40
    assert login.headers.get("set-cookie", "").lower().find("httponly") >= 0
    assert client.get("/api/auth/me").json()["email"] == email
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_reset_password_revokes_sessions_and_token_is_single_use(client: TestClient) -> None:
    email = "reset@example.com"
    old_password = "Original-password-123!"
    new_password = "Replacement-password-456!"
    client.post("/api/auth/register", json={"email": email, "password": old_password})
    client.post("/api/auth/verify", json={"token": get_token(get_mail_link(client, email))})
    client.post("/api/auth/login", json={"email": email, "password": old_password})
    assert client.get("/api/auth/me").status_code == 200

    assert client.post("/api/auth/password/forgot", json={"email": email}).status_code == 202
    token = get_token(get_mail_link(client, email))
    reset = client.post("/api/auth/password/reset", json={"token": token, "password": new_password})
    assert reset.status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/password/reset", json={"token": token, "password": new_password}).status_code == 400
    assert client.post("/api/auth/login", json={"email": email, "password": old_password}).status_code == 401
    assert client.post("/api/auth/login", json={"email": email, "password": new_password}).status_code == 200


def test_registration_domain_and_cross_origin_guard(client: TestClient) -> None:
    response = client.post("/api/auth/register", json={"email": "student@gmail.com", "password": "A-long-password-123!"})
    assert response.status_code == 422
    response = client.post(
        "/api/auth/login",
        json={"email": "student@gmail.com", "password": "A-long-password-123!"},
        headers={"Origin": "https://attacker.example"},
    )
    assert response.status_code == 403


def test_login_is_rate_limited(client: TestClient) -> None:
    payload = {"email": "unknown@example.com", "password": "A-long-password-123!"}
    for _ in range(10):
        assert client.post("/api/auth/login", json=payload).status_code == 401
    limited = client.post("/api/auth/login", json=payload)
    assert limited.status_code == 429
    assert limited.headers.get("retry-after")
