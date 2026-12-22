from decimal import Decimal

from sqlalchemy import (
    String,
    Text,
    ForeignKey,
    Numeric,
    Integer,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Product(Base):
    __tablename__ = "products"

    __table_args__ = (
        CheckConstraint("price IS NULL OR price >= 0", name="check_product_price"),
        CheckConstraint("stock_quantity >= 0", name="check_product_stock"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    vendor_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    category_id: Mapped[int] = mapped_column(
        ForeignKey("categories.id"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    image_url: Mapped[str | None] = mapped_column(
    String(500),
    nullable=True,
)
    

    price: Mapped[Decimal | None] = mapped_column(
        Numeric(12, 2),
        nullable=True,
    )

    stock_quantity: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    purchase_mode: Mapped[str] = mapped_column(
        String(20),
        default="direct",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="draft",
        nullable=False,
    )
