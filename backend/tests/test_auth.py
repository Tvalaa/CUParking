from collections.abc import Generator
from datetime import datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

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
from app.models.parking import ParkingReservation, ParkingSpace


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    categories = ["standard"] * 15 + ["vip"] * 4 + ["accessible"] * 3 + ["staff"] * 3
    statuses = [
        "available", "occupied", "available", "reserved", "available",
        "occupied", "available", "available", "unavailable", "available",
        "reserved", "available", "occupied", "available", "available",
        "available", "occupied", "available", "reserved", "available",
        "available", "occupied", "available", "available", "available",
    ]
    with testing_session() as seed_db:
        seed_db.add_all([
            ParkingSpace(
                number=number,
                category=categories[number - 1],
                status=statuses[number - 1],
                row_number=(number - 1) // 5 + 1,
                column_number=(number - 1) % 5 + 1,
            )
            for number in range(1, 26)
        ])
        seed_db.commit()

    def override_db() -> Generator[Session, None, None]:
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "app_secret", "test-app-secret-with-more-than-32-characters")
    monkeypatch.setattr(settings, "allowed_email_domain", "example.com")
    monkeypatch.setattr(settings, "public_base_url", "http://testserver")
    monkeypatch.setattr(settings, "smtp_host", None)
    local_outbox.clear()
    fastapi_app.dependency_overrides[get_db] = override_db
    with TestClient(fastapi_app) as test_client:
        yield test_client
    fastapi_app.dependency_overrides.clear()
    local_outbox.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def get_mail_code(client: TestClient, email: str) -> str:
    response = client.get("/api/dev/mail/latest", headers={"X-Dev-Mail-For": email})
    assert response.status_code == 200
    return response.json()["code"]


def get_mail_link(client: TestClient, email: str) -> str:
    response = client.get("/api/dev/mail/latest", headers={"X-Dev-Mail-For": email})
    assert response.status_code == 200
    return response.json()["link"]


def get_token(link: str) -> str:
    return parse_qs(urlsplit(link).query)["token"][0]


def test_registration_verification_login_me_and_logout(client: TestClient) -> None:
    email = "driver@example.com"
    password = "A-long-password-123!"
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 202
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 401

    code = get_mail_code(client, email)
    verify = client.post("/api/auth/verify", json={"email": email, "code": code})
    assert verify.status_code == 200
    assert client.post("/api/auth/verify", json={"email": email, "code": code}).status_code == 400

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
    client.post("/api/auth/verify", json={"email": email, "code": get_mail_code(client, email)})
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


def test_verification_code_attempt_limit_and_resend(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    codes = iter(("123456", "654321"))
    monkeypatch.setattr("app.api.auth.new_verification_code", lambda: next(codes))
    email = "codes@example.com"
    password = "A-long-password-123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 202
    code = get_mail_code(client, email)
    wrong_code = "999999"
    for _ in range(5):
        assert client.post("/api/auth/verify", json={"email": email, "code": wrong_code}).status_code == 400
    assert client.post("/api/auth/verify", json={"email": email, "code": code}).status_code == 400
    assert client.post("/api/auth/login", json={"email": email, "password": password}).status_code == 401

    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 202
    new_code = get_mail_code(client, email)
    assert new_code != code
    assert client.post("/api/auth/verify", json={"email": email, "code": new_code}).status_code == 200
    assert client.post("/api/auth/login", json={"email": email, "password": password}).status_code == 200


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


def test_parking_statuses_are_persistent_and_require_sign_in(client: TestClient) -> None:
    assert client.get("/api/parking/spaces").status_code == 401

    email = "parking@example.com"
    password = "Parking-test-password-123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 202
    code = get_mail_code(client, email)
    assert client.post("/api/auth/verify", json={"email": email, "code": code}).status_code == 200
    assert client.post("/api/auth/login", json={"email": email, "password": password}).status_code == 200

    response = client.get("/api/parking/spaces")
    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "demo"
    assert len(data["spaces"]) == 25
    assert data["counts"] == {"available": 16, "occupied": 5, "reserved": 3, "unavailable": 1}
    assert {space["category"] for space in data["spaces"] if space["number"] == 17} == {"vip"}
    assert data["spaces"][16]["status"] == "occupied"
    assert data == client.get("/api/parking/spaces").json()


def test_profile_reservation_schedule_and_vehicle_movement(client: TestClient) -> None:
    assert client.patch("/api/auth/profile", json={"first_name": "Test", "last_name": "User"}).status_code == 401
    assert client.get("/api/parking/reservations/today").status_code == 401

    first_email = "owner@example.com"
    first_password = "Owner-test-password-123!"
    assert client.post("/api/auth/register", json={"email": first_email, "password": first_password}).status_code == 202
    assert client.post("/api/auth/verify", json={"email": first_email, "code": get_mail_code(client, first_email)}).status_code == 200
    assert client.post("/api/auth/login", json={"email": first_email, "password": first_password}).status_code == 200
    profile = client.patch("/api/auth/profile", json={"first_name": "Ada", "last_name": "User", "card_number": "CU-TEST-1", "vehicle_plate": " ab-123-cd ", "email": "changed@example.com"})
    assert profile.status_code == 200
    assert profile.json()["first_name"] == "Ada"
    assert profile.json()["last_name"] == "User"
    assert profile.json()["card_number"] == "CU-TEST-1"
    assert profile.json()["vehicle_plate"] == "AB-123-CD"
    assert profile.json()["email"] == first_email

    tz = ZoneInfo("Asia/Tbilisi")
    start = (datetime.now(tz) + timedelta(minutes=20)).replace(second=0, microsecond=0)
    end = start + timedelta(hours=1)
    if start.hour < 7:
        start = start.replace(hour=7, minute=0)
        end = start + timedelta(hours=1)
    assert end.date() == start.date() or (end.hour == 0 and end.minute == 0)
    payload = {"space_id": 1, "start_at": start.isoformat(), "end_at": end.isoformat()}
    quote = client.post("/api/parking/reservations/quote", json=payload)
    assert quote.status_code == 200
    assert quote.json()["estimated_price_gel"]
    spaces_data = client.get("/api/parking/spaces").json()
    assert spaces_data["tariffs"] == {
        "standard_hourly_gel": 2.0,
        "vip_hourly_gel": 4.0,
        "peak_start_hour": 16,
        "peak_end_hour": 20,
        "peak_multiplier": 1.5,
    }
    vip_quote = client.post("/api/parking/reservations/quote", json={**payload, "space_id": 16})
    assert vip_quote.status_code == 200
    assert float(vip_quote.json()["vip_rate_gel"]) == 4.0
    created = client.post("/api/parking/reservations", json=payload)
    assert created.status_code == 201
    reservation = created.json()
    assert reservation["status"] == "reserved"
    assert client.get("/api/parking/reservations/today").json()[0]["is_mine"] is True
    assert client.get("/api/parking/spaces").json()["spaces"][0]["status"] == "reserved"
    assert client.post("/api/parking/reservations", json={**payload, "space_id": 2}).status_code == 409

    second_email = "other@example.com"
    second_password = "Other-test-password-456!"
    assert client.post("/api/auth/register", json={"email": second_email, "password": second_password}).status_code == 202
    assert client.post("/api/auth/verify", json={"email": second_email, "code": get_mail_code(client, second_email)}).status_code == 200
    assert client.post("/api/auth/login", json={"email": second_email, "password": second_password}).status_code == 200
    assert client.patch("/api/auth/profile", json={"first_name": "Other", "last_name": "User", "vehicle_plate": "ab-123-cd"}).status_code == 409
    assert client.patch("/api/auth/profile", json={"first_name": "Other", "last_name": "User", "vehicle_plate": "XY-999-ZZ"}).status_code == 200
    assert client.get("/api/parking/reservations/mine").json() == []
    assert client.post(f"/api/parking/reservations/{reservation['id']}/arrive").status_code == 404
    assert client.post("/api/parking/reservations", json=payload).status_code == 409

    assert client.post("/api/auth/login", json={"email": first_email, "password": first_password}).status_code == 200
    arrival = client.post(f"/api/parking/reservations/{reservation['id']}/arrive")
    assert arrival.status_code == 200
    assert arrival.json()["status"] == "occupied"
    assert arrival.json()["arrival_relation"] == "early"
    schedule_block = next(block for block in client.get("/api/parking/reservations/today").json() if block["id"] == reservation["id"])
    assert schedule_block["start_at"] == reservation["start_at"]
    assert schedule_block["arrived_at"] is not None
    assert schedule_block["arrival_relation"] == "early"
    departure = client.post(f"/api/parking/reservations/{reservation['id']}/depart")
    assert departure.status_code == 200
    assert departure.json()["status"] == "completed"
    assert departure.json()["actual_duration_minutes"] >= 1
    completed_block = next(block for block in client.get("/api/parking/reservations/today").json() if block["id"] == reservation["id"])
    assert completed_block["status"] == "completed"
    assert completed_block["departed_at"] is not None
    assert client.get("/api/parking/spaces").json()["spaces"][0]["status"] == "available"
