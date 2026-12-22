
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    status,
)

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import (
    get_current_user,
    require_approved_vendor,
    require_roles,
)

from app.core.roles import UserRole

from app.modules.user import User
from app.modules.product import Product
from app.modules.order import Order
from app.modules.order_item import OrderItem
from app.modules.order_schema import (
    OrderCreate,
    OrderResponse,
    OrderStatusUpdate,
    AdminOrderStatusOverride,
)

from app.modules.order_status_history import OrderStatusHistory
from app.modules.telegram_account import TelegramAccount

from app.services.telegram_notification_service import (
    send_telegram_notification,
)


router = APIRouter()


# --------------------------------------------------
# TELEGRAM NOTIFICATION HELPER
# --------------------------------------------------

def queue_customer_telegram_notification(
    background_tasks: BackgroundTasks,
    db: Session,
    customer_id: int,
    message: str,
):
    try:
        telegram_account = db.scalar(
            select(TelegramAccount).where(
                TelegramAccount.user_id == customer_id
            )
        )

        if telegram_account:
            background_tasks.add_task(
                send_telegram_notification,
                telegram_account.telegram_user_id,
                message,
            )

    except Exception:
        import logging

        logging.getLogger(__name__).exception(
            "Failed to queue Telegram notification for customer %s",
            customer_id,
        )


# --------------------------------------------------
# CUSTOMER: PLACE ORDER
# --------------------------------------------------

@router.post(
    "/",
    response_model=OrderResponse,
    status_code=status.HTTP_201_CREATED,
)
def place_order(
    order_data: OrderCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=403,
            detail="Only customers can place orders",
        )

    product_ids = [item.product_id for item in order_data.items]

    if len(product_ids) != len(set(product_ids)):
        raise HTTPException(
            status_code=400,
            detail="Duplicate products are not allowed",
        )

    products = []

    for item in order_data.items:
        if item.quantity > 10:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Orders above 10 units of the same product "
                    "must be submitted as a bulk request for vendor approval."
                ),
            )

        product = db.scalar(
            select(Product).where(Product.id == item.product_id)
        )

        if not product or product.status != "active":
            raise HTTPException(
                status_code=404,
                detail=f"Product {item.product_id} is unavailable",
            )

        if product.purchase_mode not in ("direct", "both"):
            raise HTTPException(
                status_code=400,
                detail=f"{product.name} is not available for direct purchase",
            )

        if product.price is None:
            raise HTTPException(
                status_code=400,
                detail=f"{product.name} has no listed price",
            )

        if product.stock_quantity < item.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for {product.name}",
            )

        products.append((product, item.quantity))

    vendor_ids = {
        product.vendor_id for product, _ in products
    }

    if len(vendor_ids) != 1:
        raise HTTPException(
            status_code=400,
            detail=(
                "Please place separate orders for products "
                "from different vendors"
            ),
        )

    total = sum(
        (
            Decimal(str(product.price)) * quantity
            for product, quantity in products
        ),
        Decimal("0.00"),
    )

    new_order = Order(
        customer_id=current_user.id,
        vendor_id=products[0][0].vendor_id,
        total_amount=total,
        shipping_address=order_data.shipping_address,
        status="placed",
        payment_status="pending",
    )

    try:
        db.add(new_order)
        db.flush()

        for product, quantity in products:
            db.add(
                OrderItem(
                    order_id=new_order.id,
                    product_id=product.id,
                    product_name=product.name,
                    quantity=quantity,
                    unit_price=product.price,
                )
            )

            product.stock_quantity -= quantity

        db.commit()
        db.refresh(new_order)

    except Exception:
        db.rollback()
        raise

    queue_customer_telegram_notification(
        background_tasks=background_tasks,
        db=db,
        customer_id=current_user.id,
        message=(
            "🛍️ New Order Placed!\n\n"
            f"Order ID: #{new_order.id}\n"
            f"Total: ₹{new_order.total_amount}\n"
            f"Status: {new_order.status}\n\n"
            "Thank you for shopping with Marketplace-Z!"
        ),
    )

    return new_order


# --------------------------------------------------
# CUSTOMER: VIEW OWN ORDERS
# --------------------------------------------------

@router.get("/mine", response_model=list[OrderResponse])
def get_my_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=403,
            detail="Customer access only",
        )

    return db.scalars(
        select(Order)
        .where(Order.customer_id == current_user.id)
        .order_by(Order.created_at.desc())
    ).all()


# --------------------------------------------------
# VENDOR: VIEW ORDERS
# --------------------------------------------------

@router.get("/vendor", response_model=list[OrderResponse])
def get_vendor_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    return db.scalars(
        select(Order)
        .where(Order.vendor_id == current_user.id)
        .order_by(Order.created_at.desc())
    ).all()


# --------------------------------------------------
# VENDOR: ANALYTICS DASHBOARD
# --------------------------------------------------

@router.get("/vendor/analytics")
def get_vendor_analytics(
    period: int = Query(
        default=30,
        description="Analytics period in days: 7, 30, or 90",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    if period not in (7, 30, 90):
        raise HTTPException(
            status_code=400,
            detail="Period must be 7, 30, or 90 days",
        )

    start_date = (
        datetime.now(timezone.utc) - timedelta(days=period)
    )

    vendor_id = current_user.id

    # ----------------------------------------------
    # 1. TOTAL ORDERS AND ORDER VALUE
    # ----------------------------------------------

    stats = db.execute(
        select(
            func.count(Order.id),
            func.coalesce(
                func.sum(
                    case(
                        (
                            Order.status != "cancelled",
                            Order.total_amount,
                        ),
                        else_=Decimal("0.00"),
                    )
                ),
                Decimal("0.00"),
            ),
        ).where(
            Order.vendor_id == vendor_id,
            Order.created_at >= start_date,
        )
    ).one()

    total_orders = stats[0] or 0
    total_order_value = stats[1] or Decimal("0.00")

    # ----------------------------------------------
    # 2. UNITS SOLD
    # Excludes cancelled orders
    # ----------------------------------------------

    units_sold = db.scalar(
        select(
            func.coalesce(
                func.sum(OrderItem.quantity),
                0,
            )
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(
            Order.vendor_id == vendor_id,
            Order.created_at >= start_date,
            Order.status != "cancelled",
        )
    ) or 0

    # ----------------------------------------------
    # 3. PENDING ORDERS
    # ----------------------------------------------

    pending_orders = db.scalar(
        select(func.count(Order.id)).where(
            Order.vendor_id == vendor_id,
            Order.created_at >= start_date,
            Order.status == "placed",
        )
    ) or 0

    # ----------------------------------------------
    # 4. ORDER STATUS DISTRIBUTION
    # ----------------------------------------------

    status_rows = db.execute(
        select(
            Order.status,
            func.count(Order.id),
        )
        .where(
            Order.vendor_id == vendor_id,
            Order.created_at >= start_date,
        )
        .group_by(Order.status)
    ).all()

    order_statuses = {
        order_status: count
        for order_status, count in status_rows
    }

    # ----------------------------------------------
    # 5. DAILY SALES TREND
    # Excludes cancelled orders
    # ----------------------------------------------

    trend_rows = db.execute(
        select(
            func.date_trunc(
                "day",
                Order.created_at,
            ).label("day"),
            func.coalesce(
                func.sum(Order.total_amount),
                Decimal("0.00"),
            ).label("value"),
        )
        .where(
            Order.vendor_id == vendor_id,
            Order.created_at >= start_date,
            Order.status != "cancelled",
        )
        .group_by("day")
        .order_by("day")
    ).all()

    sales_trend = [
        {
            "date": day.date().isoformat(),
            "value": float(value),
        }
        for day, value in trend_rows
    ]

    # ----------------------------------------------
    # 6. BEST-SELLING PRODUCTS
    # ----------------------------------------------

    best_selling_rows = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_name,
            func.sum(
                OrderItem.quantity
            ).label("units_sold"),
            func.sum(
                OrderItem.quantity * OrderItem.unit_price
            ).label("order_value"),
        )
        .join(
            Order,
            Order.id == OrderItem.order_id,
        )
        .where(
            Order.vendor_id == vendor_id,
            Order.created_at >= start_date,
            Order.status != "cancelled",
        )
        .group_by(
            OrderItem.product_id,
            OrderItem.product_name,
        )
        .order_by(
            func.sum(OrderItem.quantity).desc()
        )
        .limit(5)
    ).all()

    best_selling_products = [
        {
            "product_id": product_id,
            "product_name": product_name,
            "units_sold": units,
            "order_value": float(value),
        }
        for product_id, product_name, units, value
        in best_selling_rows
    ]

    # ----------------------------------------------
    # 7. LOW-STOCK PRODUCTS
    # Threshold: 5 or fewer units
    # ----------------------------------------------

    low_stock_products = db.scalars(
        select(Product)
        .where(
            Product.vendor_id == vendor_id,
            Product.stock_quantity <= 5,
            Product.status == "active",
        )
        .order_by(
            Product.stock_quantity.asc()
        )
    ).all()

    # ----------------------------------------------
    # 8. RESPONSE
    # ----------------------------------------------

    return {
        "period_days": period,
        "total_orders": total_orders,
        "total_order_value": float(total_order_value),
        "units_sold": units_sold,
        "pending_orders": pending_orders,
        "order_statuses": order_statuses,
        "sales_trend": sales_trend,
        "best_selling_products": best_selling_products,
        "low_stock_products": [
            {
                "id": product.id,
                "name": product.name,
                "stock_quantity": product.stock_quantity,
                "price": (
                    float(product.price)
                    if product.price is not None
                    else None
                ),
            }
            for product in low_stock_products
        ],
    }


# --------------------------------------------------
# VENDOR: UPDATE ORDER STATUS
# --------------------------------------------------

@router.patch("/{order_id}/status", response_model=OrderResponse)
def update_order_status(
    order_id: int,
    status_data: OrderStatusUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    allowed_statuses = {
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
    }

    if status_data.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid order status",
        )

    order = db.get(Order, order_id)

    if not order or order.vendor_id != current_user.id:
        raise HTTPException(
            status_code=404,
            detail="Order not found",
        )

    if order.status in {"delivered", "cancelled"}:
        raise HTTPException(
            status_code=400,
            detail="This order can no longer be updated",
        )

    if order.status == status_data.status:
        raise HTTPException(
            status_code=400,
            detail="Order is already in this status",
        )

    previous_status = order.status
    new_status = status_data.status

    try:
        history = OrderStatusHistory(
            order_id=order.id,
            changed_by_user_id=current_user.id,
            previous_status=previous_status,
            new_status=new_status,
            actor_type="vendor",
            reason=None,
        )

        order.status = new_status

        db.add(history)
        db.commit()
        db.refresh(order)

    except Exception:
        db.rollback()
        raise

    queue_customer_telegram_notification(
        background_tasks=background_tasks,
        db=db,
        customer_id=order.customer_id,
        message=(
            "📦 Order Status Updated!\n\n"
            f"Order ID: #{order.id}\n"
            f"Previous Status: {previous_status.title()}\n"
            f"New Status: {new_status.title()}\n\n"
            "Thank you for shopping with Marketplace-Z!"
        ),
    )

    return order


# --------------------------------------------------
# ADMIN: VIEW ALL ORDERS
# --------------------------------------------------

@router.get("/admin", response_model=list[OrderResponse])
def get_all_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    return db.scalars(
        select(Order).order_by(Order.created_at.desc())
    ).all()


# --------------------------------------------------
# ADMIN: OVERRIDE ORDER STATUS
# --------------------------------------------------

@router.patch(
    "/admin/{order_id}/override",
    response_model=OrderResponse,
)
def admin_override_order_status(
    order_id: int,
    override_data: AdminOrderStatusOverride,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    order = db.get(Order, order_id)

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found",
        )

    new_status = override_data.status
    previous_status = order.status

    if new_status == previous_status:
        raise HTTPException(
            status_code=400,
            detail="Order is already in this status",
        )

    terminal_statuses = {"delivered", "cancelled"}

    if previous_status in terminal_statuses:
        raise HTTPException(
            status_code=409,
            detail=(
                "This order is in a terminal state. "
                "Reopening or changing it requires a separate "
                "super-admin procedure."
            ),
        )

    try:
        history = OrderStatusHistory(
            order_id=order.id,
            changed_by_user_id=current_user.id,
            previous_status=previous_status,
            new_status=new_status,
            actor_type="admin",
            reason=override_data.reason,
        )

        order.status = new_status

        db.add(history)
        db.commit()
        db.refresh(order)

    except Exception:
        db.rollback()
        raise

    queue_customer_telegram_notification(
        background_tasks=background_tasks,
        db=db,
        customer_id=order.customer_id,
        message=(
            "🔔 Order Status Updated by Marketplace-Z Admin!\n\n"
            f"Order ID: #{order.id}\n"
            f"Previous Status: {previous_status.title()}\n"
            f"New Status: {new_status.title()}\n"
            f"Reason: {override_data.reason}\n\n"
            "For assistance, contact Marketplace-Z support."
        ),
    )

    return order


# --------------------------------------------------
# ADMIN: VIEW ORDER STATUS HISTORY
# --------------------------------------------------

@router.get("/admin/{order_id}/history")
def get_order_status_history(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    order = db.get(Order, order_id)

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found",
        )

    history = db.scalars(
        select(OrderStatusHistory)
        .where(OrderStatusHistory.order_id == order_id)
        .order_by(OrderStatusHistory.changed_at.desc())
    ).all()

    return history
