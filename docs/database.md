# 数据库文档 · MC百科复刻站

> 学号：24001010430　姓名：孟思颐佳
> 数据库：SQLite 3（单文件，零部署）　文件位置：`server/data/mcmod.db`　结构定义：`server/schema.sql`

## 一、为什么选 SQLite

本项目是单机演示站点，数据量约 400 条，不需要多机并发。SQLite 免安装、随项目走、可直接用命令行查看，正好满足"真实数据库 + 可迁移"的要求；同时避免引入 MySQL 服务导致评分现场无法启动。服务端通过 `sqlite3` 标准库访问，开启 WAL 与外键约束，读写与关系约束都按正规数据库处理。

## 二、表关系

```
users 1 ──< sessions          （用户登录令牌，级联删除）
categories ──(名称包含于)── mods.cats   （分类名以 JSON 字符串存于 mods，不计外键）
mods 1 ──< comments           （评论挂在模组下，mod_id 允许为空）
posts                          （后台内容审核，独立表）
```

`mods.cats` / `mods.vers` / `mods.items` 存 JSON 字符串而非关联表，是为了与前端 `modlist.json` 的字段结构保持一致，接口返回前由服务端 `json.loads` 还原成数组，前端无需再做二次转换。

## 三、建表语句

完整 DDL 见 `server/schema.sql`，要点如下。

### 3.1 mods 模组表

```sql
CREATE TABLE IF NOT EXISTS mods (
  id         INTEGER PRIMARY KEY,              -- 模组编号，与 mcmod.cn class id 对应
  name       TEXT    NOT NULL,
  ename      TEXT    DEFAULT '',
  intro      TEXT    DEFAULT '',
  cover      TEXT    DEFAULT '',
  cats       TEXT    DEFAULT '[]',             -- JSON 数组：所属分类
  vers       TEXT    DEFAULT '[]',             -- JSON 数组：支持的游戏版本
  items      TEXT    DEFAULT '[]',             -- JSON 数组：[{t,src}]
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_mods_name ON mods(name);
```

`id` 直接沿用原站 class id，因此列表卡片点击可拼出 `/api/mods/33510`，与原站链接一一对应；`idx_mods_name` 支撑列表页与 AI 助手的名称检索。

### 3.2 categories 分类表

```sql
CREATE TABLE IF NOT EXISTS categories (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT NOT NULL UNIQUE,
  sort  INTEGER NOT NULL DEFAULT 0
);
```

`name` 唯一，重复新增返回 409；`sort` 决定前端分类条的顺序。

### 3.3 users / sessions 用户与会话

```sql
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  username   TEXT NOT NULL UNIQUE,
  pwd_hash   TEXT NOT NULL,
  salt       TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'user',     -- admin / user
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  expires_at TEXT NOT NULL
);
```

- 密码：`hashlib.pbkdf2_hmac('sha256', pwd, salt, 100000)`，盐为 8 字节 `os.urandom` 十六进制，明文与可逆加密均不落库。
- 令牌：`secrets.token_hex(16)`，有效期 7 天，退出登录即从 `sessions` 删除；删除用户时会话随外键级联清理。

### 3.4 comments 评论表

```sql
CREATE TABLE IF NOT EXISTS comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  mod_id     INTEGER,
  author     TEXT NOT NULL,
  text       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',  -- pending / ok / reject
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_comments_status ON comments(status);
```

前台提交固定落 `pending`，后台审核改 `ok` / `reject`，`idx_comments_status` 支撑"待审核"筛选。

### 3.5 posts 后台内容表

```sql
CREATE TABLE IF NOT EXISTS posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT '帖子',
  author     TEXT NOT NULL,
  body       TEXT DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
```

## 四、测试数据（种子）

首次启动 `python server/app.py` 时，`server/db.py` 检测到 `server/data/mcmod.db` 不存在则自动建表并导入种子，导入完成后打印 `[db] ready, seeded = True`。

| 表 | 条数 | 来源与说明 |
| --- | --- | --- |
| mods | 382 | 由 `assets/data/modlist.json` 全量导入（原站列表页采集），封面与图标路径已本地化 |
| categories | 9 | 冒险 / 农业 / 实用 / 科技 / 装饰 / 辅助 / 魔法 / 魔改 / LIB，`sort` 0–8 |
| users | 2 | `admin`（role=admin）、`student`（role=user），初始密码均为 `123456` |
| comments | 74 | 72 条随机评论分布在近 6 个月（便于趋势图有起伏）+ `detail.json` 里 2 条真实评论；状态 ok 38 / pending 12 / reject 24 |
| posts | 6 | 由 `assets/data/admin_posts.json` 导入，状态沿用原数据（ok 4 / wait 1 / no 1） |

评论按月分布（`2026-06` 至 `2026-12`）：6 / 14 / 12 / 17 / 12 / 11 / 2。趋势接口取当月往前 6 个月，因此图上显示 7 月至 12 月 6 个点。

统计口径：

- 概览「收录模组总数」= `COUNT(mods)` = 382
- 「待审核内容」= 状态为 `pending` 的评论数（当前 12）
- 「注册用户」= 2，「分类数量」= 9

## 五、常用维护命令

数据库文件已加入 `.gitignore`，不随仓库分发，保证每次克隆后都是干净初始化。

```powershell
# 查看表结构
sqlite3 server/data/mcmod.db ".schema mods"

# 重置为初始状态（删库后重启后端自动重建）
Remove-Item server\data\mcmod.db* -ErrorAction SilentlyContinue
python server/app.py
```

> 若本机没有 `sqlite3` 命令行，可用 Python 一行替代：
> `python -c "import sqlite3;c=sqlite3.connect('server/data/mcmod.db');print(c.execute('select count(*) from mods').fetchone())"`

## 六、与前端的关系

| 前端位置 | 使用的数据 |
| --- | --- |
| `modlist.html` 卡片列表 | 优先 `GET /api/mods`，失败回落 `assets/data/modlist.json` |
| `detail.html?id=xxx` 详情 | 优先 `GET /api/mods/{id}`（页头「收录来源」显示 SQLite 数据库），失败回落 `ai-index.js` 索引 |
| `admin.html` 看板 | `/api/stats/overview`、`/api/stats/cats`、`/api/stats/vers`、`/api/stats/trend` |
| `admin.html` 四张管理表 | `/api/posts`、`/api/users`、`/api/comments`、`/api/cats`，行内通过 `/api/*/{id}` 增删改 |
| 全站 AI 助手 | `POST /api/chat`（服务端按 SQLite 检索或调用大模型） |

接口失败时页面回落本地 mock，保证没有后端也能演示版式；有后端时数据全部来自 SQLite。
