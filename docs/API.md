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

## 5. 高铁工具

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | /api/hsr/origins | 可作为起点的高铁城市列表，返回 { total, items, data_note }；每项含 adcode、name、province、pinyin、lng、lat、is_hub、direct_count（可直达城市数）、user_mode |
| GET | /api/hsr/reachable?origin_adcode=110000&max_minutes=300&footprint_filter=all | 查询起点在 max_minutes 分钟内（默认 300）可高铁直达的城市，按 min_minutes 升序 |

footprint_filter 可选值：all（全部）、unvisited（未去过，含想去）、wishlist（仅想去）、visited（仅已去）。

/api/hsr/reachable 返回字段：

- origin：起点城市信息；max_minutes、footprint_filter：本次查询条件
- total：足迹筛选后的结果数；total_in_time：时长范围内的全部直达城市数
- buckets：耗时分段统计 [{ key, label, count }]，分段为 le_1h / 1_2h / 2_3h / 3_5h / gt_5h，基于时长范围内的全部直达城市
- items[]：adcode、name、province、pinyin、lng、lat、min_minutes、line（代表线路）、train_type（车次类型）、bucket、user_mode（当前用户足迹：visited / wishlist / null；城市本身未点亮时，若其下辖区县被点亮则按区县状态，已去优先）
- 错误：起点 adcode 非 6 位数字返回 400；城市未收录高铁数据返回 404；未登录返回 401

