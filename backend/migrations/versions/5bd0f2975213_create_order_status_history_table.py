"""create order status history table

Revision ID: 5bd0f2975213
Revises: 0a4d744d143a
Create Date: 2026-12-13 15:35:15.715792

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5bd0f2975213'
down_revision: Union[str, Sequence[str], None] = '0a4d744d143a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None



def upgrade() -> None:
    op.create_table(
        "order_status_history",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("order_id", sa.Integer(), nullable=False),
        sa.Column("changed_by_user_id", sa.Integer(), nullable=False),
        sa.Column("previous_status", sa.String(length=30), nullable=False),
        sa.Column("new_status", sa.String(length=30), nullable=False),
        sa.Column("actor_type", sa.String(length=20), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column(
            "changed_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["changed_by_user_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_order_status_history_id",
        "order_status_history",
        ["id"],
        unique=False,
    )

    op.create_index(
        "ix_order_status_history_order_id",
        "order_status_history",
        ["order_id"],
        unique=False,
    )

    op.create_index(
        "ix_order_status_history_changed_by_user_id",
        "order_status_history",
        ["changed_by_user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_order_status_history_changed_by_user_id",
        table_name="order_status_history",
    )
    op.drop_index(
        "ix_order_status_history_order_id",
        table_name="order_status_history",
    )
    op.drop_index(
        "ix_order_status_history_id",
        table_name="order_status_history",
    )
    op.drop_table("order_status_history")
