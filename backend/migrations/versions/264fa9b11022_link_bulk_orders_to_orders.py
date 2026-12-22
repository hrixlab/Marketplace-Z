"""link bulk orders to orders

Revision ID: 264fa9b11022
Revises: 928bedc6e4d0
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "264fa9b11022"
down_revision: Union[str, Sequence[str], None] = "928bedc6e4d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "bulk_orders",
        sa.Column("order_id", sa.Integer(), nullable=True),
    )

    op.create_unique_constraint(
        "uq_bulk_orders_order_id",
        "bulk_orders",
        ["order_id"],
    )

    op.create_foreign_key(
        "fk_bulk_orders_order_id_orders",
        "bulk_orders",
        "orders",
        ["order_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_bulk_orders_order_id_orders",
        "bulk_orders",
        type_="foreignkey",
    )

    op.drop_constraint(
        "uq_bulk_orders_order_id",
        "bulk_orders",
        type_="unique",
    )

    op.drop_column("bulk_orders", "order_id")