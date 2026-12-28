from io import BytesIO
from uuid import uuid4

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.config import settings
from app.core.dependencies import require_approved_vendor
from app.modules.user import User
from app.modules.category import Category
from app.modules.product import Product
from app.modules.product_schema import ProductCreate, ProductUpdate, ProductResponse


router = APIRouter()

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5 MB


def get_storage_client():
    return boto3.client(
        "s3",
        endpoint_url=settings.rustfs_endpoint_url,
        aws_access_key_id=settings.rustfs_access_key,
        aws_secret_access_key=settings.rustfs_secret_key,
        region_name=settings.rustfs_region,
        config=BotoConfig(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
        ),
    )


@router.post("/upload-image", tags=["Product Images"])
async def upload_product_image(
    file: UploadFile = File(...),
    current_user: User = Depends(require_approved_vendor),
):
    content_type = (file.content_type or "").lower()
    extension = ALLOWED_IMAGE_TYPES.get(content_type)

    if not extension:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported image type. Use JPEG, PNG, WEBP, or GIF.",
        )

    contents = await file.read()
    await file.close()

    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded file is empty.",
        )

    if len(contents) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image must be 5 MB or smaller.",
        )

    object_key = f"vendors/{current_user.id}/{uuid4().hex}{extension}"

    try:
        client = get_storage_client()
        client.put_object(
            Bucket=settings.rustfs_bucket,
            Key=object_key,
            Body=BytesIO(contents),
            ContentType=content_type,
        )
    except (BotoCoreError, ClientError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Image storage is temporarily unavailable.",
        ) from exc

    image_url = (
        f"{settings.public_api_base_url.rstrip('/')}"
        f"{settings.api_v1_prefix}/products/images/{object_key}"
    )
    return {"image_url": image_url}


@router.get("/images/{object_key:path}", include_in_schema=False)
def get_product_image(object_key: str):
    # Product images are intentionally readable through this endpoint.
    # The RustFS bucket itself remains private.
    if not object_key or object_key.startswith("/") or ".." in object_key.split("/"):
        raise HTTPException(status_code=404, detail="Image not found")

    try:
        result = get_storage_client().get_object(
            Bucket=settings.rustfs_bucket,
            Key=object_key,
        )
        body = result["Body"].read()
        content_type = result.get("ContentType", "application/octet-stream")
    except (BotoCoreError, ClientError) as exc:
        raise HTTPException(status_code=404, detail="Image not found") from exc

    return Response(
        content=body,
        media_type=content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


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
