from datetime import UTC, datetime, timedelta
from hashlib import sha256
import hmac
import re
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import EmailStr
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.email import local_outbox, send_email
from app.core.security import COOKIE_NAME, expires_in, hash_password, is_expired, new_token, new_verification_code, now_utc, token_digest, verification_code_digest, verify_password
from app.models.auth import AuthThrottle, PasswordResetToken, User, UserSession, VerificationToken
from app.schemas.auth import Credentials, EmailRequest, PasswordReset, UserProfileUpdate, VerificationCodeRequest

router = APIRouter(prefix="/api", tags=["authentication"])
GENERIC_ACCEPTED = "If the address can be used, check your email for the next step."
INVALID_CREDENTIALS = "Email or password is incorrect, or the account is not verified."
DUMMY_PASSWORD_HASH = hash_password("not-a-real-user-password-for-timing-only")


def _normalized_email(email: str | EmailStr) -> str:
    return str(email).strip().lower()


def _require_same_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin:
        return
    expected_scheme = request.headers.get("x-forwarded-proto", request.url.scheme).split(",", 1)[0].strip()
    expected_host = request.headers.get("x-forwarded-host", request.headers.get("host", "")).split(",", 1)[0].strip()
    parsed = urlsplit(origin)
    if not parsed.scheme or not parsed.netloc or f"{parsed.scheme}://{parsed.netloc}" != f"{expected_scheme}://{expected_host}":
        raise HTTPException(status_code=403, detail="Cross-origin request rejected.")


def _client_address(request: Request) -> str:
    # Nginx overwrites X-Real-IP and the API port is not published by Compose.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")


def _throttle_key(scope: str, request: Request) -> str:
    value = f"{scope}:{_client_address(request)}".encode("utf-8")
    return sha256(value).hexdigest()


def _as_utc(value: datetime) -> datetime:
    # SQLite returns naive datetimes even for timezone-aware columns.
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _enforce_throttle(
    db: Session,
    request: Request,
    scope: str,
    *,
    limit: int,
    window: timedelta,
    block: timedelta,
) -> None:
    now = now_utc()
    key = _throttle_key(scope, request)
    record = db.execute(select(AuthThrottle).where(AuthThrottle.key_hash == key).with_for_update()).scalar_one_or_none()
    if record and record.blocked_until and not is_expired(record.blocked_until):
        retry = max(1, int((_as_utc(record.blocked_until) - now).total_seconds()))
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.", headers={"Retry-After": str(retry)})

    if record is None:
        record = AuthThrottle(key_hash=key, window_started_at=now, attempts=0)
        db.add(record)
    elif is_expired(_as_utc(record.window_started_at) + window):
        record.window_started_at = now
        record.attempts = 0
        record.blocked_until = None

    record.attempts += 1
    if record.attempts > limit:
        record.blocked_until = now + block
        db.commit()
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.", headers={"Retry-After": str(int(block.total_seconds()))})
    db.commit()


def _clear_throttle(db: Session, request: Request, scope: str) -> None:
    record = db.execute(select(AuthThrottle).where(AuthThrottle.key_hash == _throttle_key(scope, request))).scalar_one_or_none()
    if record:
        record.attempts = 0
        record.blocked_until = None
        record.window_started_at = now_utc()
        db.commit()


def _new_verification(db: Session, user: User) -> str:
    now = now_utc()
    active = db.scalars(select(VerificationToken).where(VerificationToken.user_id == user.id, VerificationToken.used_at.is_(None))).all()
    for item in active:
        item.used_at = now
    code = new_verification_code()
    digest = verification_code_digest(user.id, code, settings.app_secret)
    db.add(VerificationToken(user_id=user.id, token_hash=digest, expires_at=expires_in(settings.verification_token_ttl_minutes)))
    return code


def _new_reset(db: Session, user: User) -> str:
    now = now_utc()
    active = db.scalars(select(PasswordResetToken).where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))).all()
    for item in active:
        item.used_at = now
    token = new_token()
    db.add(PasswordResetToken(user_id=user.id, token_hash=token_digest(token), expires_at=expires_in(settings.password_reset_token_ttl_minutes)))
    return token


def _send_verification(user: User, code: str) -> None:
    send_email(
        user.email,
        "Your CU Parking verification code",
        f"Your email verification code is: {code}\n\nIt expires in {settings.verification_token_ttl_minutes} minutes. If you did not request it, ignore this message.\n",
    )


def _send_reset(user: User, token: str) -> None:
    link = f"{settings.public_base_url.rstrip('/')}/password/reset?token={token}"
    send_email(user.email, "Reset your CU Parking password", f"Open this link to reset your password:\n\n{link}\n")


def _set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=raw_token,
        max_age=settings.session_ttl_hours * 3600,
        httponly=True,
        secure=settings.app_env.lower() != "development",
        samesite="lax",
        path="/",
    )


def _user_view(user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "email": user.email,
        "email_verified": user.email_verified_at is not None,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "card_number": user.card_number,
        "vehicle_plate": user.vehicle_plate,
    }


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    raw = request.cookies.get(COOKIE_NAME)
    if not raw:
        raise HTTPException(status_code=401, detail="Sign in required.")
    session = db.execute(select(UserSession).where(UserSession.token_hash == token_digest(raw))).scalar_one_or_none()
    if not session or session.revoked_at or is_expired(session.expires_at):
        raise HTTPException(status_code=401, detail="Sign in required.")
    user = db.get(User, session.user_id)
    if not user or user.suspended_at or not user.email_verified_at:
        raise HTTPException(status_code=401, detail="Sign in required.")
    return user


@router.post("/auth/register", status_code=202)
def register(payload: Credentials, request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    _require_same_origin(request)
    _enforce_throttle(db, request, "register", limit=5, window=timedelta(hours=1), block=timedelta(hours=1))
    if not settings.app_secret or len(settings.app_secret) < 32:
        raise HTTPException(status_code=503, detail="Email verification is not configured.")
    email = _normalized_email(payload.email)
    allowed_domain = settings.allowed_email_domain.strip().lower().lstrip("@").rstrip(".")
    if email.rsplit("@", 1)[-1] != allowed_domain:
        raise HTTPException(status_code=422, detail=f"Use an email address ending in @{allowed_domain}.")

    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user and user.email_verified_at:
        return {"message": GENERIC_ACCEPTED}
    if user is None:
        user = User(email=email, password_hash=hash_password(payload.password))
        db.add(user)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            return {"message": GENERIC_ACCEPTED}
    else:
        user.password_hash = hash_password(payload.password)

    token = _new_verification(db, user)
    db.commit()
    try:
        _send_verification(user, token)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Verification email could not be sent. Try again shortly.") from exc
    return {"message": GENERIC_ACCEPTED}


@router.post("/auth/verify")
def verify_email(payload: VerificationCodeRequest, request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    _require_same_origin(request)
    _enforce_throttle(db, request, "verify", limit=12, window=timedelta(minutes=15), block=timedelta(minutes=15))
    email = _normalized_email(payload.email)
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    row = None if not user else db.execute(
        select(VerificationToken)
        .where(VerificationToken.user_id == user.id, VerificationToken.used_at.is_(None))
        .order_by(VerificationToken.created_at.desc())
    ).scalars().first()
    if not row or row.used_at or is_expired(row.expires_at) or not settings.app_secret:
        raise HTTPException(status_code=400, detail="Verification code is invalid or expired.")
    if row.attempts >= 5:
        row.used_at = now_utc()
        db.commit()
        raise HTTPException(status_code=400, detail="Verification code is invalid or expired.")
    row.attempts += 1
    candidate = verification_code_digest(user.id, payload.code, settings.app_secret)
    if not hmac.compare_digest(row.token_hash, candidate):
        if row.attempts >= 5:
            row.used_at = now_utc()
        db.commit()
        raise HTTPException(status_code=400, detail="Verification code is invalid or expired.")
    row.used_at = now_utc()
    user.email_verified_at = now_utc()
    db.commit()
    return {"message": "Email verified. You can now sign in."}


@router.post("/auth/login")
def login(payload: Credentials, request: Request, response: Response, db: Session = Depends(get_db)) -> dict[str, object]:
    _require_same_origin(request)
    _enforce_throttle(db, request, "login", limit=10, window=timedelta(minutes=15), block=timedelta(minutes=15))
    email = _normalized_email(payload.email)
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    password_ok = verify_password(user.password_hash if user else DUMMY_PASSWORD_HASH, payload.password)
    if not user or not password_ok or user.suspended_at or not user.email_verified_at:
        raise HTTPException(status_code=401, detail=INVALID_CREDENTIALS)

    raw_token = new_token()
    db.add(UserSession(user_id=user.id, token_hash=token_digest(raw_token), expires_at=now_utc() + timedelta(hours=settings.session_ttl_hours)))
    db.commit()
    _clear_throttle(db, request, "login")
    _set_session_cookie(response, raw_token)
    return {"user": _user_view(user)}


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> Response:
    _require_same_origin(request)
    raw = request.cookies.get(COOKIE_NAME)
    if raw:
        session = db.execute(select(UserSession).where(UserSession.token_hash == token_digest(raw))).scalar_one_or_none()
        if session and not session.revoked_at:
            session.revoked_at = now_utc()
            db.commit()
    response.delete_cookie(key=COOKIE_NAME, path="/", secure=settings.app_env.lower() != "development", httponly=True, samesite="lax")
    response.status_code = 204
    return response


@router.get("/auth/me")
def me(user: User = Depends(get_current_user)) -> dict[str, object]:
    return _user_view(user)


@router.patch("/auth/profile")
def update_profile(
    payload: UserProfileUpdate,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    _require_same_origin(request)
    user.first_name = payload.first_name
    user.last_name = payload.last_name
    user.card_number = payload.card_number or None
    user.vehicle_plate = payload.vehicle_plate
    duplicate_plate = None if not payload.vehicle_plate else db.scalar(
        select(User.id).where(User.vehicle_plate == payload.vehicle_plate, User.id != user.id).limit(1)
    )
    if duplicate_plate:
        raise HTTPException(status_code=409, detail="This vehicle plate is already registered. Contact university IT for help.")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This vehicle plate is already registered. Contact university IT for help.")
    db.refresh(user)
    return _user_view(user)


@router.post("/auth/password/forgot", status_code=202)
def forgot_password(payload: EmailRequest, request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    _require_same_origin(request)
    _enforce_throttle(db, request, "password-reset", limit=5, window=timedelta(hours=1), block=timedelta(hours=1))
    email = _normalized_email(payload.email)
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user and user.email_verified_at and not user.suspended_at:
        token = _new_reset(db, user)
        db.commit()
        try:
            _send_reset(user, token)
        except Exception as exc:
            raise HTTPException(status_code=503, detail="Password reset email could not be sent. Try again shortly.") from exc
    return {"message": GENERIC_ACCEPTED}


@router.post("/auth/password/reset")
def reset_password(payload: PasswordReset, request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    _require_same_origin(request)
    _enforce_throttle(db, request, "password-reset-consume", limit=10, window=timedelta(minutes=15), block=timedelta(minutes=15))
    row = db.execute(select(PasswordResetToken).where(PasswordResetToken.token_hash == token_digest(payload.token))).scalar_one_or_none()
    if not row or row.used_at or is_expired(row.expires_at):
        raise HTTPException(status_code=400, detail="Password reset link is invalid or expired.")
    user = db.get(User, row.user_id)
    if not user or user.suspended_at:
        raise HTTPException(status_code=400, detail="Password reset link is invalid or expired.")
    row.used_at = now_utc()
    user.password_hash = hash_password(payload.password)
    sessions = db.scalars(select(UserSession).where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))).all()
    for session in sessions:
        session.revoked_at = now_utc()
    db.commit()
    return {"message": "Password updated. You can now sign in."}


@router.get("/dev/mail/latest")
def latest_development_mail(email: EmailStr = Header(alias="X-Dev-Mail-For")) -> dict[str, str]:
    if settings.app_env.lower() != "development":
        raise HTTPException(status_code=404, detail="Not found.")
    message = local_outbox.latest_for(_normalized_email(email))
    if not message:
        raise HTTPException(status_code=404, detail="No local test email is available for that address.")
    link = next((line.strip() for line in message.body.splitlines() if line.startswith(settings.public_base_url.rstrip("/") + "/")), "")
    code_match = re.search(r"(?m)^Your email verification code is: (\d{6})$", message.body)
    result = {"subject": message.subject, "link": link}
    if code_match:
        result["code"] = code_match.group(1)
    return result
