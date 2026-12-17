# 接口文档

- 基础路径：`/api`；开发环境后端地址 `http://127.0.0.1:8787`（前端通过 Vite 代理访问同一路径）。
- 数据格式：JSON，字符集 UTF-8。时间字段为 UTC，ISO 8601 格式。
- 交互式文档（FastAPI 自动生成，可在线试用）：[http://127.0.0.1:8787/docs](http://127.0.0.1:8787/docs)，OpenAPI 描述见 `/openapi.json`。
- 取值说明：`mode` ∈ `visited`（已去）、`wishlist`（想去）；`level` ∈ `city`、`county`。
- 错误：校验失败返回 422，资源不存在返回 404，响应体形如 `{"detail": "该区域尚未点亮"}`。

## 系统

### GET /api/health

```json
{"status": "ok"}
```

## 区域（城市 / 区县）

### GET /api/regions

列出已点亮的区域，按创建时间倒序。可选查询参数：`mode`、`level`。

```bash
curl "http://127.0.0.1:8787/api/regions?mode=visited&level=city"
```

```json
[
  {
    "id": 1,
    "adcode": "440100",
    "name": "广州市",
    "level": "city",
    "mode": "visited",
    "province": "广东省",
    "parent_name": null,
    "created_at": "2026-12-17T08:24:07.359491"
  }
]
```

### POST /api/regions

点亮一个区域。**幂等**：该 adcode 已存在时更新模式，返回 200；新建返回 201。

请求：

```json
{
  "adcode": "440100",
  "name": "广州市",
  "level": "city",
  "mode": "visited",
  "province": "广东省",
  "parent_name": null
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| adcode | 是 | 6 位数字行政区划代码 |
| name | 是 | 名称，1–64 字 |
| level | 是 | `city` / `county` |
| mode | 是 | `visited` / `wishlist` |
| province | 否 | 所属省份名称（用于统计省份数） |
| parent_name | 否 | 所属城市名称（区县用） |

响应：201，返回完整的区域对象（同上）。

### GET /api/regions/{adcode}

查询单个区域，未点亮返回 404。

### PATCH /api/regions/{adcode}

切换模式。请求 `{"mode": "wishlist"}`，响应为更新后的区域对象。

### DELETE /api/regions/{adcode}

取消点亮，成功返回 204（无响应体），不存在返回 404。

## 景点

### GET /api/spots

列出景点，按创建时间倒序，可选参数 `mode`。

```json
[
  {
    "id": 1,
    "name": "故宫博物院",
    "lng": 116.397,
    "lat": 39.918,
    "mode": "visited",
    "note": null,
    "created_at": "2026-12-17T08:24:07.403854"
  }
]
```

### POST /api/spots

请求：

```json
{"name": "故宫博物院", "lng": 116.397, "lat": 39.918, "mode": "visited", "note": "冬天人少"}
```

`lng` 范围 −180 ~ 180，`lat` 范围 −90 ~ 90，`note` 可选（最多 500 字）。成功返回 201 和完整景点对象。

### GET /api/spots/{id}

查询单个景点，不存在返回 404。

### PATCH /api/spots/{id}

部分更新，可传 `name`、`lng`、`lat`、`mode`、`note` 中的任意字段，返回更新后的景点对象。

### DELETE /api/spots/{id}

删除景点，成功返回 204，不存在返回 404。

## 统计

### GET /api/stats

```json
{
  "visited_regions": 2,
  "visited_cities": 2,
  "visited_counties": 0,
  "visited_provinces": 2,
  "visited_spots": 1,
  "wishlist_regions": 1,
  "wishlist_cities": 0,
  "wishlist_counties": 1,
  "wishlist_spots": 0
}
```

`visited_provinces` 是已去区域涉及的不同省份数（按 `province` 字段去重）。
