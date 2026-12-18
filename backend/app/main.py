import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import engine
from .routers import auth, footprints, hsr, merges, regions, spots, stats, users
from .seed import init_db_and_seed


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db_and_seed(engine)
    yield


app = FastAPI(title="爱玩 aiwan API", version="0.2.0", lifespan=lifespan)

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5273").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(merges.router)
app.include_router(footprints.router)
app.include_router(regions.router)
app.include_router(spots.router)
app.include_router(stats.router)
app.include_router(hsr.router)


@app.get("/api/health", tags=["系统"], summary="健康检查")
def health():
    return {"status": "ok"}
