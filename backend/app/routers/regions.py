from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Region
from ..schemas import Level, Mode, RegionCreate, RegionOut, RegionUpdate

router = APIRouter(prefix="/api/regions", tags=["区域（城市 / 区县）"])


@router.get("", response_model=list[RegionOut], summary="列出已点亮的区域")
def list_regions(
    mode: Mode | None = None,
    level: Level | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(Region).order_by(Region.created_at.desc(), Region.id.desc())
    if mode:
        stmt = stmt.where(Region.mode == mode)
    if level:
        stmt = stmt.where(Region.level == level)
    return db.scalars(stmt).all()


@router.post("", response_model=RegionOut, status_code=201, summary="点亮区域（已存在则更新模式）")
def create_region(body: RegionCreate, response: Response, db: Session = Depends(get_db)):
    region = db.scalar(select(Region).where(Region.adcode == body.adcode))
    if region:
        # 幂等：同一个行政区只保留一条记录，重复点亮视为切换模式
        region.mode = body.mode
        response.status_code = 200
    else:
        region = Region(**body.model_dump())
        db.add(region)
    db.commit()
    db.refresh(region)
    return region


@router.get("/{adcode}", response_model=RegionOut, summary="查询单个区域")
def get_region(adcode: str, db: Session = Depends(get_db)):
    region = db.scalar(select(Region).where(Region.adcode == adcode))
    if not region:
        raise HTTPException(404, "该区域尚未点亮")
    return region


@router.patch("/{adcode}", response_model=RegionOut, summary="切换区域模式")
def update_region(adcode: str, body: RegionUpdate, db: Session = Depends(get_db)):
    region = db.scalar(select(Region).where(Region.adcode == adcode))
    if not region:
        raise HTTPException(404, "该区域尚未点亮")
    region.mode = body.mode
    db.commit()
    db.refresh(region)
    return region


@router.delete("/{adcode}", status_code=204, summary="取消点亮")
def delete_region(adcode: str, db: Session = Depends(get_db)):
    region = db.scalar(select(Region).where(Region.adcode == adcode))
    if not region:
        raise HTTPException(404, "该区域尚未点亮")
    db.delete(region)
    db.commit()
    return Response(status_code=204)
