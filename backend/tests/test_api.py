import os
import tempfile

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def test_region_crud():
    with TestClient(app) as c:
        body = {"adcode": "440100", "name": "广州市", "level": "city", "mode": "visited", "province": "广东省"}
        r = c.post("/api/regions", json=body)
        assert r.status_code == 201
        # 重复点亮 = 切换模式
        r = c.post("/api/regions", json={**body, "mode": "wishlist"})
        assert r.status_code == 200 and r.json()["mode"] == "wishlist"
        assert len(c.get("/api/regions").json()) == 1
        assert c.patch("/api/regions/440100", json={"mode": "visited"}).json()["mode"] == "visited"
        stats = c.get("/api/stats").json()
        assert stats["visited_cities"] == 1 and stats["visited_provinces"] == 1
        assert c.delete("/api/regions/440100").status_code == 204
        assert c.delete("/api/regions/440100").status_code == 404
        assert c.post("/api/regions", json={**body, "adcode": "abc"}).status_code == 422


def test_spot_crud():
    with TestClient(app) as c:
        r = c.post("/api/spots", json={"name": "故宫", "lng": 116.397, "lat": 39.918, "mode": "wishlist"})
        assert r.status_code == 201
        sid = r.json()["id"]
        assert c.patch(f"/api/spots/{sid}", json={"mode": "visited"}).json()["mode"] == "visited"
        assert c.get("/api/stats").json()["visited_spots"] == 1
        assert c.post("/api/spots", json={"name": "x", "lng": 999, "lat": 0, "mode": "visited"}).status_code == 422
        assert c.delete(f"/api/spots/{sid}").status_code == 204
        assert c.get(f"/api/spots/{sid}").status_code == 404
