
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import get_current_user, require_approved_vendor

from app.modules.user import User
from app.modules.product import Product
from app.modules.order import Order
from app.modules.order_item import OrderItem
from app.modules.bulk_order import BulkOrder

from app.modules.bulk_order_schema import (
    BulkOrderCreate,
    BulkOrderDecision,
    BulkOrderCheckout,
    BulkOrderResponse,
)


router = APIRouter()

DISCOUNT_PERCENT = Decimal("5.00")
DISCOUNT_RATE = Decimal("0.05")
CENT = Decimal("0.01")


def calculate_bulk_pricing(
    unit_price: Decimal,
    quantity: int,
) -> tuple[Decimal, Decimal, Decimal, Decimal]:

    subtotal = (unit_price * quantity).quantize(
        CENT, rounding=ROUND_HALF_UP
    )

    discount_amount = (subtotal * DISCOUNT_RATE).quantize(
        CENT, rounding=ROUND_HALF_UP
    )

    total_amount = subtotal - discount_amount

    return subtotal, DISCOUNT_PERCENT, discount_amount, total_amount


@router.post(
    "/",
    response_model=BulkOrderResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_bulk_request(
    request_data: BulkOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=403,
            detail="Only customers can create bulk requests.",
        )

    product = db.execute(
        select(Product)
        .where(Product.id == request_data.product_id)
        .with_for_update()
    ).scalar_one_or_none()

    if not product or product.status != "active":
        raise HTTPException(status_code=404, detail="Product not found.")

    if product.price is None:
        raise HTTPException(
            status_code=400,
            detail="This product is not available for direct purchase.",
        )

    if product.stock_quantity < request_data.quantity:
        raise HTTPException(
            status_code=400,
            detail="Insufficient stock for this bulk request.",
        )

    vendor = db.get(User, product.vendor_id)

    if (
        not vendor
        or vendor.role != "vendor"
        or vendor.vendor_status != "approved"
    ):
        raise HTTPException(
            status_code=400,
            detail="This vendor is not currently approved.",
        )

    unit_price = Decimal(str(product.price))

    subtotal, discount_percent, discount_amount, total_amount = (
        calculate_bulk_pricing(unit_price, request_data.quantity)
    )

    bulk_request = BulkOrder(
        customer_id=current_user.id,
        vendor_id=product.vendor_id,
        product_id=product.id,
        quantity=request_data.quantity,
        unit_price=unit_price,
        subtotal=subtotal,
        discount_percent=discount_percent,
        discount_amount=discount_amount,
        total_amount=total_amount,
        status="pending",
    )

    try:
        db.add(bulk_request)
        db.commit()
        db.refresh(bulk_request)
    except Exception:
        db.rollback()
        raise

    return bulk_request


@router.get(
    "/mine",
    response_model=list[BulkOrderResponse],
)
def get_my_bulk_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=403,
            detail="Only customers can view their bulk requests.",
        )

    return db.scalars(
        select(BulkOrder)
        .where(BulkOrder.customer_id == current_user.id)
        .order_by(BulkOrder.created_at.desc())
    ).all()


@router.get(
    "/vendor",
    response_model=list[BulkOrderResponse],
)
def get_vendor_bulk_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    return db.scalars(
        select(BulkOrder)
        .where(BulkOrder.vendor_id == current_user.id)
        .order_by(BulkOrder.created_at.desc())
    ).all()


@router.patch(
    "/{bulk_order_id}/decision",
    response_model=BulkOrderResponse,
)
def decide_bulk_request(
    bulk_order_id: int,
    decision_data: BulkOrderDecision,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    bulk_request = db.execute(
        select(BulkOrder)
        .where(BulkOrder.id == bulk_order_id)
        .with_for_update()
    ).scalar_one_or_none()

    if not bulk_request:
        raise HTTPException(status_code=404, detail="Bulk request not found.")

    if bulk_request.vendor_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You cannot respond to this bulk request.",
        )

    if bulk_request.status != "pending":
        raise HTTPException(
            status_code=400,
            detail="This bulk request has already been processed.",
        )

    if decision_data.decision == "accepted":
        product = db.execute(
            select(Product)
            .where(Product.id == bulk_request.product_id)
            .with_for_update()
        ).scalar_one_or_none()

        if (
            not product
            or product.status != "active"
            or product.vendor_id != current_user.id
        ):
            raise HTTPException(
                status_code=400,
                detail="The product is no longer available.",
            )

        if product.price is None or Decimal(str(product.price)) != bulk_request.unit_price:
            raise HTTPException(
                status_code=409,
                detail="Product price has changed. A new bulk request is required.",
            )

        if product.stock_quantity < bulk_request.quantity:
            raise HTTPException(
                status_code=409,
                detail="Insufficient stock to accept this request.",
            )

    bulk_request.status = decision_data.decision
    bulk_request.responded_at = datetime.now(timezone.utc)

    try:
        db.commit()
        db.refresh(bulk_request)
    except Exception:
        db.rollback()
        raise

    return bulk_request


@router.post(
    "/{bulk_order_id}/checkout",
    response_model=BulkOrderResponse,
    status_code=status.HTTP_201_CREATED,
)
def checkout_bulk_request(
    bulk_order_id: int,
    checkout_data: BulkOrderCheckout,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=403,
            detail="Only customers can checkout bulk requests.",
        )

    # Lock the request so two simultaneous checkout attempts
    # cannot create two orders from the same request.
    bulk_request = db.execute(
        select(BulkOrder)
        .where(BulkOrder.id == bulk_order_id)
        .with_for_update()
    ).scalar_one_or_none()

    if not bulk_request:
        raise HTTPException(
            status_code=404,
            detail="Bulk request not found.",
        )

    if bulk_request.customer_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You cannot checkout another customer's request.",
        )

    if bulk_request.order_id is not None:
        raise HTTPException(
          status_code=409,
          detail="This bulk request has already been checked out.",
       )

    if bulk_request.status != "accepted":
        raise HTTPException(
          status_code=400,
          detail="Only accepted bulk requests can be checked out.",
       )
    # Lock the product and revalidate its current state.
    product = db.execute(
        select(Product)
        .where(Product.id == bulk_request.product_id)
        .with_for_update()
    ).scalar_one_or_none()

    if (
        not product
        or product.status != "active"
        or product.vendor_id != bulk_request.vendor_id
    ):
        raise HTTPException(
            status_code=409,
            detail="The product is no longer available.",
        )

    if product.price is None or Decimal(str(product.price)) != bulk_request.unit_price:
        raise HTTPException(
            status_code=409,
            detail="Product price has changed. Please submit a new bulk request.",
        )

    if product.stock_quantity < bulk_request.quantity:
        raise HTTPException(
            status_code=409,
            detail="Insufficient stock to complete this order.",
        )

    vendor = db.get(User, bulk_request.vendor_id)

    if (
        not vendor
        or vendor.role != "vendor"
        or vendor.vendor_status != "approved"
    ):
        raise HTTPException(
            status_code=409,
            detail="The vendor is no longer approved.",
        )

    try:
        # The bulk request's total_amount already includes
        # the fixed 5% bulk discount.
        order = Order(
           customer_id=current_user.id,
           vendor_id=bulk_request.vendor_id,
           total_amount=bulk_request.total_amount,
           discount_amount=bulk_request.discount_amount,
           shipping_address=checkout_data.shipping_address,
           status="placed",
           payment_status="pending",
        )
        db.add(order)
        db.flush()

        order_item = OrderItem(
            order_id=order.id,
            product_id=product.id,
            product_name=product.name,
            quantity=bulk_request.quantity,
            unit_price=bulk_request.unit_price,
        )

        db.add(order_item)

        # Stock is deducted only at checkout, not at acceptance.
        product.stock_quantity -= bulk_request.quantity

        # Link the created order to the bulk request.
        bulk_request.order_id = order.id
        bulk_request.status = "completed"

        db.commit()
        db.refresh(bulk_request)

    except Exception:
        db.rollback()
        raise

    return bulk_request
