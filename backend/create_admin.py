
from getpass import getpass

from sqlalchemy import select

from app.db.session import SessionLocal
from app.modules.user import User
from app.core.security import hash_password


def create_or_reset_admin():
    db = SessionLocal()

    try:
        existing_admin = db.scalar(
            select(User).where(User.role == "admin")
        )

        if existing_admin:
            print("Existing admin found.")
            email = input("Enter existing admin email: ").strip().lower()

            admin = db.scalar(
                select(User).where(
                    User.email == email,
                    User.role == "admin"
                )
            )

            if not admin:
                print("No admin account found with this email.")
                return

            print(f"Resetting password for: {admin.email}")

        else:
            print("No admin exists. Creating first admin.")

            email = input("Admin email: ").strip().lower()
            full_name = input("Admin full name: ").strip()

            if not email or not full_name:
                print("Email and name are required.")
                return

            existing_user = db.scalar(
                select(User).where(User.email == email)
            )

            if existing_user:
                print("This email already belongs to another account.")
                return

            admin = User(
                email=email,
                full_name=full_name,
                role="admin",
                hashed_password=""
            )
            db.add(admin)

        password = getpass("New admin password: ")
        confirm_password = getpass("Confirm password: ")

        if len(password) < 8 or len(password) > 128:
            print("Password must be between 8 and 128 characters.")
            return

        if password != confirm_password:
            print("Passwords do not match.")
            return

        admin.hashed_password = hash_password(password)

        db.commit()
        db.refresh(admin)

        print("\nAdmin credentials updated successfully!")
        print(f"Admin ID: {admin.id}")
        print(f"Admin Email: {admin.email}")
        print(f"Admin Role: {admin.role}")

    except Exception as error:
        db.rollback()
        print(f"Error: {error}")

    finally:
        db.close()


if __name__ == "__main__":
    create_or_reset_admin()
