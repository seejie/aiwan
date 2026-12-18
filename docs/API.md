# 接口文档

基础路径：`/api`（交互式文档见 `http://127.0.0.1:8787/docs`）。
除 `/api/health`、`/api/auth/register`、`/api/auth/login` 外，所有业务接口均需在请求头携带 `Authorization: Bearer <access_token>`。

## 1. 系统与认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/register` | 注册新用户：`{ username, password, nickname? }`，返回 `{ access_token, token_type, user }` |
| POST | `/api/auth/login` | 登录：`{ username, password }`，返回 `{ access_token, token_type, user }` |
| GET | `/api/auth/me` | 获取当前登录用户信息 |
| POST | `/api/auth/logout` | 退出登录确认 |

## 2. 个人足迹（按当前用户隔离）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/regions` | 列出当前用户已点亮的区域（支持 `mode`、`level` 过滤） |
| POST | `/api/regions` | 点亮区域（同一用户对同一 `adcode` 幂等更新 `mode`） |
| GET | `/api/regions/{adcode}` | 查询单个已点亮区域 |
| PATCH | `/api/regions/{adcode}` | 切换模式（`visited` / `wishlist`） |
| DELETE | `/api/regions/{adcode}` | 取消点亮 |
| GET / POST / PATCH / DELETE | `/api/spots` | 景点增删改查（按当前用户隔离） |
| GET | `/api/stats` | 当前用户足迹统计（已去/想去城市、区县、省份、景点数） |

## 3. 用户搜索与轨迹合并

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/users/search?q=` | 按用户名/昵称模糊搜索其他用户（排除自己），返回足迹概览及与当前用户的合并状态（`none` / `pending_sent` / `pending_received` / `accepted`） |
| GET | `/api/merges` | 返回 `{ incoming, outgoing, friends }`（收到的请求、发出的请求、已合并好友列表） |
| POST | `/api/merges/request` | 发起合并请求：`{ target_user_id, message? }` |
| POST | `/api/merges/{request_id}/respond` | 接收方审批：`{ action: "accept" \| "reject" }` |
| DELETE | `/api/merges/{request_id}` | 撤回待审批请求或解除已建立的合并关系 |

## 4. 多人叠加与共同想去

> 权限校验：以下接口的 `user_ids` 只允许传入当前用户自己及与自己处于 `accepted` 合并状态的好友 ID；传入未同意合并的用户 ID 会返回 `403 Forbidden`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/footprints/overlay?user_ids=1,2&mode=all` | 获取多位成员的足迹叠加数据（`mode` 可选 `all` / `visited` / `wishlist`），返回每个区域对应各位成员的标记明细 |
| GET | `/api/footprints/common-wishlist?user_ids=1,2&min_count=2&all_required=false` | 聚合多位成员共同想去的目的地，按重合人数降序排列；`all_required=true` 时仅返回全员都想去的区域 |
