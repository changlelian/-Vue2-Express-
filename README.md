# Vue2 + Express 电竞应援小站

一个前后端分离的轻量电竞应援平台，覆盖登录注册、JWT 鉴权、选手展示、每日限量应援、收藏、评论、实时人气榜、个人中心、管理员后台和数据可视化看板。

## 项目亮点

- 前端使用 Vue2 + Element UI + Axios，单页应用直接由 Express 托管。
- 后端使用 Express + JWT + bcryptjs，实现登录鉴权和角色权限控制。
- 支持内存演示模式，启动后即可查看完整页面和后台数据。
- 支持 MySQL 8.x，提供完整建表和初始化 SQL 脚本。
- 管理后台包含折线图、柱状图和饼图，用于展示应援趋势、选手人气和评论审核状态。

## 页面截图

### 首页与选手卡片

![首页与选手卡片](screenshots/home.png)

### 实时人气榜

![实时人气榜](screenshots/rankings.png)

### 管理后台数据看板

![管理后台数据看板](screenshots/admin-dashboard.png)

### 选手管理

![选手管理](screenshots/player-manage.png)

### 评论审核

![评论审核](screenshots/comment-audit.png)

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 前端 | Vue2、Element UI、Axios、HTML、CSS |
| 后端 | Express、JWT、bcryptjs、multer |
| 数据库 | MySQL 8.x |
| 测试 | Node.js test runner、supertest |
| 架构 | 前后端分离，后端托管静态前端页面 |

## 快速运行

安装后端依赖：

```bash
npm run install:all
```

运行测试：

```bash
npm test
```

启动服务：

```bash
npm run dev
```

打开页面：

```text
http://localhost:3000
```

默认使用内存演示数据，适合直接查看功能、截图和答辩演示。

## 演示账号

```text
管理员：admin / admin123
普通用户：fan / 123456
```

## 使用 MySQL

1. 在 MySQL 中执行本地 `database/schema.sql`。
2. 复制 [server/.env.example](server/.env.example) 为 `server/.env`。
3. 将 `USE_MYSQL=false` 改为 `USE_MYSQL=true`。
4. 填写 `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD`、`DB_NAME`。
5. 重新运行：

```bash
npm run dev
```

## 功能清单

- 用户认证：注册、登录、JWT 鉴权、密码加密、登录态路由保护。
- 选手展示：选手卡片、战队、位置、简介、人气数展示。
- 应援打榜：每位用户每天对同一选手限应援一次，自动累计人气。
- 卡片收藏：收藏、取消收藏、个人中心收藏列表。
- 评论互动：发布评论、删除自己的评论、查看选手评论。
- 人气榜单：按累计应援排序，展示今日应援数和总人气。
- 个人中心：我的应援、我的收藏、我的评论。
- 管理后台：选手管理、评论审核、用户/选手/应援/评论统计。
- 数据看板：近 7 日应援趋势折线图、选手人气柱状图、评论状态饼图。

## API 与文档

SQL 脚本文档、API 使用文档和讲解视频保存在本地 `docs/` 目录。按提交要求，文档和视频不纳入 GitHub 仓库。

## 项目结构

```text
client/              Vue2 + Element UI 前端页面
screenshots/         README 展示截图
server/src/          Express 源码
server/test/         后端自动化测试

本次提交按要求排除 database/、docs/ 和 server/src/services/。
```

## 常用命令

```bash
npm test              # 后端核心逻辑和 API 测试
npm run dev           # 启动 Express + 前端页面
npm start             # 启动生产同款服务
```

## 后台统计接口说明

后台统计接口为：

```text
GET /api/admin/stats
```

该接口需要管理员登录，返回 `userCount`、`playerCount`、`supportCount`、`commentCount`，以及图表字段：

```text
charts.playerSupports    选手人气柱状图数据
charts.supportTrend      近 7 日应援趋势折线图数据
charts.commentStatuses   评论审核状态饼图数据
```

# 部署协助
需要协助部署，请联系微信：GLBY369
