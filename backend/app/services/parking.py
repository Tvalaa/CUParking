from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.parking import ParkingReservation, ParkingSpace
from app.schemas.reservations import ReservationQuote, ReservationRequest


def parking_timezone() -> ZoneInfo:
    return ZoneInfo(settings.parking_timezone)


def local_now() -> datetime:
    return datetime.now(UTC).astimezone(parking_timezone())


def validate_times(start_at: datetime, end_at: datetime) -> tuple[datetime, datetime]:
    if start_at.tzinfo is None or end_at.tzinfo is None:
        raise HTTPException(status_code=422, detail="Reservation times must include a timezone.")
    tz = parking_timezone()
    start = start_at.astimezone(tz)
    end = end_at.astimezone(tz)
    today = local_now().date()
    opening = datetime.combine(today, time(settings.parking_open_hour), tzinfo=tz)
    closing = datetime.combine(today + timedelta(days=1), time.min, tzinfo=tz)
    if start.date() != today or start < local_now():
        raise HTTPException(status_code=422, detail="Choose a future start time later today.")
    if start < opening or end > closing or end <= start:
        raise HTTPException(status_code=422, detail="Reservations must fit within today's 07:00–00:00 operating hours.")
    if end - start < timedelta(minutes=settings.parking_min_reservation_minutes):
        raise HTTPException(status_code=422, detail="The minimum reservation duration is one hour.")
    return start.astimezone(UTC), end.astimezone(UTC)


def quote_reservation(space: ParkingSpace, start_at: datetime, end_at: datetime) -> ReservationQuote:
    start_utc, end_utc = validate_times(start_at, end_at)
    tz = parking_timezone()
    start = start_utc.astimezone(tz)
    end = end_utc.astimezone(tz)
    base_rate = Decimal(str(settings.parking_vip_rate_gel if space.category == "vip" else settings.parking_standard_rate_gel))
    multiplier = Decimal(str(settings.parking_peak_multiplier))
    peak_start = datetime.combine(start.date(), time(settings.parking_peak_start_hour), tzinfo=tz)
    peak_end = datetime.combine(start.date(), time(settings.parking_peak_end_hour), tzinfo=tz)
    peak_minutes = max(0, int((min(end, peak_end) - max(start, peak_start)).total_seconds() // 60))
    total_minutes = int((end_utc - start_utc).total_seconds() // 60)
    normal_minutes = total_minutes - peak_minutes
    amount = (base_rate * Decimal(normal_minutes) / Decimal(60)) + (base_rate * multiplier * Decimal(peak_minutes) / Decimal(60))
    return ReservationQuote(
        duration_minutes=total_minutes,
        estimated_price_gel=amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        standard_rate_gel=Decimal(str(settings.parking_standard_rate_gel)),
        vip_rate_gel=Decimal(str(settings.parking_vip_rate_gel)),
        peak_multiplier=multiplier,
        peak_period=f"{settings.parking_peak_start_hour:02d}:00–{settings.parking_peak_end_hour:02d}:00",
        note="Demonstration estimate only; no payment is collected.",
    )


def arrival_deadline(reservation: ParkingReservation) -> datetime:
    start = reservation.start_at.astimezone(parking_timezone())
    duration = reservation.end_at - reservation.start_at
    deadline = start + duration / 2
    if settings.parking_peak_start_hour <= start.hour < settings.parking_peak_end_hour:
        deadline += timedelta(minutes=settings.parking_peak_grace_minutes)
    return deadline.astimezone(UTC)


def refresh_space_status(db: Session, space: ParkingSpace, *, release_if_empty: bool = False) -> None:
    # Flush reservation transitions first; tests and some callers disable autoflush.
    db.flush()
    now = datetime.now(UTC)
    active = db.scalars(
        select(ParkingReservation)
        .where(
            ParkingReservation.space_id == space.id,
            ParkingReservation.status.in_(("reserved", "occupied")),
            ParkingReservation.end_at > now,
        )
        .order_by(ParkingReservation.start_at)
    ).all()
    occupied = next((item for item in active if item.status == "occupied"), None)
    if occupied:
        space.status = "occupied"
        space.estimated_available_at = occupied.end_at
    elif active:
        space.status = "reserved"
        space.estimated_available_at = active[0].end_at
    elif release_if_empty:
        space.status = "available"
        space.estimated_available_at = None


def expire_missed_arrivals(db: Session) -> None:
    now = datetime.now(UTC)
    overdue = db.scalars(
        select(ParkingReservation).where(
            ParkingReservation.status == "reserved",
            ParkingReservation.start_at <= now,
        )
    ).all()
    changed_spaces: dict[int, ParkingSpace] = {}
    for reservation in overdue:
        if arrival_deadline(reservation) < now:
            reservation.status = "expired"
            space = db.get(ParkingSpace, reservation.space_id)
            if space:
                changed_spaces[space.id] = space
    for space in changed_spaces.values():
        refresh_space_status(db, space, release_if_empty=True)
    if overdue:
        db.commit()


def get_reservable_space(db: Session, space_id: int) -> ParkingSpace:
    space = db.execute(select(ParkingSpace).where(ParkingSpace.id == space_id).with_for_update()).scalar_one_or_none()
    if not space:
        raise HTTPException(status_code=404, detail="Parking space not found.")
    if space.status == "reserved":
        existing = db.scalar(
            select(ParkingReservation.id).where(
                ParkingReservation.space_id == space.id,
                ParkingReservation.status.in_(("reserved", "occupied")),
                ParkingReservation.end_at > datetime.now(UTC),
            ).limit(1)
        )
        if not existing:
            raise HTTPException(status_code=409, detail="This parking space is not available to reserve.")
    elif space.status in ("occupied", "unavailable"):
        raise HTTPException(status_code=409, detail="This parking space is not available to reserve.")
    return space


def reservation_as_dict(reservation: ParkingReservation, space: ParkingSpace) -> dict[str, object]:
    return {
        "id": reservation.id,
        "space_id": space.id,
        "space_number": space.number,
        "vehicle_plate": reservation.vehicle_plate,
        "start_at": reservation.start_at,
        "end_at": reservation.end_at,
        "status": reservation.status,
        "estimated_price_gel": reservation.estimated_price_gel,
        "arrived_at": reservation.arrived_at,
        "arrival_relation": reservation.arrival_relation,
        "departed_at": reservation.departed_at,
        "actual_duration_minutes": reservation.actual_duration_minutes,
        "refund_amount_gel": reservation.refund_amount_gel,
        "created_at": reservation.created_at,
    }
