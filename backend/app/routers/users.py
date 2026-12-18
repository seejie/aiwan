from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import MergeRequest, Region, User
from ..schemas import UserRelationStatus, UserSearchItem

router = APIRouter(prefix="/api/users", tags=["用户搜索"])


def _user_region_counts(db: Session, user_ids: list[int]) -> dict[int, dict[str, int]]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(Region.user_id, Region.mode, Region.level, func.count())
        .where(Region.user_id.in_(user_ids))
        .group_by(Region.user_id, Region.mode, Region.level)
    ).all()
    counts: dict[int, dict[str, int]] = {
        uid: {"visited_cities": 0, "wishlist_cities": 0, "visited_regions": 0, "wishlist_regions": 0}
        for uid in user_ids
    }
    for uid, mode, level, cnt in rows:
        bucket = counts[uid]
        if mode == "visited":
            bucket["visited_regions"] += cnt
            if level == "city":
                bucket["visited_cities"] += cnt
        elif mode == "wishlist":
            bucket["wishlist_regions"] += cnt
            if level == "city":
                bucket["wishlist_cities"] += cnt
    return counts


@router.get("/search", response_model=list[UserSearchItem], summary="搜索其他用户及合并状态")
def search_users(
    q: str = Query(default="", max_length=64, description="按用户名或昵称模糊搜索，留空返回推荐用户"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(User).where(User.id != current_user.id)
    kw = q.strip()
    if kw:
        pattern = f"%{kw}%"
        stmt = stmt.where(or_(User.username.ilike(pattern), User.nickname.ilike(pattern)))
    stmt = stmt.order_by(User.id.asc()).limit(30)
    users = db.scalars(stmt).all()
    if not users:
        return []

    target_ids = [u.id for u in users]
    counts = _user_region_counts(db, target_ids)

    # 查询当前用户与目标用户之间最新的有效合并关系（accepted / pending）
    reqs = db.scalars(
        select(MergeRequest)
        .where(
            MergeRequest.status.in_(["pending", "accepted"]),
            or_(
                (MergeRequest.requester_id == current_user.id) & (MergeRequest.target_id.in_(target_ids)),
                (MergeRequest.target_id == current_user.id) & (MergeRequest.requester_id.in_(target_ids)),
            ),
        )
        .order_by(MergeRequest.updated_at.desc(), MergeRequest.id.desc())
    ).all()

    rel_map: dict[int, tuple[UserRelationStatus, int]] = {}
    for r in reqs:
        other_id = r.target_id if r.requester_id == current_user.id else r.requester_id
        # 若已有 accepted 优先保留 accepted
        if other_id in rel_map and rel_map[other_id][0] == "accepted":
            continue
        if r.status == "accepted":
            rel_map[other_id] = ("accepted", r.id)
        elif r.requester_id == current_user.id:
            rel_map[other_id] = ("pending_sent", r.id)
        else:
            rel_map[other_id] = ("pending_received", r.id)

    result: list[UserSearchItem] = []
    for u in users:
        c = counts[u.id]
        status_str, req_id = rel_map.get(u.id, ("none", None))
        result.append(
            UserSearchItem(
                id=u.id,
                username=u.username,
                nickname=u.nickname,
                avatar_color=u.avatar_color,
                visited_cities=c["visited_cities"],
                wishlist_cities=c["wishlist_cities"],
                visited_regions=c["visited_regions"],
                wishlist_regions=c["wishlist_regions"],
                merge_status=status_str,
                merge_request_id=req_id,
            )
        )
    return result
