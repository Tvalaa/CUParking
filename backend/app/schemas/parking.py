from datetime import datetime
from typing import Literal

from pydantic import BaseModel


SpaceCategory = Literal["standard", "vip", "accessible", "staff"]
SpaceStatus = Literal["available", "reserved", "occupied", "unavailable"]


class ParkingSpaceView(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    number: int
    category: SpaceCategory
    status: SpaceStatus
    row_number: int
    column_number: int
    estimated_available_at: datetime | None
    updated_at: datetime


class ParkingSpaceCounts(BaseModel):
    available: int
    occupied: int
    reserved: int
    unavailable: int


class ParkingSpaceList(BaseModel):
    spaces: list[ParkingSpaceView]
    counts: ParkingSpaceCounts
    tariffs: "ParkingTariffView"
    source: Literal["demo"]


class ParkingTariffView(BaseModel):
    standard_hourly_gel: float
    vip_hourly_gel: float
    peak_start_hour: int
    peak_end_hour: int
    peak_multiplier: float
