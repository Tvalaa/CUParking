"""Add editable user profiles and same-day parking reservations/movements."""

from alembic import op
import sqlalchemy as sa


revision = "0005_profile_reservations"
down_revision = "0004_parking_spaces"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("first_name", sa.String(length=80), nullable=True))
    op.add_column("users", sa.Column("last_name", sa.String(length=80), nullable=True))
    op.add_column("users", sa.Column("card_number", sa.String(length=64), nullable=True))
    op.add_column("users", sa.Column("vehicle_plate", sa.String(length=24), nullable=True))
    op.create_index("uq_users_vehicle_plate", "users", ["vehicle_plate"], unique=True)
    op.create_table(
        "parking_reservations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("space_id", sa.Integer(), sa.ForeignKey("parking_spaces.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("vehicle_plate", sa.String(length=24), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="reserved", nullable=False),
        sa.Column("estimated_price_gel", sa.Numeric(10, 2), nullable=False),
        sa.Column("arrived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("arrival_relation", sa.String(length=16), nullable=True),
        sa.Column("departed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("actual_duration_minutes", sa.Integer(), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("refund_amount_gel", sa.Numeric(10, 2), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('reserved', 'occupied', 'completed', 'cancelled', 'expired')", name="ck_parking_reservations_status"),
        sa.CheckConstraint("end_at > start_at", name="ck_parking_reservations_order"),
        sa.CheckConstraint("arrival_relation IS NULL OR arrival_relation IN ('early', 'on_time', 'late')", name="ck_parking_reservations_arrival_relation"),
    )
    op.create_index("ix_parking_reservations_space_time", "parking_reservations", ["space_id", "start_at", "end_at"])
    op.create_index("ix_parking_reservations_user_status", "parking_reservations", ["user_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_parking_reservations_user_status", table_name="parking_reservations")
    op.drop_index("ix_parking_reservations_space_time", table_name="parking_reservations")
    op.drop_table("parking_reservations")
    op.drop_index("uq_users_vehicle_plate", table_name="users")
    op.drop_column("users", "vehicle_plate")
    op.drop_column("users", "card_number")
    op.drop_column("users", "last_name")
    op.drop_column("users", "first_name")
