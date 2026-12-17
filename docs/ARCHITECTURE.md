# 架构说明

## 总览

```
浏览器 (React + ECharts)
   │  /geo/*.json  静态地图数据（frontend/public/geo）
   │  /api/*       REST（开发环境由 Vite 代理到后端）
   ▼
FastAPI (backend/app) ──SQLAlchemy──► SQLite (backend/data/aiwan.db)
```

前后端分离的 monorepo：前端负责渲染地图和交互，后端只负责保存「点亮」的数据；地图边界数据是静态文件，由前端直接加载。

## 前端

- **布局**（`App.tsx`）：Ant Design 的 Layout，左侧 Menu 导航，顶部显示当前菜单标题。路由：`/footprint`（足迹地图）、`/plans`（旅行计划）、`/albums`（游记相册）、`/settings`（设置），其中后三个目前是「开发中」占位页。
- **足迹地图页**（`pages/FootprintMap/`）：
  - `index.tsx`：页面状态与交互逻辑（模式、点击行为、搜索、当前视图、增删请求）。
  - `MapView.tsx`：封装 ECharts 的 `geo` 组件。区域着色用 `geo.regions`；景点和区县小圆点用 scatter 系列（图钉 / 圆点）。切换地图时整体重建，数据变化时只做增量更新，所以缩放和平移位置不会被重置。
  - `SidePanel.tsx`：统计卡片 + 已点亮列表（切换模式、删除）。
  - `SpotModal.tsx`：添加景点的表单（名称、经纬度、状态、备注）。
- **接口封装**（`api.ts`）：对 `/api/*` 的 fetch 封装，错误会提取后端的 `detail` 字段展示。
- **地图数据加载**（`geo.ts`）：加载全国 / 区县 GeoJSON 和搜索索引。

## 后端

- `main.py`：创建 FastAPI 应用，启动时自动建表（`Base.metadata.create_all`）。
- `database.py`：SQLite 连接。默认路径 `backend/data/aiwan.db`，可用 `DATABASE_URL` 覆盖；目录不存在会自动创建。
- `routers/`：`regions.py`、`spots.py`、`stats.py`，对应的接口见 [API.md](API.md)。
- 目前没有做用户体系和鉴权，定位是单人本地使用。

## 数据模型

### regions（已点亮的区域）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | integer | 主键 |
| adcode | varchar(12) | 6 位行政区划代码，**唯一**（一个区域只有一条记录） |
| name | varchar(64) | 名称，如「广州市」「天河区」 |
| level | varchar(16) | `city`（地级市）或 `county`（区县） |
| mode | varchar(16) | `visited`（已去）或 `wishlist`（想去） |
| province | varchar(64) | 所属省份名称，用于统计涉及省份数 |
| parent_name | varchar(64) | 所属上级名称（区县对应其城市），仅用于展示 |
| created_at | datetime | 创建时间（UTC） |

同一个区域重复点亮不会新增记录，而是更新模式。

### spots（景点）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | integer | 主键 |
| name | varchar(128) | 景点名称 |
| lng / lat | float | 经度 / 纬度（坐标系见下方说明） |
| mode | varchar(16) | `visited` 或 `wishlist` |
| note | varchar(500) | 备注，可空 |
| created_at | datetime | 创建时间（UTC） |

> 关于坐标系：地图底图的边界数据来自 DataV（高德数据，一般为 GCJ-02 坐标系）。通过「在地图上点选」得到的坐标与底图一致；如果你手动输入高德 / 腾讯地图拾取的坐标（GCJ-02），也能对得上；直接用 GPS 的 WGS84 坐标会有几百米偏差，在省市级别的地图上基本看不出来。

## 地图数据与下钻方案

**数据源**：阿里云 DataV GeoAtlas（`https://geo.datav.aliyun.com/areas_v3/bound/{adcode}_full.json`），每个文件包含某个行政区下一级的边界。

**方案**：「全国地级市视图 + 点进城市看区县」两级结构，而不是把全国 2800+ 个区县一次性画出来（那样文件超过 20 MB、渲染很卡）。

1. 全国视图（`china.json`）：370 个地级单元。普通省份显示其下辖的地级市 / 自治州 / 盟；北京、天津、上海、重庆、香港、澳门、台湾作为一个整体单元。省直辖县级单位（如济源、海南各县）本身是区县级，也在这里显示。
2. 区县视图（`counties/{adcode}.json`）：在「点击下钻」模式下点一个城市，或在已点亮区域的小卡片里选「查看下辖区县」，加载该城市下辖的区县并显示名称，可以点击点亮。顶部有「返回全国」按钮和面包屑。
3. 搜索：`index.json` 包含所有城市和区县的名称、所属省市和中心点，搜索框基于它做匹配，所以不进入下钻视图也能直接点亮任意区县。
4. 已点亮的区县在全国视图里用中心点小圆点标出，进入所属城市后以色块显示。

**生成与缓存**：`npm run geo`（`frontend/scripts/fetch-geo.mjs`）依次下载全国、各省、各市的数据，并做精简：全国视图坐标保留 2 位小数，区县视图保留 3 位小数，去掉连续重复点。输出到 `frontend/public/geo/`：

| 文件 | 内容 | 大小（约） |
| --- | --- | --- |
| china.json | 全国 370 个地级单元 | 2 MB |
| counties/{adcode}.json | 某城市下辖区县，共 335 个文件 | 17 MB |
| index.json | 搜索索引（约 3200 条：市 + 区县） | 0.5 MB |

这些文件不入库（体积大、可重新生成），运行时全部从本地静态目录读取，不依赖 CDN。

**已知限制**

- 有 35 个单元没有区县数据，下钻时会提示无数据，只能按整体点亮：省直辖县级市和县（济源、海南的各市县、湖北的仙桃 / 潜江 / 天门 / 神农架、新疆兵团各市等）、不设区的市（东莞、中山、儋州、嘉峪关）以及台湾省。
- DataV 的数据版本对应某一时点的行政区划，之后的区划调整需要重新运行 `npm run geo -- --force` 更新。
- 地图未包含南海诸岛小图和九段线，只显示陆地行政区。
