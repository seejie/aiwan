from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Mode = Literal["visited", "wishlist"]
Level = Literal["city", "county"]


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
