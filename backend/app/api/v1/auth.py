
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_roles
from app.core.roles import UserRole
from app.db.session import get_db
from app.modules.user import User
from app.modules.auth_schema import (
    UserRegister,
    UserLogin,
    UserResponse,
    TokenResponse,
)
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
)

router = APIRouter()


# USER REGISTRATION
@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    user_data: UserRegister,
    db: Session = Depends(get_db),
):
    existing_user = db.scalar(
        select(User).where(User.email == user_data.email)
    )

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email is already registered",
        )

    new_user = User(
     email=str(user_data.email),
     full_name=user_data.full_name,
     role=user_data.role,
     hashed_password=hash_password(user_data.password),
     vendor_status=(
        "pending" if user_data.role == "vendor" else "approved"
     ),
    )

    db.add(new_user)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email is already registered",
        )

    db.refresh(new_user)
    return new_user


# USER LOGIN
@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
)
def login_user(
    user_data: UserLogin,
    db: Session = Depends(get_db),
):
    user = db.scalar(
        select(User).where(User.email == user_data.email)
    )

    if not user or not verify_password(
        user_data.password,
        user.hashed_password,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
        )

    access_token = create_access_token(user.id)

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=user,
    )


# CURRENT USER
@router.get("/me", response_model=UserResponse)
def read_current_user(
    current_user: User = Depends(get_current_user),
):
    return current_user


# ADMIN: LIST ALL USERS
@router.get(
    "/admin/users",
    response_model=list[UserResponse],
    summary="Admin: List all registered users",
)
def list_all_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    return db.scalars(
        select(User).order_by(User.id.desc())
    ).all()


# ADMIN TEST
@router.get("/admin-test")
def admin_test(
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    return {
        "message": "Welcome, Admin!",
        "user": current_user.full_name,
        "role": current_user.role,
    }


# CUSTOMER TEST
@router.get("/customer-test")
def customer_test(
    current_user: User = Depends(
        require_roles(UserRole.CUSTOMER.value)
    ),
):
    return {
        "message": "Welcome, Customer!",
        "user": current_user.full_name,
        "role": current_user.role,
    }


# VENDOR TEST
@router.get("/vendor-test")
def vendor_test(
    current_user: User = Depends(
        require_roles(UserRole.VENDOR.value)
    ),
):
    return {
        "message": "Welcome, Vendor!",
        "user": current_user.full_name,
        "role": current_user.role,
    }

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status, Body
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_roles
from app.core.roles import UserRole
from app.db.session import get_db
from app.modules.user import User
from app.modules.auth_schema import (
    UserRegister,
    UserLogin,
    UserResponse,
    TokenResponse,
)
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
)

router = APIRouter()


# USER REGISTRATION
@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    user_data: UserRegister,
    db: Session = Depends(get_db),
):
    existing_user = db.scalar(
        select(User).where(User.email == user_data.email)
    )

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email is already registered",
        )

    new_user = User(
        email=str(user_data.email),
        full_name=user_data.full_name,
        role=user_data.role,
        hashed_password=hash_password(user_data.password),
        vendor_status=(
            "pending" if user_data.role == "vendor" else "approved"
        ),
    )

    db.add(new_user)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email is already registered",
        )

    db.refresh(new_user)
    return new_user


# USER LOGIN
@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
)
def login_user(
    user_data: UserLogin,
    db: Session = Depends(get_db),
):
    user = db.scalar(
        select(User).where(User.email == user_data.email)
    )

    if not user or not verify_password(
        user_data.password,
        user.hashed_password,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
        )

    access_token = create_access_token(user.id)

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=user,
    )


# CURRENT USER
@router.get("/me", response_model=UserResponse)
def read_current_user(
    current_user: User = Depends(get_current_user),
):
    return current_user


# ADMIN: LIST ALL USERS
@router.get(
    "/admin/users",
    response_model=list[UserResponse],
    summary="Admin: List all registered users",
)
def list_all_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    return db.scalars(
        select(User).order_by(User.id.desc())
    ).all()


# ADMIN: LIST VENDOR APPLICATIONS
@router.get(
    "/admin/vendors",
    response_model=list[UserResponse],
    summary="Admin: List vendor applications",
)
def list_vendor_applications(
    vendor_status: Literal["pending", "approved", "rejected"] | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    query = select(User).where(
        User.role == UserRole.VENDOR.value
    )

    if vendor_status is not None:
        query = query.where(User.vendor_status == vendor_status)

    return db.scalars(
        query.order_by(User.id.desc())
    ).all()


# ADMIN: APPROVE OR REJECT VENDOR
@router.patch(
    "/admin/vendors/{vendor_id}/status",
    response_model=UserResponse,
    summary="Admin: Approve or reject a vendor",
)
def update_vendor_status(
    vendor_id: int,
    approval_status: Literal["approved", "rejected"] = Body(
        ...,
        embed=True,
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    vendor = db.get(User, vendor_id)

    if not vendor or vendor.role != UserRole.VENDOR.value:
        raise HTTPException(
            status_code=404,
            detail="Vendor not found",
        )

    vendor.vendor_status = approval_status

    db.commit()
    db.refresh(vendor)

    return vendor


# ADMIN TEST
@router.get("/admin-test")
def admin_test(
    current_user: User = Depends(
        require_roles(UserRole.ADMIN.value)
    ),
):
    return {
        "message": "Welcome, Admin!",
        "user": current_user.full_name,
        "role": current_user.role,
    }


# CUSTOMER TEST
@router.get("/customer-test")
def customer_test(
    current_user: User = Depends(
        require_roles(UserRole.CUSTOMER.value)
    ),
):
    return {
        "message": "Welcome, Customer!",
        "user": current_user.full_name,
        "role": current_user.role,
    }


# VENDOR TEST
@router.get("/vendor-test")
def vendor_test(
    current_user: User = Depends(
        require_roles(UserRole.VENDOR.value)
    ),
):
    return {
        "message": "Welcome, Vendor!",
        "user": current_user.full_name,
        "role": current_user.role,
    }
