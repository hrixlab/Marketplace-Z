
from fastapi import APIRouter


from app.api.v1.auth import router as auth_router
from app.api.v1.products import router as products_router

from app.api.v1.categories import router as categories_router
from app.api.v1.orders import router as orders_router
from app.api.v1 import telegram
from app.api.v1 import ai
from app.api.v1 import bulk_orders

router = APIRouter()

# Health check
@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "marketplace-z-api",
        "version": "v1",
    }

# Authentication routes
router.include_router(
    auth_router,
    prefix="/auth",
    tags=["Authentication"],
)
# Product catalogue routes
router.include_router(
    products_router,
    prefix="/products",
    tags=["Products"],
)
router.include_router(
    categories_router,
    prefix="/categories",
    tags=["Categories"],
)
router.include_router(
    orders_router, 
    prefix="/orders", 
    tags=["Orders"]
)
router.include_router(
    telegram.router, 
    prefix="/telegram"
)
router.include_router(
    ai.router,
    prefix="/ai",
    tags=["AI Assistant"],
)
router.include_router(
    bulk_orders.router,
    prefix="/bulk-orders",
    tags=["Bulk Orders"],
)
