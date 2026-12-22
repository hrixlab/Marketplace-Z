
import logging
import hashlib
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from telegram import Update
from telegram.ext import (
    Application,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)
from app.services.ai_assistant_service import chat_with_marketplace
from app.core.config import settings
from app.db.session import SessionLocal

# Register the User table in SQLAlchemy metadata.
from app.modules.user import User

from app.modules.telegram_account import TelegramAccount
from app.modules.telegram_link_code import TelegramLinkCode

logger = logging.getLogger(__name__)
async def start(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
):
    message = (
        "Welcome to Marketplace-Z! 🛍️\n\n"
        "Your local marketplace for furniture, "
        "home decor, construction materials and hardware.\n\n"
        "Use /help to see available commands."
    )

    await update.effective_message.reply_text(message)


async def help_command(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
):
    message = (
        "Marketplace-Z Bot — Help\n\n"
        "/start - Start the bot\n"
        "/help - View available commands\n"
        "/link CODE - Link your Marketplace-Z account\n\n"
        "Generate your linking code from your "
        "Marketplace-Z account dashboard.\n"
        "Codes expire after 10 minutes."
    )

    await update.effective_message.reply_text(message)


def redeem_link_code(
    code: str,
    telegram_user_id: int,
    telegram_username: str | None,
) -> str:
    code_hash = hashlib.sha256(code.encode()).hexdigest()

    try:
        with SessionLocal() as db:
            with db.begin():
                link_code = (
                    db.query(TelegramLinkCode)
                    .filter(
                        TelegramLinkCode.code_hash == code_hash,
                        TelegramLinkCode.used_at.is_(None),
                    )
                    .with_for_update()
                    .first()
                )

                if not link_code:
                    return (
                        "❌ Invalid or already-used linking code."
                    )

                now = datetime.now(timezone.utc)

                if link_code.expires_at <= now:
                    return (
                        "⏰ This linking code has expired. "
                        "Generate a new one from Marketplace-Z."
                    )

                # Check whether this Telegram account
                # is already linked to another user.
                existing_telegram = (
                    db.query(TelegramAccount)
                    .filter(
                        TelegramAccount.telegram_user_id
                        == telegram_user_id
                    )
                    .first()
                )

                if existing_telegram:
                    return (
                        "❌ This Telegram account is already "
                        "linked to a Marketplace-Z account."
                    )

                # Check whether this Marketplace-Z user
                # already has another Telegram account.
                existing_marketplace = (
                    db.query(TelegramAccount)
                    .filter(
                        TelegramAccount.user_id
                        == link_code.user_id
                    )
                    .first()
                )

                if existing_marketplace:
                    return (
                        "❌ Your Marketplace-Z account already "
                        "has a linked Telegram account. "
                        "Unlink it before connecting another."
                    )

                # Mark the code as used and create the link
                # within the same database transaction.
                link_code.used_at = now

                account = TelegramAccount(
                    user_id=link_code.user_id,
                    telegram_user_id=telegram_user_id,
                    telegram_username=telegram_username,
                )

                db.add(account)

        return (
            "✅ Your Telegram account has been successfully "
            "linked to Marketplace-Z!\n\n"
            "You can now use this bot for Marketplace-Z updates."
        )

    except IntegrityError:
        return (
            "❌ This Telegram account or Marketplace-Z account "
            "has already been linked. Please check your "
            "account connection."
        )

    except Exception:
      logger.exception("Telegram account linking failed")
      return (
        "⚠️ Something went wrong while linking your account. "
        "Please try again."
  )


async def link_command(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
):
    message = update.effective_message
    telegram_user = update.effective_user

    if not message or not telegram_user:
        return

    # Account linking must happen in a private chat.
    if update.effective_chat.type != "private":
        await message.reply_text(
            "Please send your linking command in a private "
            "chat with the Marketplace-Z bot."
        )
        return

    if len(context.args) != 1:
        await message.reply_text(
            "Invalid command format.\n\n"
            "Use:\n"
            "/link YOUR_CODE"
        )
        return

    code = context.args[0].strip()

    result = redeem_link_code(
        code=code,
        telegram_user_id=telegram_user.id,
        telegram_username=telegram_user.username,
    )

    await message.reply_text(result)


async def handle_text_message(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
):
    message = update.effective_message
    telegram_user = update.effective_user
    chat = update.effective_chat

    if not message or not telegram_user or not message.text:
        return

    # Keep customer conversations private.
    if chat.type != "private":
        await message.reply_text(
            "Please chat with Marketplace-Z in a private conversation."
        )
        return

    try:
        with SessionLocal() as db:
            account = (
                db.query(TelegramAccount)
                .filter(
                    TelegramAccount.telegram_user_id == telegram_user.id
                )
                .first()
            )

            if not account:
                await message.reply_text(
                    "Your Telegram account isn't linked yet.\n\n"
                    "Log in to Marketplace-Z, generate a linking code, "
                    "and send /link YOUR_CODE here."
                )
                return

            reply = await chat_with_marketplace(
                message=message.text,
                db=db,
                customer_id=account.user_id,
                platform="telegram"
            )

        # Telegram messages have a 4096-character limit.
        for start in range(0, len(reply), 4000):
            await message.reply_text(reply[start:start + 4000])

    except Exception:
        logger.exception("Telegram AI assistant failed")

        await message.reply_text(
            "Sorry, the Marketplace-Z assistant is temporarily "
            "unavailable. Please try again."
        )


def main():
    token = settings.telegram_bot_token

    if not token:
        raise RuntimeError(
            "TELEGRAM_BOT_TOKEN is missing from backend/.env"
        )

    application = (
        Application.builder()
        .token(token)
        .build()
    )

    application.add_handler(
        CommandHandler("start", start)
    )

    application.add_handler(
        CommandHandler("help", help_command)
    )

    application.add_handler(
        CommandHandler("link", link_command)
    )

    application.add_handler(
    MessageHandler(
        filters.TEXT & ~filters.COMMAND,
        handle_text_message,
)
    )

    print("Marketplace-Z Telegram Bot is running...")

    application.run_polling()


if __name__ == "__main__":
    main()
