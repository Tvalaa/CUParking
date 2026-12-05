"""Create the initial migration tracking baseline.

Revision ID: 0001_initial
Revises:
"""

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Application tables are added in their corresponding implementation phases.
    pass


def downgrade() -> None:
    pass
