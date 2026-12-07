from datetime import datetime

from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ParkingSpace(Base):
    __tablename__ = "parking_spaces"
    __table_args__ = (
        CheckConstraint("category IN ('standard', 'vip', 'accessible', 'staff')", name="ck_parking_spaces_category"),
        CheckConstraint("status IN ('available', 'reserved', 'occupied', 'unavailable')", name="ck_parking_spaces_status"),
        CheckConstraint("row_number BETWEEN 1 AND 5", name="ck_parking_spaces_row"),
        CheckConstraint("column_number BETWEEN 1 AND 5", name="ck_parking_spaces_column"),
        UniqueConstraint("row_number", "column_number", name="uq_parking_spaces_position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="available", server_default="available")
    row_number: Mapped[int] = mapped_column(Integer, nullable=False)
    column_number: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_available_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class ParkingReservation(Base):
    __tablename__ = "parking_reservations"
    __table_args__ = (
        CheckConstraint("status IN ('reserved', 'occupied', 'completed', 'cancelled', 'expired')", name="ck_parking_reservations_status"),
        CheckConstraint("end_at > start_at", name="ck_parking_reservations_order"),
        CheckConstraint("arrival_relation IS NULL OR arrival_relation IN ('early', 'on_time', 'late')", name="ck_parking_reservations_arrival_relation"),
        Index("ix_parking_reservations_space_time", "space_id", "start_at", "end_at"),
        Index("ix_parking_reservations_user_status", "user_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    space_id: Mapped[int] = mapped_column(ForeignKey("parking_spaces.id", ondelete="RESTRICT"), nullable=False)
    vehicle_plate: Mapped[str] = mapped_column(String(24), nullable=False)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="reserved", server_default="reserved")
    estimated_price_gel: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    arrived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    arrival_relation: Mapped[str | None] = mapped_column(String(16))
    departed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    actual_duration_minutes: Mapped[int | None] = mapped_column(Integer)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    refund_amount_gel: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
