
import logging

from telegram import Bot

from app.core.config import settings

logger = logging.getLogger(__name__)


async def send_telegram_notification(
    telegram_user_id: int,
    message: str,
):
    token = settings.telegram_bot_token

    if not token:
        logger.warning("Telegram notification skipped: missing bot token.")
        return

    try:
        async with Bot(token=token) as bot:
            await bot.send_message(
                chat_id=telegram_user_id,
                text=message,
            )

    except Exception:
        logger.exception(
            "Failed to send Telegram notification to user ID %s",
            telegram_user_id,
        )
