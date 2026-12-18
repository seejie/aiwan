import os
import sqlite3
import tempfile

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Region, User  # noqa: E402
from app.seed import init_db_and_seed, seed_demo_data  # noqa: E402


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login(c: TestClient, username: str, password: str = "123456") -> tuple[str, dict]:
    r = c.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    data = r.json()
    return data["access_token"], data["user"]


def test_seed_idempotency_and_auth():
    with TestClient(app) as c:
        # 未登录访问受保护接口返回 401
        assert c.get("/api/regions").status_code == 401
        assert c.get("/api/auth/me").status_code == 401

        # 2 个模拟账号已自动预置
        t_ming, u_ming = _login(c, "xiaoming")
        t_hong, u_hong = _login(c, "xiaohong")
        assert u_ming["nickname"] == "林小明"
        assert u_hong["nickname"] == "苏小红"

        # 再次执行 seed 保持幂等，不重复写入
        ming_regions_before = len(c.get("/api/regions", headers=_auth_header(t_ming)).json())
        assert ming_regions_before >= 15
        with SessionLocal() as db:
            seed_demo_data(db)
        ming_regions_after = len(c.get("/api/regions", headers=_auth_header(t_ming)).json())
        assert ming_regions_after == ming_regions_before

        # 错误密码拒绝
        assert c.post("/api/auth/login", json={"username": "xiaoming", "password": "wrong"}).status_code == 401

        # 注册新账号 + /me + logout
        reg = c.post("/api/auth/register", json={"username": "alice_test", "password": "secret", "nickname": "爱丽丝"})
        assert reg.status_code == 201
        tok_a = reg.json()["access_token"]
        me = c.get("/api/auth/me", headers=_auth_header(tok_a))
        assert me.status_code == 200 and me.json()["username"] == "alice_test"
        assert c.post("/api/auth/logout", headers=_auth_header(tok_a)).status_code == 200

        # 重复注册同一用户名返回 409
        dup = c.post("/api/auth/register", json={"username": "alice_test", "password": "secret"})
        assert dup.status_code == 409


def test_user_isolated_region_and_spot_crud():
    with TestClient(app) as c:
        r1 = c.post("/api/auth/register", json={"username": "iso_u1", "password": "pw12", "nickname": "用户一"})
        r2 = c.post("/api/auth/register", json={"username": "iso_u2", "password": "pw12", "nickname": "用户二"})
        h1 = _auth_header(r1.json()["access_token"])
        h2 = _auth_header(r2.json()["access_token"])

        body = {"adcode": "440100", "name": "广州市", "level": "city", "mode": "visited", "province": "广东省"}
        # 用户一与用户二可以同时点亮同一城市不同模式，互不干扰
        assert c.post("/api/regions", json=body, headers=h1).status_code == 201
        assert c.post("/api/regions", json={**body, "mode": "wishlist"}, headers=h2).status_code == 201

        # 重复点亮 = 切换模式
        r_upd = c.post("/api/regions", json={**body, "mode": "wishlist"}, headers=h1)
        assert r_upd.status_code == 200 and r_upd.json()["mode"] == "wishlist"
        assert c.patch("/api/regions/440100", json={"mode": "visited"}, headers=h1).json()["mode"] == "visited"

        # 用户一删除不影响用户二
        assert c.delete("/api/regions/440100", headers=h1).status_code == 204
        assert c.get("/api/regions", headers=h1).json() == []
        u2_regs = c.get("/api/regions", headers=h2).json()
        assert len(u2_regs) == 1 and u2_regs[0]["mode"] == "wishlist"

        # 统计隔离
        st1 = c.get("/api/stats", headers=h1).json()
        st2 = c.get("/api/stats", headers=h2).json()
        assert st1["visited_cities"] == 0 and st2["wishlist_cities"] == 1

        # 景点隔离
        sp = c.post("/api/spots", json={"name": "故宫", "lng": 116.397, "lat": 39.918, "mode": "wishlist"}, headers=h1)
        assert sp.status_code == 201
        sid = sp.json()["id"]
        assert c.get(f"/api/spots/{sid}", headers=h2).status_code == 404
        assert c.delete(f"/api/spots/{sid}", headers=h2).status_code == 404
        assert c.delete(f"/api/spots/{sid}", headers=h1).status_code == 204


def test_search_merge_overlay_and_common_wishlist():
    with TestClient(app) as c:
        t_ming, u_ming = _login(c, "xiaoming")
        t_hong, u_hong = _login(c, "xiaohong")
        h_ming = _auth_header(t_ming)
        h_hong = _auth_header(t_hong)

        # 未同意合并前，禁止越权拉取他人叠加或共同想去数据
        ids_param = f"{u_ming['id']},{u_hong['id']}"
        assert c.get(f"/api/footprints/overlay?user_ids={ids_param}", headers=h_ming).status_code == 403
        assert c.get(f"/api/footprints/common-wishlist?user_ids={ids_param}", headers=h_ming).status_code == 403

        # 搜索用户（排除自己，初始关系 none）
        sr = c.get("/api/users/search?q=小红", headers=h_ming)
        assert sr.status_code == 200
        items = sr.json()
        assert any(u["username"] == "xiaohong" and u["merge_status"] == "none" for u in items)
        assert all(u["username"] != "xiaoming" for u in items)

        # 林小明向苏小红发起合并请求
        req_res = c.post(
            "/api/merges/request",
            json={"target_user_id": u_hong["id"], "message": "一起看看共同想去哪儿"},
            headers=h_ming,
        )
        assert req_res.status_code == 201
        req_id = req_res.json()["id"]

        # 重复发起应被拒绝
        assert c.post("/api/merges/request", json={"target_user_id": u_hong["id"]}, headers=h_ming).status_code == 400
        # 发起方不能自己审批
        assert c.post(f"/api/merges/{req_id}/respond", json={"action": "accept"}, headers=h_ming).status_code == 403

        # 苏小红先拒绝一次，再由小明重新发起并由小红同意
        rej = c.post(f"/api/merges/{req_id}/respond", json={"action": "reject"}, headers=h_hong)
        assert rej.status_code == 200 and rej.json()["status"] == "rejected"

        req2 = c.post("/api/merges/request", json={"target_user_id": u_hong["id"]}, headers=h_ming)
        assert req2.status_code == 201
        req2_id = req2.json()["id"]

        # 苏小红查询收到的请求并同意
        hong_merges = c.get("/api/merges", headers=h_hong).json()
        assert any(r["id"] == req2_id and r["status"] == "pending" for r in hong_merges["incoming"])
        acc = c.post(f"/api/merges/{req2_id}/respond", json={"action": "accept"}, headers=h_hong)
        assert acc.status_code == 200 and acc.json()["status"] == "accepted"

        # 双方均可在好友列表中看到对方
        assert any(f["user"]["username"] == "xiaohong" for f in c.get("/api/merges", headers=h_ming).json()["friends"])
        assert any(f["user"]["username"] == "xiaoming" for f in c.get("/api/merges", headers=h_hong).json()["friends"])

        # 同意后可叠加查看两人数据
        ov = c.get(f"/api/footprints/overlay?user_ids={ids_param}&mode=all", headers=h_ming)
        assert ov.status_code == 200
        ov_data = ov.json()
        assert len(ov_data["users"]) == 2
        by_code = {r["adcode"]: r for r in ov_data["regions"]}
        # 北京两人均已去
        assert set(by_code["110000"]["visited_user_ids"]) == {u_ming["id"], u_hong["id"]}
        # 成都两人均想去
        assert set(by_code["510100"]["wishlist_user_ids"]) == {u_ming["id"], u_hong["id"]}
        # 广州仅小明已去
        assert by_code["440100"]["visited_user_ids"] == [u_ming["id"]]

        # 共同想去目的地（两人至少 6 个共同想去城市 + 1 个共同想去区县锦江区）
        cw = c.get(f"/api/footprints/common-wishlist?user_ids={ids_param}&all_required=true", headers=h_hong)
        assert cw.status_code == 200
        cw_data = cw.json()
        assert cw_data["total_users"] == 2
        city_codes = {i["adcode"] for i in cw_data["items"] if i["level"] == "city"}
        assert {"510100", "540100", "530700", "532900", "460200", "230100"}.issubset(city_codes)
        assert any(i["adcode"] == "510104" and i["level"] == "county" for i in cw_data["items"])

        # 解除合并后再次访问叠加应返回 403
        assert c.delete(f"/api/merges/{req2_id}", headers=h_ming).status_code == 204
        assert c.get(f"/api/footprints/overlay?user_ids={ids_param}", headers=h_ming).status_code == 403


def test_legacy_db_migration():
    """验证旧版无 user_id 的 SQLite 库能平滑迁移并保留旧足迹。"""
    legacy_path = os.path.join(tempfile.mkdtemp(), "legacy.db")
    conn = sqlite3.connect(legacy_path)
    conn.execute(
        """
        CREATE TABLE regions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            adcode VARCHAR(12) NOT NULL UNIQUE,
            name VARCHAR(64) NOT NULL,
            level VARCHAR(16) NOT NULL,
            mode VARCHAR(16) NOT NULL,
            province VARCHAR(64),
            parent_name VARCHAR(64),
            created_at DATETIME NOT NULL
        )
        """
    )
    conn.execute(
        "INSERT INTO regions (adcode, name, level, mode, province, parent_name, created_at) "
        "VALUES ('610300', '宝鸡市', 'city', 'visited', '陕西省', '陕西省', '2026-12-18 08:00:00')"
    )
    conn.commit()
    conn.close()

    eng = create_engine(f"sqlite:///{legacy_path}", connect_args={"check_same_thread": False})
    from app import seed as seed_mod

    # 临时将 seed 内部迁移逻辑运行到独立库
    seed_mod._ensure_legacy_migration(eng)
    with Session(eng) as db:
        seed_demo_data(db)
        ming = db.scalar(select(User).where(User.username == "xiaoming"))
        assert ming is not None
        baoji = db.scalar(select(Region).where(Region.user_id == ming.id, Region.adcode == "610300"))
        assert baoji is not None and baoji.name == "宝鸡市"
