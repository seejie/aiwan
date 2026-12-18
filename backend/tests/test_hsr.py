import json
import os
import tempfile
from collections import Counter
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test_hsr.db"))

from fastapi.testclient import TestClient  # noqa: E402

from app.data import hsr_routes  # noqa: E402
from app.main import app  # noqa: E402

GEO_INDEX = Path(__file__).resolve().parents[2] / "frontend" / "public" / "geo" / "index.json"


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login(c: TestClient, username: str) -> str:
    r = c.post("/api/auth/login", json={"username": username, "password": "123456"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def test_hsr_data_adcodes_exist_in_geo_index_and_no_duplicate_edges():
    geo = json.loads(GEO_INDEX.read_text(encoding="utf-8"))
    city_codes = {i["adcode"] for i in geo if i["level"] == "city"}
    assert len(hsr_routes.HSR_CITIES) >= 60
    for code in hsr_routes.HSR_CITIES:
        assert code in city_codes, code
    for route in hsr_routes.ROUTES:
        a, b, minutes = route[0], route[1], route[2]
        assert a in city_codes and b in city_codes, route
        assert a in hsr_routes.HSR_CITIES and b in hsr_routes.HSR_CITIES, route
        assert a != b
        assert 0 < minutes <= 1440
    pairs = Counter(tuple(sorted(r[:2])) for r in hsr_routes.ROUTES)
    assert [p for p, n in pairs.items() if n > 1] == []
    graph = hsr_routes.build_graph()
    assert all(graph[c] for c in hsr_routes.HSR_CITIES), "存在没有任何直达线路的孤立城市"


def test_hsr_requires_login():
    with TestClient(app) as c:
        assert c.get("/api/hsr/origins").status_code == 401
        assert c.get("/api/hsr/reachable?origin_adcode=110000").status_code == 401


def test_hsr_origins():
    with TestClient(app) as c:
        tok = _login(c, "xiaoming")
        r = c.get("/api/hsr/origins", headers=_h(tok))
        assert r.status_code == 200
        data = r.json()
        assert data["total"] == len(hsr_routes.HSR_CITIES)
        by_code = {i["adcode"]: i for i in data["items"]}
        bj = by_code["110000"]
        assert bj["name"] == "北京市" and bj["is_hub"] is True
        assert bj["direct_count"] >= 30
        assert bj["lng"] and bj["lat"]
        assert by_code["532900"]["name"] == "大理白族自治州"


def test_hsr_beijing_5h():
    with TestClient(app) as c:
        tok = _login(c, "xiaoming")
        r = c.get(
            "/api/hsr/reachable",
            params={"origin_adcode": "110000", "max_minutes": 300},
            headers=_h(tok),
        )
        assert r.status_code == 200
        data = r.json()
        assert data["origin"]["name"] == "北京市"
        items = data["items"]
        assert data["total"] == len(items) >= 25
        mins = [i["min_minutes"] for i in items]
        assert mins == sorted(mins)
        assert all(m <= 300 for m in mins)
        names = {i["name"]: i["min_minutes"] for i in items}
        for expected in ["天津市", "石家庄市", "张家口市", "承德市", "济南市", "郑州市", "南京市", "上海市", "杭州市", "哈尔滨市", "西安市", "武汉市"]:
            assert expected in names, expected
        assert "长沙市" not in names  # 约 320 分钟，超出 5 小时
        assert sum(b["count"] for b in data["buckets"]) == data["total_in_time"] == len(items)
        for i in items:
            assert i["line"] and i["train_type"]
            assert i["user_mode"] in (None, "visited", "wishlist")

        # 放宽到 6 小时应包含长沙
        r6 = c.get("/api/hsr/reachable", params={"origin_adcode": "110000", "max_minutes": 360}, headers=_h(tok))
        assert "长沙市" in {i["name"] for i in r6.json()["items"]}


def test_hsr_footprint_filter_follows_current_user():
    with TestClient(app) as c:
        reg = c.post("/api/auth/register", json={"username": "hsr_user", "password": "pw1234", "nickname": "高铁测试"})
        tok = reg.json()["access_token"]
        h = _h(tok)
        # 天津：已去；济南：想去；杭州西湖区（区县）想去 -> 杭州市视为想去
        assert c.post("/api/regions", json={"adcode": "120000", "name": "天津市", "level": "city", "mode": "visited"}, headers=h).status_code == 201
        assert c.post("/api/regions", json={"adcode": "370100", "name": "济南市", "level": "city", "mode": "wishlist"}, headers=h).status_code == 201
        assert c.post("/api/regions", json={"adcode": "330106", "name": "西湖区", "level": "county", "mode": "wishlist"}, headers=h).status_code == 201

        def q(f):
            r = c.get(
                "/api/hsr/reachable",
                params={"origin_adcode": "110000", "max_minutes": 300, "footprint_filter": f},
                headers=h,
            )
            assert r.status_code == 200, r.text
            return r.json()

        all_ = q("all")
        modes = {i["name"]: i["user_mode"] for i in all_["items"]}
        assert modes["天津市"] == "visited"
        assert modes["济南市"] == "wishlist"
        assert modes["杭州市"] == "wishlist"
        assert modes["南京市"] is None

        visited = q("visited")
        assert [i["name"] for i in visited["items"]] == ["天津市"]
        wishlist = {i["name"] for i in q("wishlist")["items"]}
        assert wishlist == {"济南市", "杭州市"}
        unvisited = {i["name"] for i in q("unvisited")["items"]}
        assert "天津市" not in unvisited
        assert {"济南市", "杭州市", "南京市"} <= unvisited
        assert len(unvisited) == all_["total"] - 1
        # 足迹筛选不改变分段统计
        assert visited["buckets"] == all_["buckets"]

        # 另一个用户看不到 hsr_user 的足迹
        tok2 = _login(c, "xiaohong")
        other = c.get("/api/hsr/reachable", params={"origin_adcode": "110000", "max_minutes": 300}, headers=_h(tok2)).json()
        om = {i["name"]: i["user_mode"] for i in other["items"]}
        # 苏小红：已去上海市，想去哈尔滨市；未标记天津、济南
        assert om["上海市"] == "visited"
        assert om["哈尔滨市"] == "wishlist"
        assert om["天津市"] is None and om["济南市"] is None


def test_hsr_invalid_origin():
    with TestClient(app) as c:
        tok = _login(c, "xiaoming")
        h = _h(tok)
        assert c.get("/api/hsr/reachable", params={"origin_adcode": "999999"}, headers=h).status_code == 404
        assert c.get("/api/hsr/reachable", params={"origin_adcode": "710000"}, headers=h).status_code == 404
        assert c.get("/api/hsr/reachable", params={"origin_adcode": "abc"}, headers=h).status_code == 400
        assert c.get("/api/hsr/reachable", params={"origin_adcode": "1100"}, headers=h).status_code == 400
        assert c.get("/api/hsr/reachable", headers=h).status_code == 422
        assert c.get(
            "/api/hsr/reachable", params={"origin_adcode": "110000", "footprint_filter": "bad"}, headers=h
        ).status_code == 422
        assert c.get("/api/hsr/reachable", params={"origin_adcode": "110000", "max_minutes": 0}, headers=h).status_code == 422
