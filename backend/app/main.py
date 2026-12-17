import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine
from .routers import regions, spots, stats


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)  # 首次启动自动建表
    yield


app = FastAPI(title="爱玩 aiwan API", version="0.1.0", lifespan=lifespan)

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5273").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

app.include_router(regions.router)
app.include_router(spots.router)
app.include_router(stats.router)


@app.get("/api/health", tags=["系统"], summary="健康检查")
def health():
    return {"status": "ok"}
