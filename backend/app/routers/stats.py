from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Region, Spot
from ..schemas import Stats

router = APIRouter(prefix="/api/stats", tags=["统计"])


@router.get("", response_model=Stats, summary="足迹统计")
def get_stats(db: Session = Depends(get_db)):
    def count_regions(mode: str, level: str | None = None) -> int:
        stmt = select(func.count()).select_from(Region).where(Region.mode == mode)
        if level:
            stmt = stmt.where(Region.level == level)
        return db.scalar(stmt) or 0

    def count_spots(mode: str) -> int:
        return db.scalar(select(func.count()).select_from(Spot).where(Spot.mode == mode)) or 0

    provinces = db.scalar(
        select(func.count(func.distinct(Region.province))).where(
            Region.mode == "visited", Region.province.is_not(None)
        )
    )
    return Stats(
        visited_regions=count_regions("visited"),
        visited_cities=count_regions("visited", "city"),
        visited_counties=count_regions("visited", "county"),
        visited_provinces=provinces or 0,
        visited_spots=count_spots("visited"),
        wishlist_regions=count_regions("wishlist"),
        wishlist_cities=count_regions("wishlist", "city"),
        wishlist_counties=count_regions("wishlist", "county"),
        wishlist_spots=count_spots("wishlist"),
    )
