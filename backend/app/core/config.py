from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Marketplace-Z"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"

    jwt_secret_key: str
    jwt_algorithm: str = "HS256"

    telegram_bot_token: str | None = None

    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"

    database_url: str = (
        "postgresql+psycopg://marketplace:change_me"
        "@localhost:5432/marketplace_z"
    )

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # S3-compatible RustFS object storage
    rustfs_endpoint_url: str = "http://rustfs:9000"
    rustfs_access_key: str
    rustfs_secret_key: str
    rustfs_bucket: str = "marketplace-products"
    rustfs_region: str = "us-east-1"

    # Browser-facing API origin; update this when using a public tunnel/domain.
    public_api_base_url: str = "http://localhost:8000"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
