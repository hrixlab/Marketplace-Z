
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import get_current_user
from app.modules.user import User
from app.services.ai_assistant_service import chat_with_marketplace


router = APIRouter()


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)


class ChatResponse(BaseModel):
    reply: str


@router.post("/chat", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "customer":
        raise HTTPException(
            status_code=403,
            detail="Customer access only",
        )

    try:
        reply = await chat_with_marketplace(
            message=request.message,
            db=db,
            customer_id=current_user.id,
            platform="website",
        )

        return ChatResponse(reply=reply)

    except Exception:
        import logging

        logging.getLogger(__name__).exception(
            "Marketplace AI assistant failed"
        )

        raise HTTPException(
            status_code=503,
            detail="The AI assistant is temporarily unavailable.",
        )
