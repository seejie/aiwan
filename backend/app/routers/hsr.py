"""高铁工具：按起点与时长上限查询高铁直达城市，并关联当前用户足迹。"""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..data.hsr_routes import DATA_NOTE, HSR_CITIES, build_graph, load_geo_cities
from ..database import get_db
from ..models import Region, User

router = APIRouter(prefix="/api/hsr", tags=["高铁工具"])

FootprintFilter = Literal["all", "unvisited", "wishlist", "visited"]

# 直辖市的区县 adcode 前两位与市级代码一致；其余城市按前四位归属
MUNICIPALITIES = {"110000", "120000", "310000", "500000"}


def _city_info(adcode: str) -> dict:
    geo = load_geo_cities().get(adcode, {})
    pinyin, hub = HSR_CITIES[adcode]
    center = geo.get("center") or [None, None]
    return {
        "adcode": adcode,
        "name": geo.get("name", adcode),
        "province": geo.get("province"),
        "pinyin": pinyin,
        "lng": center[0],
        "lat": center[1],
        "is_hub": hub,
    }


def _belongs_to_city(region_adcode: str, city: str) -> bool:
    if region_adcode == city:
        return True
    if city in MUNICIPALITIES:
        return region_adcode[:2] == city[:2]
    return region_adcode[:4] == city[:4]


def user_city_modes(db: Session, user_id: int) -> dict[str, str]:
    """当前用户在每个高铁城市的足迹状态。

    城市本身被点亮时以城市记录为准；否则若其下任区县被点亮，已去优先于想去。
    """
    rows = db.scalars(select(Region).where(Region.user_id == user_id)).all()
    result: dict[str, str] = {}
    for city in HSR_CITIES:
        direct = next((r.mode for r in rows if r.adcode == city), None)
        if direct:
            result[city] = direct
            continue
        modes = {r.mode for r in rows if r.level == "county" and _belongs_to_city(r.adcode, city)}
        if "visited" in modes:
            result[city] = "visited"
        elif "wishlist" in modes:
            result[city] = "wishlist"
    return result


def duration_bucket(minutes: int) -> str:
    if minutes <= 60:
        return "le_1h"
    if minutes <= 120:
        return "1_2h"
    if minutes <= 180:
        return "2_3h"
    if minutes <= 300:
        return "3_5h"
    return "gt_5h"


BUCKET_LABELS = [
    ("le_1h", "≤1小时"),
    ("1_2h", "1~2小时"),
    ("2_3h", "2~3小时"),
    ("3_5h", "3~5小时"),
    ("gt_5h", "5小时以上"),
]


@router.get("/origins", summary="可作为起点的高铁城市列表")
def list_origins(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    graph = build_graph()
    modes = user_city_modes(db, current_user.id)
    items = []
    for code in HSR_CITIES:
        items.append(
            {
                **_city_info(code),
                "direct_count": len(graph.get(code, {})),
                "user_mode": modes.get(code),
            }
        )
    items.sort(key=lambda x: (not x["is_hub"], -x["direct_count"], x["adcode"]))
    return {"total": len(items), "items": items, "data_note": DATA_NOTE}


@router.get("/reachable", summary="查询起点在指定时长内可高铁直达的城市")
def reachable(
    origin_adcode: str = Query(..., description="起点城市 6 位 adcode，如 110000"),
    max_minutes: int = Query(300, ge=1, le=1440, description="时长上限（分钟），默认 300"),
    footprint_filter: FootprintFilter = Query("all", description="all | unvisited | wishlist | visited"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not (origin_adcode.isdigit() and len(origin_adcode) == 6):
        raise HTTPException(400, "起点 adcode 格式错误，应为 6 位数字")
    if origin_adcode not in HSR_CITIES:
        raise HTTPException(404, "该城市暂未收录高铁直达数据")

    modes = user_city_modes(db, current_user.id)
    graph = build_graph()
    rows = []
    for dst, edge in graph.get(origin_adcode, {}).items():
        if edge["min_minutes"] > max_minutes:
            continue
        rows.append(
            {
                **_city_info(dst),
                "min_minutes": edge["min_minutes"],
                "line": edge["line"],
                "train_type": edge["train_type"],
                "bucket": duration_bucket(edge["min_minutes"]),
                "user_mode": modes.get(dst),
            }
        )
    rows.sort(key=lambda x: (x["min_minutes"], x["adcode"]))

    # 分段统计基于时长筛选后的全部直达城市（不受足迹筛选影响）
    buckets = [
        {"key": key, "label": label, "count": sum(1 for r in rows if r["bucket"] == key)}
        for key, label in BUCKET_LABELS
    ]
    total_in_time = len(rows)

    if footprint_filter == "unvisited":
        filtered = [r for r in rows if r["user_mode"] != "visited"]
    elif footprint_filter in ("wishlist", "visited"):
        filtered = [r for r in rows if r["user_mode"] == footprint_filter]
    else:
        filtered = rows

    origin = {**_city_info(origin_adcode), "user_mode": modes.get(origin_adcode)}
    return {
        "origin": origin,
        "max_minutes": max_minutes,
        "footprint_filter": footprint_filter,
        "total": len(filtered),
        "total_in_time": total_in_time,
        "buckets": buckets,
        "items": filtered,
        "data_note": DATA_NOTE,
    }
