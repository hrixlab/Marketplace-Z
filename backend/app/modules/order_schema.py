from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field


class OrderItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)


class OrderCreate(BaseModel):
    items: list[OrderItemCreate] = Field(min_length=1)
    shipping_address: str = Field(min_length=10)


class OrderItemResponse(BaseModel):
    id: int
    product_id: int | None
    product_name: str
    quantity: int
    unit_price: Decimal

    model_config = ConfigDict(from_attributes=True)


class OrderResponse(BaseModel):
    id: int
    customer_id: int
    vendor_id: int
    total_amount: Decimal
    discount_amount: Decimal = Decimal("0.00")
    shipping_address: str
    status: str
    payment_status: str
    created_at: datetime
    items: list[OrderItemResponse] = []

    model_config = ConfigDict(from_attributes=True)


class OrderStatusUpdate(BaseModel):
    status: str


class AdminOrderStatusOverride(BaseModel):
    status: str = Field(
        pattern="^(placed|confirmed|processing|shipped|delivered|cancelled)$"
    )
    reason: str = Field(
        min_length=10,
        max_length=1000,
    )
