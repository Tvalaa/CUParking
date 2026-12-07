"""Use one user account type and store verification code attempt counts.

Revision ID: 0003_email_code_single_user
Revises: 0002_authentication
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_email_code_single_user"
down_revision = "0002_authentication"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_column("users", "role")
    op.add_column(
        "email_verification_tokens",
        sa.Column("attempts", sa.Integer(), server_default="0", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("email_verification_tokens", "attempts")
    op.add_column(
        "users",
        sa.Column("role", sa.String(length=32), server_default="student", nullable=False),
    )
