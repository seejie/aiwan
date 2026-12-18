from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import Region, User
from ..schemas import Level, Mode, RegionCreate, RegionOut, RegionUpdate

router = APIRouter(prefix="/api/regions", tags=["区域（城市 / 区县）"])


@router.get("", response_model=list[RegionOut], summary="列出当前用户已点亮的区域")
def list_regions(
    mode: Mode | None = None,
    level: Level | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Region)
        .where(Region.user_id == current_user.id)
        .order_by(Region.created_at.desc(), Region.id.desc())
    )
    if mode:
        stmt = stmt.where(Region.mode == mode)
    if level:
        stmt = stmt.where(Region.level == level)
    return db.scalars(stmt).all()


@router.post("", response_model=RegionOut, status_code=201, summary="点亮区域（已存在则更新模式）")
def create_region(
    body: RegionCreate,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    region = db.scalar(
        select(Region).where(Region.user_id == current_user.id, Region.adcode == body.adcode)
    )
    if region:
        region.mode = body.mode
        response.status_code = 200
    else:
        region = Region(user_id=current_user.id, **body.model_dump())
        db.add(region)
    db.commit()
    db.refresh(region)
    return region


@router.get("/{adcode}", response_model=RegionOut, summary="查询当前用户的单个区域")
def get_region(
    adcode: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    region = db.scalar(
        select(Region).where(Region.user_id == current_user.id, Region.adcode == adcode)
    )
    if not region:
        raise HTTPException(404, "该区域尚未点亮")
    return region


@router.patch("/{adcode}", response_model=RegionOut, summary="切换区域模式")
def update_region(
    adcode: str,
    body: RegionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    region = db.scalar(
        select(Region).where(Region.user_id == current_user.id, Region.adcode == adcode)
    )
    if not region:
        raise HTTPException(404, "该区域尚未点亮")
    region.mode = body.mode
    db.commit()
    db.refresh(region)
    return region


@router.delete("/{adcode}", status_code=204, summary="取消点亮")
def delete_region(
    adcode: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    region = db.scalar(
        select(Region).where(Region.user_id == current_user.id, Region.adcode == adcode)
    )
    if not region:
        raise HTTPException(404, "该区域尚未点亮")
    db.delete(region)
    db.commit()
    return Response(status_code=204)
