from datetime import UTC, datetime, time, timedelta
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth import _require_same_origin, get_current_user
from app.core.database import get_db
from app.core.config import settings
from app.models.auth import User
from app.models.parking import ParkingReservation, ParkingSpace
from app.schemas.parking import ParkingSpaceCounts, ParkingSpaceList, ParkingSpaceView, ParkingTariffView
from app.schemas.reservations import ReservationQuote, ReservationRequest, ReservationView, ScheduleBlock
from app.services.parking import (
    arrival_deadline,
    expire_missed_arrivals,
    get_reservable_space,
    local_now,
    parking_timezone,
    quote_reservation,
    refresh_space_status,
    reservation_as_dict,
    validate_times,
)

router = APIRouter(prefix="/api/parking", tags=["parking"])


@router.get("/spaces", response_model=ParkingSpaceList)
def list_spaces(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ParkingSpaceList:
    expire_missed_arrivals(db)
    spaces = db.scalars(select(ParkingSpace).order_by(ParkingSpace.number)).all()
    counts = {status: 0 for status in ("available", "occupied", "reserved", "unavailable")}
    for space in spaces:
        counts[space.status] += 1
    return ParkingSpaceList(
        spaces=[ParkingSpaceView.model_validate(space) for space in spaces],
        counts=ParkingSpaceCounts(**counts),
        tariffs=ParkingTariffView(
            standard_hourly_gel=settings.parking_standard_rate_gel,
            vip_hourly_gel=settings.parking_vip_rate_gel,
            peak_start_hour=settings.parking_peak_start_hour,
            peak_end_hour=settings.parking_peak_end_hour,
            peak_multiplier=settings.parking_peak_multiplier,
        ),
        source="demo",
    )


@router.post("/reservations/quote", response_model=ReservationQuote)
def reservation_quote(
    payload: ReservationRequest,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReservationQuote:
    space = db.get(ParkingSpace, payload.space_id)
    if not space:
        raise HTTPException(status_code=404, detail="Parking space not found.")
    return quote_reservation(space, payload.start_at, payload.end_at)


@router.post("/reservations", response_model=ReservationView, status_code=201)
def create_reservation(
    payload: ReservationRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    _require_same_origin(request)
    expire_missed_arrivals(db)
    start_at, end_at = validate_times(payload.start_at, payload.end_at)
    db.execute(select(User.id).where(User.id == user.id).with_for_update()).scalar_one()
    if not user.vehicle_plate:
        raise HTTPException(status_code=409, detail="Add your vehicle plate in My Profile before reserving a space.")
    now = datetime.now(UTC)
    active_user_reservation = db.scalar(
        select(ParkingReservation.id).where(
            ParkingReservation.user_id == user.id,
            ParkingReservation.status.in_(("reserved", "occupied")),
            ParkingReservation.end_at > now,
        ).limit(1)
    )
    if active_user_reservation:
        raise HTTPException(status_code=409, detail="You already have an active parking reservation.")

    space = get_reservable_space(db, payload.space_id)
    overlap = db.scalar(
        select(ParkingReservation.id).where(
            ParkingReservation.space_id == space.id,
            ParkingReservation.status.in_(("reserved", "occupied")),
            ParkingReservation.start_at < end_at,
            ParkingReservation.end_at > start_at,
        ).limit(1)
    )
    if overlap:
        raise HTTPException(status_code=409, detail="That space is already reserved for part of this time.")

    quote = quote_reservation(space, start_at, end_at)
    reservation = ParkingReservation(
        user_id=user.id,
        space_id=space.id,
        vehicle_plate=user.vehicle_plate,
        start_at=start_at,
        end_at=end_at,
        status="reserved",
        estimated_price_gel=quote.estimated_price_gel,
    )
    db.add(reservation)
    db.flush()
    space.status = "reserved"
    space.estimated_available_at = end_at
    db.commit()
    db.refresh(reservation)
    return reservation_as_dict(reservation, space)


@router.get("/reservations/today", response_model=list[ScheduleBlock])
def today_schedule(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    expire_missed_arrivals(db)
    tz = parking_timezone()
    today = local_now().date()
    day_start = datetime.combine(today, time.min, tzinfo=tz).astimezone(UTC)
    day_end = datetime.combine(today + timedelta(days=1), time.min, tzinfo=tz).astimezone(UTC)
    rows = db.execute(
        select(ParkingReservation, ParkingSpace)
        .join(ParkingSpace, ParkingSpace.id == ParkingReservation.space_id)
        .where(
            ParkingReservation.status.in_(("reserved", "occupied", "completed")),
            ParkingReservation.start_at < day_end,
            ParkingReservation.end_at > day_start,
        )
        .order_by(ParkingReservation.start_at, ParkingSpace.number)
    ).all()
    return [
        {
            "id": reservation.id,
            "space_id": space.id,
            "space_number": space.number,
            "category": space.category,
            "start_at": reservation.start_at,
            "end_at": reservation.end_at,
            "arrived_at": reservation.arrived_at,
            "departed_at": reservation.departed_at,
            "arrival_relation": reservation.arrival_relation,
            "status": reservation.status,
            "is_mine": reservation.user_id == _user.id,
        }
        for reservation, space in rows
    ]


@router.get("/reservations/mine", response_model=list[ReservationView])
def my_reservations(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    expire_missed_arrivals(db)
    tz = parking_timezone()
    today = local_now().date()
    day_start = datetime.combine(today, time.min, tzinfo=tz).astimezone(UTC)
    rows = db.execute(
        select(ParkingReservation, ParkingSpace)
        .join(ParkingSpace, ParkingSpace.id == ParkingReservation.space_id)
        .where(ParkingReservation.user_id == user.id, ParkingReservation.start_at >= day_start)
        .order_by(ParkingReservation.start_at)
    ).all()
    return [reservation_as_dict(reservation, space) for reservation, space in rows]


def _owned_reservation(db: Session, user: User, reservation_id: int) -> tuple[ParkingReservation, ParkingSpace]:
    row = db.execute(
        select(ParkingReservation, ParkingSpace)
        .join(ParkingSpace, ParkingSpace.id == ParkingReservation.space_id)
        .where(ParkingReservation.id == reservation_id, ParkingReservation.user_id == user.id)
        .with_for_update()
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Reservation not found.")
    return row


@router.post("/reservations/{reservation_id}/arrive", response_model=ReservationView)
def mark_arrival(
    reservation_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    _require_same_origin(request)
    reservation, space = _owned_reservation(db, user, reservation_id)
    if reservation.status != "reserved":
        raise HTTPException(status_code=409, detail="This reservation is not awaiting arrival.")
    now = datetime.now(UTC)
    if now > arrival_deadline(reservation):
        reservation.status = "expired"
        refresh_space_status(db, space, release_if_empty=True)
        db.commit()
        raise HTTPException(status_code=409, detail="The arrival window has passed; the space was released.")
    if local_now().hour < settings.parking_open_hour:
        raise HTTPException(status_code=409, detail="The parking lot is not open yet.")
    start = reservation.start_at.astimezone(parking_timezone()).replace(second=0, microsecond=0)
    actual = local_now().replace(second=0, microsecond=0)
    reservation.arrived_at = now
    reservation.arrival_relation = "early" if actual < start else "late" if actual > start else "on_time"
    reservation.status = "occupied"
    space.status = "occupied"
    space.estimated_available_at = reservation.end_at
    db.commit()
    return reservation_as_dict(reservation, space)


@router.post("/reservations/{reservation_id}/depart", response_model=ReservationView)
def mark_departure(
    reservation_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    _require_same_origin(request)
    reservation, space = _owned_reservation(db, user, reservation_id)
    if reservation.status != "occupied" or reservation.arrived_at is None:
        raise HTTPException(status_code=409, detail="Record arrival before departure.")
    now = datetime.now(UTC)
    reservation.departed_at = now
    arrived_at = reservation.arrived_at.replace(tzinfo=UTC) if reservation.arrived_at.tzinfo is None else reservation.arrived_at
    reservation.actual_duration_minutes = max(1, int((now - arrived_at).total_seconds() / 60 + 0.999))
    reservation.status = "completed"
    refresh_space_status(db, space, release_if_empty=True)
    db.commit()
    return reservation_as_dict(reservation, space)


@router.post("/reservations/{reservation_id}/cancel", response_model=ReservationView)
def cancel_reservation(
    reservation_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    _require_same_origin(request)
    reservation, space = _owned_reservation(db, user, reservation_id)
    if reservation.status != "reserved":
        raise HTTPException(status_code=409, detail="Only a reservation awaiting arrival can be cancelled.")
    now = datetime.now(UTC)
    if now > arrival_deadline(reservation):
        raise HTTPException(status_code=409, detail="The reservation can no longer be cancelled.")
    reservation.status = "cancelled"
    reservation.cancelled_at = now
    created_at = reservation.created_at.replace(tzinfo=UTC) if reservation.created_at.tzinfo is None else reservation.created_at
    refund_cutoff = created_at + timedelta(minutes=settings.parking_refund_window_minutes)
    reservation.refund_amount_gel = reservation.estimated_price_gel if now <= refund_cutoff else Decimal("0.00")
    refresh_space_status(db, space, release_if_empty=True)
    db.commit()
    return reservation_as_dict(reservation, space)
