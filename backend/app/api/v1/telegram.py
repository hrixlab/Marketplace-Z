
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_roles
from app.core.roles import UserRole
from app.db.session import get_db
from app.modules.telegram_account import TelegramAccount
from app.modules.telegram_link_code import TelegramLinkCode
from app.modules.user import User


router = APIRouter(tags=["Telegram"])


customer_required = require_roles(UserRole.CUSTOMER.value)


@router.post("/link-code")
def generate_link_code(
    db: Session = Depends(get_db),
    current_user: User = Depends(customer_required),
):
    # Check whether this customer already has a linked Telegram account.
    existing_account = (
        db.query(TelegramAccount)
        .filter(TelegramAccount.user_id == current_user.id)
        .first()
    )

    if existing_account:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A Telegram account is already linked. Unlink it first.",
        )

    # Invalidate previous unused codes.
    db.query(TelegramLinkCode).filter(
        TelegramLinkCode.user_id == current_user.id,
        TelegramLinkCode.used_at.is_(None),
    ).delete(synchronize_session=False)

    # Generate a secure, single-use code.
    code = secrets.token_urlsafe(32)
    code_hash = hashlib.sha256(code.encode()).hexdigest()

    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    link_code = TelegramLinkCode(
        user_id=current_user.id,
        code_hash=code_hash,
        expires_at=expires_at,
    )

    db.add(link_code)
    db.commit()

    return {
        "message": "Telegram linking code generated successfully.",
        "code": code,
        "expires_in_minutes": 10,
        "instruction": f"Send /link {code} to the Marketplace-Z Telegram bot.",
    }


@router.get("/status")
def telegram_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(customer_required),
):
    account = (
        db.query(TelegramAccount)
        .filter(TelegramAccount.user_id == current_user.id)
        .first()
    )

    if not account:
        return {
            "linked": False,
            "message": "No Telegram account is linked.",
        }

    return {
        "linked": True,
        "telegram_username": account.telegram_username,
        "linked_at": account.linked_at,
    }


@router.delete("/unlink")
def unlink_telegram(
    db: Session = Depends(get_db),
    current_user: User = Depends(customer_required),
):
    account = (
        db.query(TelegramAccount)
        .filter(TelegramAccount.user_id == current_user.id)
        .first()
    )

    if not account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No Telegram account is currently linked.",
        )

    db.delete(account)

    # Also invalidate any outstanding link codes.
    db.query(TelegramLinkCode).filter(
        TelegramLinkCode.user_id == current_user.id,
        TelegramLinkCode.used_at.is_(None),
    ).delete(synchronize_session=False)

    db.commit()

    return {
        "message": "Telegram account successfully unlinked.",
        "linked": False,
    }
