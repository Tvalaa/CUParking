from fastapi import FastAPI

from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.api.parking import router as parking_router

app = FastAPI(title="Caucasus University Parking API", version="0.1.0")
app.include_router(health_router)
app.include_router(auth_router)
app.include_router(parking_router)
