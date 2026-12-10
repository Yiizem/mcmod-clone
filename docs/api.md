# 接口文档 · MC百科复刻站后端

> 学号：24001010430　姓名：孟思颐佳
> 服务地址：`http://127.0.0.1:5000`　协议：HTTP + JSON　技术栈：Flask 3 + SQLite 3

## 一、通用约定

### 1.1 响应结构

所有接口统一返回 `{ code, data }`，`code = 0` 表示成功：

```json
{ "code": 0, "data": { } }
```

失败时返回 `{ code, message }`，`code` 与 HTTP 状态码一致：

| HTTP | code | 含义 |
| --- | --- | --- |
| 400 | 1 | 参数缺失或格式错误 |
| 401 | 401 | 未登录 / token 失效 / 账号密码错误 |
| 403 | 403 | 已登录但非管理员 |
| 404 | 404 | 资源不存在 |
| 409 | 409 | 唯一约束冲突（如分类重名） |

### 1.2 鉴权

登录成功后返回 `token`，写操作需在请求头携带：

```
Authorization: Bearer <token>
```

token 有效期 7 天，存于 `sessions` 表，`POST /api/logout` 即时失效。

### 1.3 分页

列表接口接受 `page`（默认 1）、`size`（默认 24，上限 100），返回：

```json
{
  "code": 0,
  "data": {
    "items": [],
    "total": 382,
    "page": 1,
    "size": 24,
    "pages": 16
  }
}
```

### 1.4 跨域

开发期已开启 CORS 全开放 + `OPTIONS` 预检，前端静态站（`127.0.0.1:8765`）可直接调用。

---

## 二、账号

### POST /api/login 登录

请求：

```json
{ "username": "admin", "password": "123456" }
```

响应：

```json
{
  "code": 0,
  "data": {
    "token": "3f9c1b0d8a2e4f6c9d1b3a5e7f0c2d4a",
    "expiresAt": "2026-12-16 16:48:48",
    "user": { "id": 1, "username": "admin", "role": "admin" }
  }
}
```

密码以 PBKDF2-HMAC-SHA256（10 万轮 + 8 字节随机盐）比对，明文不落库。

```bash
curl -X POST http://127.0.0.1:5000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456"}'
```

### POST /api/logout 退出

删除当前 token，响应 `{"code":0,"data":{"logout":true}}`。

### GET /api/me 当前用户

```json
{ "code": 0, "data": { "id": 1, "username": "admin", "role": "admin" } }
```

未带 token 或 token 过期返回 401。

---

## 三、模组

### GET /api/mods 模组列表

查询参数：`cat` 分类、`mcver` 版本、`key` 关键词（匹配名称 / 英文名 / 简介）、`page`、`size`。

```bash
curl "http://127.0.0.1:5000/api/mods?cat=科技&size=2&page=1"
```

```json
{
  "code": 0,
  "data": {
    "items": [
      {
        "id": 33510,
        "name": "[EM] 电子产品",
        "ename": "Electronics Mod",
        "intro": "添加了各种电子产品和一些建材方块。",
        "cover": "assets/modlist/cover/33510.jpg",
        "cats": ["装饰"],
        "vers": ["1.21.1"],
        "items": [],
        "created_at": "2026-12-09 16:48:48"
      }
    ],
    "total": 382, "page": 1, "size": 2, "pages": 191
  }
}
```

### GET /api/mods/{id} 模组详情

`cats` / `vers` / `items` 已从 JSON 字符串解析为数组，字段同上。不存在返回 404 `{"code":404,"message":"模组不存在"}`。

### POST /api/mods 新增（管理员）

请求体：`name`（必填）、`ename`、`intro`、`cover`、`cats[]`、`vers[]`、`items[]`。响应 201 `{"code":0,"data":{"id":33511}}`。

### PUT /api/mods/{id} 修改（管理员）

请求体为待更新字段的子集，响应 `{"code":0,"data":{"id":2021,"updated":2}}`。

### DELETE /api/mods/{id} 删除（管理员）

响应 `{"code":0,"data":{"deleted":2021}}`。

---

## 四、帖子（后台内容管理）

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/posts` | 公开 | 分页列表，参数 `status`、`page`、`size`（默认 20） |
| POST | `/api/posts` | 管理员 | 新增，`title`/`type`/`author`/`body`/`status` |
| PUT | `/api/posts/{id}` | 管理员 | 修改字段或状态（`ok` / `pending` / `reject`） |
| DELETE | `/api/posts/{id}` | 管理员 | 删除 |

示例：

```bash
curl "http://127.0.0.1:5000/api/posts?size=6"
```

```json
{ "code": 0, "data": { "items": [ { "id": 6, "title": "关于整合包下载页的排版建议", "type": "帖子", "author": "student", "body": "…", "status": "pending", "created_at": "2026-11-28 10:12:03" } ], "total": 6, "page": 1, "size": 6, "pages": 1 } }
```

---

## 五、评论

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/comments` | 公开 | 分页列表，参数 `status`、`page`、`size`（默认 20） |
| POST | `/api/comments` | 公开 | 提交短评，`mod_id`/`author`/`text`，落库状态 `pending` |
| PUT | `/api/comments/{id}` | 管理员 | 审核，body `{"status":"ok"}` 或 `reject` |
| DELETE | `/api/comments/{id}` | 管理员 | 删除 |

提交响应：201 `{"code":0,"data":{"id":75,"status":"pending"}}`
审核响应：`{"code":0,"data":{"id":75,"status":"ok"}}`

---

## 六、用户（管理员）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/users` | 分页用户列表（不返回 `pwd_hash` / `salt`） |
| POST | `/api/users` | 新增用户，`username`/`password`/`role` |
| PUT | `/api/users/{id}` | 改角色或重置密码（传 `password` 时重新加盐哈希） |
| DELETE | `/api/users/{id}` | 删除用户，级联删除其会话 |

---

## 七、分类

### GET /api/cats

返回全部分类及收录数（按 `sort` 排序）：

```json
{ "code": 0, "data": { "items": [ { "id": 1, "name": "科技", "sort": 1, "count": 47 } ], "total": 9 } }
```

可选参数：

| 参数 | 说明 |
| --- | --- |
| `key` | 名称模糊匹配，如 `?key=科` |
| `page` | 页码，从 1 开始；不传则返回全量（前台筛选栏依赖全量） |
| `size` | 每页条数，默认 9 |

传 `page` 时响应追加 `page` / `size` / `pages`：

```json
{ "code": 0, "data": { "items": [ ... ], "total": 9, "page": 1, "size": 4, "pages": 3 } }
```

### POST /api/cats（管理员）

`{"name":"冒险","sort":10}` → 201 `{"code":0,"data":{"id":10,"name":"冒险"}}`；重名返回 409。

### PUT /api/cats/{name}（管理员）

路径中分类名需 URL 编码。请求体 `name`（改后名称）、`sort` 均可选，至少传一项：

```
PUT /api/cats/%E7%A7%91%E6%8A%80
{"name":"科技类","sort":3}
```

响应返回改后的分类，并用 `modsUpdated` 告知随之同步的模组条数（改名时会遍历 `mods.cats` 数组替换旧名）：

```json
{ "code": 0, "data": { "name": "科技类", "sort": 3, "modsUpdated": 47 } }
```

分类不存在返回 404，改后名称与已有分类重复返回 409，未登录返回 401。

### DELETE /api/cats/{name}（管理员）

路径中分类名需 URL 编码（如 `%E7%A7%91%E6%8A%80` 表示「科技」）。

---

## 八、统计（后台数据看板）

### GET /api/stats/overview 概览卡片

```json
{ "code": 0, "data": { "mods": 382, "users": 2, "comments": 74, "pendingComments": 12, "posts": 6, "pendingPosts": 0, "cats": 9, "updatedAt": "2026-12-09 16:59:37" } }
```

### GET /api/stats/cats 分类分布

```json
{ "code": 0, "data": [ { "name": "科技", "value": 47 }, { "name": "装饰", "value": 63 } ] }
```

按 `value` 降序，前端渲染为横向条形图。

### GET /api/stats/vers 版本分布

取收录数前 10 的版本，`[{ "name": "1.20.1", "value": 90 }]`，前端渲染为竖向柱状图。

### GET /api/stats/trend 近 6 月评论趋势

```json
{ "code": 0, "data": [ { "month": "2026-07", "value": 9 }, { "month": "2026-12", "value": 14 } ] }
```

含当月，共 6 个点，前端渲染为 SVG 折线图。

---

## 九、大模型对话

### POST /api/chat

请求：

```json
{ "message": "机械动力", "history": [ { "role": "user", "content": "…" }, { "role": "assistant", "content": "…" } ] }
```

响应：

```json
{ "code": 0, "data": { "reply": "站内检索到 3 个相关模组：…", "source": "local" } }
```

`source` 取值：

| 值 | 含义 |
| --- | --- |
| `llm` | 命中 `.env` 中配置的 OpenAI 兼容接口，由大模型生成 |
| `local` | 未配置 Key，回落到 SQLite 站内检索 |
| `llm-failed-fallback` | 配置了 Key 但请求失败，已回落检索 |

配置方式见根目录 `.env.example`：

```
LLM_API_KEY=sk-xxxx
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

`history` 由前端保留最近 6 轮，用于多轮追问。

---

## 十、接口自测

仓库内开发脚本 `_dev/check_api.py` 覆盖以上全部接口（分页、筛选、增删改、401/403、统计、chat 回落），运行：

```powershell
$env:PYTHONPATH="E:\PythonDeps"
python server/app.py          # 另开窗口启动后端
python _dev/check_api.py      # 预期输出 30 项 OK
```
