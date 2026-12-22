
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import require_approved_vendor
from app.modules.user import User
from app.modules.category import Category
from app.modules.product import Product
from app.modules.product_schema import ProductCreate, ProductUpdate, ProductResponse


router = APIRouter()


@router.post(
    "/",
    response_model=ProductResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_product(
    product_data: ProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    category = db.get(Category, product_data.category_id)

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )

    new_product = Product(
        vendor_id=current_user.id,
        category_id=product_data.category_id,
        name=product_data.name,
        description=product_data.description,
        image_url=product_data.image_url,
        price=product_data.price,
        stock_quantity=product_data.stock_quantity,
        purchase_mode=product_data.purchase_mode,
        status="draft",
    )

    db.add(new_product)
    db.commit()
    db.refresh(new_product)

    return new_product


@router.get(
    "/",
    response_model=list[ProductResponse],
)
def list_products(
    db: Session = Depends(get_db),
):
    products = (
        db.query(Product)
        .filter(Product.status == "active")
        .all()
    )

    return products


@router.put("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    product_data: ProductUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    product = db.get(Product, product_id)

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    if product.vendor_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own products",
        )

    updates = product_data.model_dump(exclude_unset=True)

    required_fields = [
        "name",
        "category_id",
        "stock_quantity",
        "purchase_mode",
        "status",
    ]

    for field in required_fields:
        if field in updates and updates[field] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be null",
            )

    if "category_id" in updates:
        category = db.get(Category, updates["category_id"])

        if not category:
            raise HTTPException(
                status_code=404,
                detail="Category not found",
            )

    new_price = updates.get("price", product.price)
    new_mode = updates.get("purchase_mode", product.purchase_mode)

    if new_mode in ("direct", "both") and new_price is None:
        raise HTTPException(
            status_code=422,
            detail="Price is required for direct purchase or both modes",
        )

    for field, value in updates.items():
        setattr(product, field, value)

    db.commit()
    db.refresh(product)

    return product


@router.delete(
    "/{product_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    product = db.get(Product, product_id)

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    if product.vendor_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own products",
        )

    db.delete(product)
    db.commit()

    return None


@router.get(
    "/mine",
    response_model=list[ProductResponse],
)
def get_my_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_approved_vendor),
):
    products = (
        db.query(Product)
        .filter(Product.vendor_id == current_user.id)
        .all()
    )

    return products


@router.get(
    "/{product_id}",
    response_model=ProductResponse,
)
def get_product(
    product_id: int,
    db: Session = Depends(get_db),
):
    product = db.get(Product, product_id)

    if not product or product.status != "active":
        raise HTTPException(
            status_code=404,
            detail="Product not found",
        )

    return product
