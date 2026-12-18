# 架构说明

## 总体结构

前后端分离，本地单机运行，不依赖外部云服务：

- **前端（Vite + React 19 + Ant Design + ECharts）**：运行在 `5273` 端口，通过 Vite 代理把 `/api` 转发到后端 `8787` 端口。
- **后端（FastAPI + SQLAlchemy 2 + SQLite）**：运行在 `8787` 端口，数据存储在 `backend/data/aiwan.db`。

## 数据模型

- `users`：用户账号（`username` 唯一、`nickname`、`password_hash`、`avatar_color`、`created_at`）。
- `regions`：用户点亮的行政区，通过 `user_id` 关联 `users`，联合唯一约束 `(user_id, adcode)`，允许不同用户对同一城市/区县各自标记 `visited` 或 `wishlist`。
- `spots`：用户景点记录，按 `user_id` 隔离。
- `merge_requests`：用户间轨迹合并请求（`requester_id`、`target_id`、`status` ∈ `pending | accepted | rejected`、`message`、`created_at`、`updated_at`）。状态为 `accepted` 后双向生效，双方均可勾选彼此叠加数据。

## 鉴权与初始化

- **密码与 Token**：使用 Python 标准库 `hashlib.pbkdf2_hmac`（SHA256，120,000 次迭代 + 随机盐）存储密码；登录签发 HS256 JWT Bearer Token（密钥支持通过 `AIWAN_SECRET_KEY` 覆盖，默认持久化在 `backend/data/.secret_key`）。
- **旧库兼容与模拟数据**：应用启动时执行 `init_db_and_seed`：
  1. 若检测到旧版无 `user_id` 列的 `regions` / `spots` 表，自动平滑重建表结构并将已有足迹迁移至首个模拟账号；
  2. 幂等初始化 2 个模拟账号（`xiaoming` 林小明、`xiaohong` 苏小红），避免重复写入。

## 地图数据与前端视图

- 行政区划边界由 `npm run geo` 缓存至 `frontend/public/geo/`（`china.json`、`counties/{adcode}.json`、`index.json`）。
- `MapView` 支持三种渲染模式：
  1. `single`：个人足迹点亮与下钻；
  2. `overlay`：多人足迹叠加，区分共同已去、共同想去、已去+想去与单人足迹；
  3. `common`：共同想去目的地热力着色与城市定位高亮。
