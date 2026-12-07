"""Persist the initial parking layout and each space's current state."""

from alembic import op
import sqlalchemy as sa


revision = "0004_parking_spaces"
down_revision = "0003_email_code_single_user"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "parking_spaces",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("number", sa.Integer(), nullable=False, unique=True),
        sa.Column("category", sa.String(length=24), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="available", nullable=False),
        sa.Column("row_number", sa.Integer(), nullable=False),
        sa.Column("column_number", sa.Integer(), nullable=False),
        sa.Column("estimated_available_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("category IN ('standard', 'vip', 'accessible', 'staff')", name="ck_parking_spaces_category"),
        sa.CheckConstraint("status IN ('available', 'reserved', 'occupied', 'unavailable')", name="ck_parking_spaces_status"),
        sa.CheckConstraint("row_number BETWEEN 1 AND 5", name="ck_parking_spaces_row"),
        sa.CheckConstraint("column_number BETWEEN 1 AND 5", name="ck_parking_spaces_column"),
        sa.UniqueConstraint("row_number", "column_number", name="uq_parking_spaces_position"),
    )

    categories = ["standard"] * 15 + ["vip"] * 4 + ["accessible"] * 3 + ["staff"] * 3
    statuses = [
        "available", "occupied", "available", "reserved", "available",
        "occupied", "available", "available", "unavailable", "available",
        "reserved", "available", "occupied", "available", "available",
        "available", "occupied", "available", "reserved", "available",
        "available", "occupied", "available", "available", "available",
    ]
    parking_spaces = sa.table(
        "parking_spaces",
        sa.column("number", sa.Integer()),
        sa.column("category", sa.String()),
        sa.column("status", sa.String()),
        sa.column("row_number", sa.Integer()),
        sa.column("column_number", sa.Integer()),
    )
    op.bulk_insert(
        parking_spaces,
        [
            {
                "number": number,
                "category": categories[number - 1],
                "status": statuses[number - 1],
                "row_number": (number - 1) // 5 + 1,
                "column_number": (number - 1) % 5 + 1,
            }
            for number in range(1, 26)
        ],
    )


def downgrade() -> None:
    op.drop_table("parking_spaces")
