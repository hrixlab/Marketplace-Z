
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


# Import models so Alembic can detect their tables.
from app.modules.ai_conversation import AIConversation  # noqa: E402
