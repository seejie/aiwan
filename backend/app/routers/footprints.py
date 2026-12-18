from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import Region, User
from ..schemas import (
    CommonWishlistItem,
    CommonWishlistResponse,
    OverlayEntry,
    OverlayRegionItem,
    OverlayResponse,
    UserBrief,
)
from .merges import get_accepted_friend_ids

router = APIRouter(prefix="/api/footprints", tags=["多人叠加与共同想去"])


def _parse_and_authorize_user_ids(
    user_ids_raw: str | None,
    current_user: User,
    db: Session,
) -> list[User]:
    if not user_ids_raw or not user_ids_raw.strip():
        requested_ids = [current_user.id]
    else:
        try:
            requested_ids = []
            for part in user_ids_raw.split(","):
                s = part.strip()
                if not s:
                    continue
                uid = int(s)
                if uid not in requested_ids:
                    requested_ids.append(uid)
        except ValueError:
            raise HTTPException(422, "user_ids 参数格式错误，请使用逗号分隔的用户 ID")
        if not requested_ids:
            requested_ids = [current_user.id]

    allowed = get_accepted_friend_ids(db, current_user.id)
    allowed.add(current_user.id)

    unauthorized = [uid for uid in requested_ids if uid not in allowed]
    if unauthorized:
        raise HTTPException(403, "无权查看未同意合并的用户轨迹")

    users = db.scalars(select(User).where(User.id.in_(requested_ids))).all()
    by_id = {u.id: u for u in users}
    ordered = [by_id[uid] for uid in requested_ids if uid in by_id]
    return ordered


@router.get("/overlay", response_model=OverlayResponse, summary="多人足迹叠加数据")
def get_overlay(
    user_ids: str | None = Query(default=None, description="逗号分隔的用户 ID，默认仅当前用户"),
    mode: str = Query(default="all", pattern=r"^(all|visited|wishlist)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    users = _parse_and_authorize_user_ids(user_ids, current_user, db)
    uids = [u.id for u in users]
    users_by_id = {u.id: u for u in users}

    stmt = select(Region).where(Region.user_id.in_(uids))
    if mode in ("visited", "wishlist"):
        stmt = stmt.where(Region.mode == mode)
    rows = db.scalars(stmt).all()

    grouped: dict[str, list[Region]] = defaultdict(list)
    for r in rows:
        grouped[r.adcode].append(r)

    items: list[OverlayRegionItem] = []
    order_index = {uid: i for i, uid in enumerate(uids)}
    for adcode, rlist in grouped.items():
        rlist.sort(key=lambda x: order_index.get(x.user_id, 999))
        first = rlist[0]
        entries: list[OverlayEntry] = []
        visited_ids: list[int] = []
        wishlist_ids: list[int] = []
        for r in rlist:
            u = users_by_id[r.user_id]
            entries.append(
                OverlayEntry(
                    user_id=u.id,
                    username=u.username,
                    nickname=u.nickname,
                    avatar_color=u.avatar_color,
                    mode=r.mode,  # type: ignore[arg-type]
                    created_at=r.created_at,
                )
            )
            if r.mode == "visited":
                visited_ids.append(u.id)
            else:
                wishlist_ids.append(u.id)
        items.append(
            OverlayRegionItem(
                adcode=adcode,
                name=first.name,
                level=first.level,  # type: ignore[arg-type]
                province=first.province,
                parent_name=first.parent_name,
                entries=entries,
                visited_user_ids=visited_ids,
                wishlist_user_ids=wishlist_ids,
            )
        )

    items.sort(key=lambda x: (-len(x.entries), 0 if x.level == "city" else 1, x.adcode))
    return OverlayResponse(
        users=[UserBrief.model_validate(u) for u in users],
        regions=items,
    )


@router.get("/common-wishlist", response_model=CommonWishlistResponse, summary="多人共同想去的目的地")
def get_common_wishlist(
    user_ids: str | None = Query(default=None, description="逗号分隔的参与成员 ID"),
    min_count: int = Query(default=2, ge=1, description="最少重合人数，默认 2"),
    all_required: bool = Query(default=False, description="是否要求全员都想去"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    users = _parse_and_authorize_user_ids(user_ids, current_user, db)
    uids = [u.id for u in users]
    users_by_id = {u.id: u for u in users}
    total_users = len(uids)

    threshold = total_users if all_required else min_count
    if total_users == 0:
        return CommonWishlistResponse(users=[], total_users=0, items=[])

    rows = db.scalars(
        select(Region).where(Region.user_id.in_(uids), Region.mode == "wishlist")
    ).all()

    grouped: dict[str, list[Region]] = defaultdict(list)
    for r in rows:
        grouped[r.adcode].append(r)

    order_index = {uid: i for i, uid in enumerate(uids)}
    items: list[CommonWishlistItem] = []
    for adcode, rlist in grouped.items():
        if len(rlist) < threshold:
            continue
        rlist.sort(key=lambda x: order_index.get(x.user_id, 999))
        first = rlist[0]
        items.append(
            CommonWishlistItem(
                adcode=adcode,
                name=first.name,
                level=first.level,  # type: ignore[arg-type]
                province=first.province,
                parent_name=first.parent_name,
                count=len(rlist),
                total_users=total_users,
                users=[UserBrief.model_validate(users_by_id[r.user_id]) for r in rlist],
            )
        )

    items.sort(key=lambda x: (-x.count, 0 if x.level == "city" else 1, x.adcode))
    return CommonWishlistResponse(
        users=[UserBrief.model_validate(u) for u in users],
        total_users=total_users,
        items=items,
    )
