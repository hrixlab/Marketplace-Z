
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ProductCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str | None = None
    image_url: str | None = None
    category_id: int
    price: Decimal | None = Field(default=None, ge=0)
    stock_quantity: int = Field(default=0, ge=0)

    purchase_mode: Literal["direct", "quote", "both"] = "direct"

    @model_validator(mode="after")
    def validate_price(self):
        if self.purchase_mode in ("direct", "both") and self.price is None:
            raise ValueError("Price is required for direct purchase or both modes")
        return self


class ProductResponse(BaseModel):
    id: int
    vendor_id: int
    category_id: int
    name: str
    description: str | None
    image_url: str | None = None
    price: Decimal | None
    stock_quantity: int
    purchase_mode: str
    status: str

    model_config = ConfigDict(from_attributes=True)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    image_url: str | None = None
    category_id: int | None = None
    price: Decimal | None = Field(default=None, ge=0)
    stock_quantity: int | None = Field(default=None, ge=0)

    purchase_mode: Literal["direct", "quote", "both"] | None = None
    status: Literal["draft", "active", "inactive"] | None = None

    @model_validator(mode="after")
    def validate_price(self):
        mode = self.purchase_mode

        if mode is None:
            mode = "direct" if self.price is not None else None

        if mode in ("direct", "both") and self.price is None:
            raise ValueError(
                "Price is required when purchase mode is direct or both"
            )

        return self
