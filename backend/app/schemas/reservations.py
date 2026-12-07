from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel


class ReservationRequest(BaseModel):
    space_id: int
    start_at: datetime
    end_at: datetime


class ReservationQuote(BaseModel):
    duration_minutes: int
    estimated_price_gel: Decimal
    standard_rate_gel: Decimal
    vip_rate_gel: Decimal
    peak_multiplier: Decimal
    peak_period: str
    note: str


class ReservationView(BaseModel):
    id: int
    space_id: int
    space_number: int
    vehicle_plate: str
    start_at: datetime
    end_at: datetime
    status: Literal["reserved", "occupied", "completed", "cancelled", "expired"]
    estimated_price_gel: Decimal
    arrived_at: datetime | None
    arrival_relation: Literal["early", "on_time", "late"] | None
    departed_at: datetime | None
    actual_duration_minutes: int | None
    refund_amount_gel: Decimal | None
    created_at: datetime


class ScheduleBlock(BaseModel):
    id: int
    space_id: int
    space_number: int
    category: Literal["standard", "vip", "accessible", "staff"]
    start_at: datetime
    end_at: datetime
    arrived_at: datetime | None
    departed_at: datetime | None
    arrival_relation: Literal["early", "on_time", "late"] | None
    status: Literal["reserved", "occupied", "completed"]
    is_mine: bool
