from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import MergeRequest, User
from ..schemas import (
    FriendOut,
    MergeOverviewOut,
    MergeRequestCreate,
    MergeRequestOut,
    MergeRespondBody,
    UserBrief,
)
from .users import _user_region_counts

router = APIRouter(prefix="/api/merges", tags=["轨迹合并与好友"])


def get_accepted_friend_ids(db: Session, user_id: int) -> set[int]:
    rows = db.scalars(
        select(MergeRequest).where(
            MergeRequest.status == "accepted",
            or_(MergeRequest.requester_id == user_id, MergeRequest.target_id == user_id),
        )
    ).all()
    out: set[int] = set()
    for r in rows:
        out.add(r.target_id if r.requester_id == user_id else r.requester_id)
    return out


def _serialize_request(req: MergeRequest, users_by_id: dict[int, User]) -> MergeRequestOut:
    return MergeRequestOut(
        id=req.id,
        requester=UserBrief.model_validate(users_by_id[req.requester_id]),
        target=UserBrief.model_validate(users_by_id[req.target_id]),
        status=req.status,  # type: ignore[arg-type]
        message=req.message,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


@router.get("", response_model=MergeOverviewOut, summary="获取收到的请求、发出的请求与已合并好友")
def list_merges(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = db.scalars(
        select(MergeRequest)
        .where(
            or_(
                MergeRequest.requester_id == current_user.id,
                MergeRequest.target_id == current_user.id,
            )
        )
        .order_by(MergeRequest.updated_at.desc(), MergeRequest.id.desc())
    ).all()

    user_ids = {current_user.id}
    for r in reqs:
        user_ids.add(r.requester_id)
        user_ids.add(r.target_id)
    users = db.scalars(select(User).where(User.id.in_(user_ids))).all()
    users_by_id = {u.id: u for u in users}

    incoming: list[MergeRequestOut] = []
    outgoing: list[MergeRequestOut] = []
    accepted_pairs: list[tuple[MergeRequest, int]] = []
    seen_friends: set[int] = set()

    for r in reqs:
        if r.target_id == current_user.id:
            incoming.append(_serialize_request(r, users_by_id))
        if r.requester_id == current_user.id:
            outgoing.append(_serialize_request(r, users_by_id))
        if r.status == "accepted":
            friend_id = r.target_id if r.requester_id == current_user.id else r.requester_id
            if friend_id not in seen_friends:
                seen_friends.add(friend_id)
                accepted_pairs.append((r, friend_id))

    # 待审批的请求排在前面
    incoming.sort(key=lambda x: (0 if x.status == "pending" else 1, -x.id))
    outgoing.sort(key=lambda x: (0 if x.status == "pending" else 1, -x.id))

    counts = _user_region_counts(db, [fid for _, fid in accepted_pairs])
    friends: list[FriendOut] = []
    for r, fid in accepted_pairs:
        c = counts[fid]
        friends.append(
            FriendOut(
                merge_id=r.id,
                user=UserBrief.model_validate(users_by_id[fid]),
                visited_cities=c["visited_cities"],
                wishlist_cities=c["wishlist_cities"],
                visited_regions=c["visited_regions"],
                wishlist_regions=c["wishlist_regions"],
                merged_at=r.updated_at,
            )
        )

    return MergeOverviewOut(incoming=incoming, outgoing=outgoing, friends=friends)


@router.post("/request", response_model=MergeRequestOut, status_code=201, summary="向目标用户发起轨迹合并请求")
def create_merge_request(
    body: MergeRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.target_user_id == current_user.id:
        raise HTTPException(400, "不能向自己发起合并请求")

    target = db.get(User, body.target_user_id)
    if not target:
        raise HTTPException(404, "目标用户不存在")

    existing = db.scalars(
        select(MergeRequest).where(
            MergeRequest.status.in_(["pending", "accepted"]),
            or_(
                and_(MergeRequest.requester_id == current_user.id, MergeRequest.target_id == target.id),
                and_(MergeRequest.requester_id == target.id, MergeRequest.target_id == current_user.id),
            ),
        )
    ).all()

    for r in existing:
        if r.status == "accepted":
            raise HTTPException(400, "你们已经建立轨迹合并关系，无需重复申请")
        if r.status == "pending":
            if r.requester_id == current_user.id:
                raise HTTPException(400, "已向对方发送过合并请求，请等待对方处理")
            raise HTTPException(400, "对方已向你发起合并请求，请在「收到的请求」中直接同意")

    req = MergeRequest(
        requester_id=current_user.id,
        target_id=target.id,
        status="pending",
        message=(body.message or "").strip() or None,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return _serialize_request(req, {current_user.id: current_user, target.id: target})


@router.post("/{request_id}/respond", response_model=MergeRequestOut, summary="同意或拒绝收到的合并请求")
def respond_merge_request(
    request_id: int,
    body: MergeRespondBody,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.get(MergeRequest, request_id)
    if not req:
        raise HTTPException(404, "合并请求不存在")
    if req.target_id != current_user.id:
        raise HTTPException(403, "只有接收方才能审批该合并请求")
    if req.status != "pending":
        raise HTTPException(400, "该请求已处理，无法重复操作")

    req.status = "accepted" if body.action == "accept" else "rejected"
    req.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(req)

    requester = db.get(User, req.requester_id)
    assert requester is not None
    return _serialize_request(req, {requester.id: requester, current_user.id: current_user})


@router.delete("/{request_id}", status_code=204, summary="撤回请求或解除合并关系")
def delete_merge_request(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.get(MergeRequest, request_id)
    if not req:
        raise HTTPException(404, "合并记录不存在")
    if current_user.id not in (req.requester_id, req.target_id):
        raise HTTPException(403, "无权操作该合并记录")
    db.delete(req)
    db.commit()
    return Response(status_code=204)
