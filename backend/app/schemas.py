from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Mode = Literal["visited", "wishlist"]
Level = Literal["city", "county"]
MergeStatus = Literal["pending", "accepted", "rejected"]
UserRelationStatus = Literal["none", "pending_sent", "pending_received", "accepted"]


# ---------- 用户与认证 ----------
class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$", examples=["sijie"])
    password: str = Field(min_length=4, max_length=64, examples=["123456"])
    nickname: str | None = Field(default=None, min_length=1, max_length=64, examples=["思杰"])


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=64)


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    nickname: str
    avatar_color: str


class UserOut(UserBrief):
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


# ---------- 区域与景点 ----------
class RegionCreate(BaseModel):
    adcode: str = Field(pattern=r"^\d{6}$", examples=["440100"])
    name: str = Field(min_length=1, max_length=64, examples=["广州市"])
    level: Level
    mode: Mode
    province: str | None = Field(default=None, max_length=64)
    parent_name: str | None = Field(default=None, max_length=64)


class RegionUpdate(BaseModel):
    mode: Mode


class RegionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    adcode: str
    name: str
    level: Level
    mode: Mode
    province: str | None
    parent_name: str | None
    created_at: datetime


class SpotCreate(BaseModel):
    name: str = Field(min_length=1, max_length=128, examples=["故宫博物院"])
    lng: float = Field(ge=-180, le=180, examples=[116.397])
    lat: float = Field(ge=-90, le=90, examples=[39.918])
    mode: Mode
    note: str | None = Field(default=None, max_length=500)


class SpotUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    lng: float | None = Field(default=None, ge=-180, le=180)
    lat: float | None = Field(default=None, ge=-90, le=90)
    mode: Mode | None = None
    note: str | None = Field(default=None, max_length=500)


class SpotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    name: str
    lng: float
    lat: float
    mode: Mode
    note: str | None
    created_at: datetime


class Stats(BaseModel):
    visited_regions: int
    visited_cities: int
    visited_counties: int
    visited_provinces: int
    visited_spots: int
    wishlist_regions: int
    wishlist_cities: int
    wishlist_counties: int
    wishlist_spots: int


# ---------- 搜索用户与合并请求 ----------
class UserSearchItem(UserBrief):
    visited_cities: int
    wishlist_cities: int
    visited_regions: int
    wishlist_regions: int
    merge_status: UserRelationStatus
    merge_request_id: int | None = None


class MergeRequestCreate(BaseModel):
    target_user_id: int
    message: str | None = Field(default=None, max_length=200)


class MergeRespondBody(BaseModel):
    action: Literal["accept", "reject"]


class MergeRequestOut(BaseModel):
    id: int
    requester: UserBrief
    target: UserBrief
    status: MergeStatus
    message: str | None
    created_at: datetime
    updated_at: datetime


class FriendOut(BaseModel):
    merge_id: int
    user: UserBrief
    visited_cities: int
    wishlist_cities: int
    visited_regions: int
    wishlist_regions: int
    merged_at: datetime


class MergeOverviewOut(BaseModel):
    incoming: list[MergeRequestOut]
    outgoing: list[MergeRequestOut]
    friends: list[FriendOut]


# ---------- 多人叠加与共同想去 ----------
class OverlayEntry(BaseModel):
    user_id: int
    username: str
    nickname: str
    avatar_color: str
    mode: Mode
    created_at: datetime


class OverlayRegionItem(BaseModel):
    adcode: str
    name: str
    level: Level
    province: str | None
    parent_name: str | None
    entries: list[OverlayEntry]
    visited_user_ids: list[int]
    wishlist_user_ids: list[int]


class OverlayResponse(BaseModel):
    users: list[UserBrief]
    regions: list[OverlayRegionItem]


class CommonWishlistItem(BaseModel):
    adcode: str
    name: str
    level: Level
    province: str | None
    parent_name: str | None
    count: int
    total_users: int
    users: list[UserBrief]


class CommonWishlistResponse(BaseModel):
    users: list[UserBrief]
    total_users: int
    items: list[CommonWishlistItem]
