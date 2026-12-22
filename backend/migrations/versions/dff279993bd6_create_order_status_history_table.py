"""create order status history table

Revision ID: dff279993bd6
Revises: 5bd0f2975213
Create Date: 2026-12-13 15:58:33.519742

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'dff279993bd6'
down_revision: Union[str, Sequence[str], None] = '5bd0f2975213'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
