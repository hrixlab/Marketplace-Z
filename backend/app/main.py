
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.v1.router import router as v1_router

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Marketplace-Z multi-vendor marketplace API",
)

# CORS configuration
origins = settings.cors_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "project": settings.app_name,
        "message": "Marketplace-Z backend is running",
    }


app.include_router(v1_router, prefix=settings.api_v1_prefix)
