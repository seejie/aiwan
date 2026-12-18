from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import Spot, User
from ..schemas import Mode, SpotCreate, SpotOut, SpotUpdate

router = APIRouter(prefix="/api/spots", tags=["景点"])


@router.get("", response_model=list[SpotOut], summary="列出当前用户景点")
def list_spots(
    mode: Mode | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Spot)
        .where(Spot.user_id == current_user.id)
        .order_by(Spot.created_at.desc(), Spot.id.desc())
    )
    if mode:
        stmt = stmt.where(Spot.mode == mode)
    return db.scalars(stmt).all()


@router.post("", response_model=SpotOut, status_code=201, summary="点亮景点")
def create_spot(
    body: SpotCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    spot = Spot(user_id=current_user.id, **body.model_dump())
    db.add(spot)
    db.commit()
    db.refresh(spot)
    return spot


@router.get("/{spot_id}", response_model=SpotOut, summary="查询单个景点")
def get_spot(
    spot_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    spot = db.scalar(select(Spot).where(Spot.id == spot_id, Spot.user_id == current_user.id))
    if not spot:
        raise HTTPException(404, "景点不存在")
    return spot


@router.patch("/{spot_id}", response_model=SpotOut, summary="修改景点")
def update_spot(
    spot_id: int,
    body: SpotUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    spot = db.scalar(select(Spot).where(Spot.id == spot_id, Spot.user_id == current_user.id))
    if not spot:
        raise HTTPException(404, "景点不存在")
    for key, value in body.model_dump(exclude_unset=True).items():
        if value is None and key in ("name", "lng", "lat", "mode"):
            continue
        setattr(spot, key, value)
    db.commit()
    db.refresh(spot)
    return spot


@router.delete("/{spot_id}", status_code=204, summary="删除景点")
def delete_spot(
    spot_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    spot = db.scalar(select(Spot).where(Spot.id == spot_id, Spot.user_id == current_user.id))
    if not spot:
        raise HTTPException(404, "景点不存在")
    db.delete(spot)
    db.commit()
    return Response(status_code=204)
