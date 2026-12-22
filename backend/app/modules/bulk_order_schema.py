
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class BulkOrderCreate(BaseModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(gt=10)


class BulkOrderDecision(BaseModel):
    decision: str = Field(
        pattern="^(accepted|rejected)$"
    )


class BulkOrderResponse(BaseModel):
    id: int
    customer_id: int
    vendor_id: int
    product_id: int
    order_id: int | None = None

    quantity: int

    unit_price: Decimal
    subtotal: Decimal

    discount_percent: Decimal
    discount_amount: Decimal
    total_amount: Decimal

    status: str

    created_at: datetime
    responded_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
    
class BulkOrderCheckout(BaseModel):
    shipping_address: str = Field(min_length=10)
