"""数据库连接：默认使用项目内的 SQLite 文件，可通过 DATABASE_URL 覆盖。"""
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
load_dotenv(ROOT_DIR / ".env")

DEFAULT_DB = BACKEND_DIR / "data" / "aiwan.db"
DATABASE_URL = os.getenv("DATABASE_URL") or f"sqlite:///{DEFAULT_DB}"

if DATABASE_URL.startswith("sqlite:///") and ":memory:" not in DATABASE_URL:
    db_file = Path(DATABASE_URL.replace("sqlite:///", "", 1))
    if not db_file.is_absolute():
        db_file = (ROOT_DIR / db_file).resolve()
        DATABASE_URL = f"sqlite:///{db_file}"
    db_file.parent.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
