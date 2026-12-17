# 爱玩 aiwan

一个个人旅行足迹应用。第一个功能是**中国足迹地图**：在地图上按「地级市 / 区县」点亮你去过（已去）和想去（想去）的地方，也可以单独点亮某个景点。数据保存在本地 SQLite 中。

> 当前阶段：菜单 1「足迹地图」已完成，菜单 2–4 为占位页面（开发中）。

## 功能

- **足迹地图**：全国地级市视图；可下钻到某个城市的区县视图（带「返回全国」按钮）。
- **两种模式**：「已去」（橙红）和「想去」（蓝色），顶部有图例。
- **三种点击行为**（地图上方的切换条）：
  - 点击点亮：点击未点亮的区域，立即按当前模式点亮；再次点击已点亮的区域会弹出小卡片，可改模式、取消点亮或查看下辖区县。
  - 点击下钻：点击城市进入它的区县地图。
  - 点击标景点：点击地图任意位置取点，填写名称后点亮景点。
- **搜索录入**：搜索框可输入城市或区县名（支持模糊匹配），选中后按当前模式点亮。
- **景点**：可手动输入「名称 + 经纬度」，也可在地图上点选坐标；以图钉标记显示，颜色跟随模式。
- **统计与列表**：右侧显示已去城市数 / 区县数 / 省份数 / 景点数、想去数量；列表支持切换模式和删除。
- 区县在全国视图中以小圆点标出，进入对应城市后以色块显示。

## 技术栈

| 部分 | 技术 |
| --- | --- |
| 前端 | React 19 + TypeScript + Vite，Ant Design（简体中文 zh_CN），React Router，ECharts |
| 后端 | Python 3 + FastAPI + uvicorn + SQLAlchemy 2，SQLite |
| 地图数据 | 阿里云 DataV GeoAtlas 行政区划边界（本地缓存，运行时不依赖外网） |

## 目录结构

```
aiwan/
├── backend/                 # Python 后端
│   ├── app/
│   │   ├── main.py          # FastAPI 入口、路由注册、CORS
│   │   ├── database.py      # SQLite 连接（读取 .env）
│   │   ├── models.py        # ORM 模型：Region、Spot
│   │   ├── schemas.py       # 请求/响应模型（Pydantic）
│   │   └── routers/         # regions.py、spots.py、stats.py
│   ├── tests/               # pytest 接口测试
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/                # React 前端
│   ├── scripts/fetch-geo.mjs  # 下载并整理行政区划 GeoJSON
│   ├── public/geo/          # 地图数据（npm run geo 生成，不入库）
│   └── src/
│       ├── App.tsx          # 布局 + 侧边菜单 + 路由
│       ├── api.ts           # 后端接口封装
│       ├── geo.ts           # 地图数据加载
│       └── pages/
│           ├── FootprintMap/  # 菜单 1：足迹地图
│           └── Placeholder.tsx # 菜单 2–4 占位页
├── docs/                    # ARCHITECTURE.md、API.md、ROADMAP.md
├── scripts/                 # setup.sh（安装依赖）、dev.sh（一键启动）
└── .env.example
```

## 本地运行

环境要求：Node.js 20+、Python 3.11+、git。默认端口：后端 **8787**，前端 **5273**（可在 `.env` 中修改）。

### 方式一：一键启动

```bash
bash scripts/dev.sh        # 首次会自动安装依赖并下载地图数据
```

打开 http://localhost:5273 。按 Ctrl+C 同时停止前后端。

### 方式二：分别手动运行

```bash
cp .env.example .env       # 可选，按需改端口

# 1. 后端
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8787

# 2. 前端（另开终端）
cd frontend
npm install
npm run geo                # 首次需要：下载行政区划地图数据（约 20 MB，1–3 分钟）
npm run dev
```

- 前端：http://localhost:5273
- 后端接口文档（FastAPI 自动生成）：http://127.0.0.1:8787/docs
- 前端开发服务器已把 `/api` 代理到后端，无需处理跨域。

### 常用命令

```bash
cd frontend && npm run build        # 类型检查 + 生产构建
cd frontend && npm run typecheck    # 仅类型检查
cd frontend && npm run geo -- --force   # 重新下载全部地图数据
cd backend && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m pytest   # 后端测试
```

### 网络不通怎么办

- 下载 npm 包慢：`npm config set registry https://registry.npmmirror.com`
- 下载 pip 包慢：`pip install -r backend/requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple`
- 地图数据下载失败：重新运行 `npm run geo`（已下载的区县文件会跳过）；也可用环境变量 `GEO_BASE` 指向镜像地址。

## 数据存放

- 足迹数据保存在 `backend/data/aiwan.db`（SQLite，已加入 .gitignore，不会被提交）。**请自行备份这个文件**。
- 想换位置可设置 `DATABASE_URL`，见 `.env.example`。

## 开发约定

- 语言：界面文案、文档、提交说明统一使用简体中文。
- 分支：`main` 为主分支，新功能在 `feat/xxx` 分支开发后合并。
- 提交信息：`类型: 简述`，类型取 `feat` / `fix` / `docs` / `refactor` / `chore` / `test`。
- 前端：TypeScript 严格模式；提交前运行 `npm run build`。
- 后端：新增接口要在 `backend/tests/` 里补测试；数据库表结构变更请同步更新 `docs/ARCHITECTURE.md`。
- 不要提交：`.env`、数据库文件、`node_modules`、`.venv`、`frontend/public/geo/`（体积大且可重新生成）。

## 文档

- [架构说明](docs/ARCHITECTURE.md)
- [接口文档](docs/API.md)
- [路线图](docs/ROADMAP.md)
