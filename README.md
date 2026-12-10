# MC百科（mcmod.cn）PC 站点复刻

> 《高级网页设计 I》三级项目 · 期末大作业

## 一、项目简介

本项目以国内最大的 Minecraft 中文 MOD 百科站点 **MC百科（mcmod.cn）** 的 PC 首页及周边栏目为参考，使用原生代码从零复刻完成。站点覆盖首页、栏目检索、模组详情、个人中心与后台审核等典型页面，包含教程帖、整合包、服务器、社群动态、模组特性警示、翻译词典及若干实用小工具等模块。

- **选题**：PC 网站模仿与设计（非手机 APP / 小程序）
- **页面数量**：18 个交付页面
- **开发方式**：原生 HTML5 + CSS3 + 原生 JavaScript（ES6），未使用 Bootstrap、jQuery、Vue、React、Tailwind 等第三方框架或 UI 库
- **后端**：Flask 3.1 + 本地 SQLite 3（`server/`），提供 29 个 REST 接口

## 二、学生信息

| 项目 | 内容 |
| --- | --- |
| 学号 | 24001010430 |
| 姓名 | 孟思颐佳 |
| 课程 | 高级网页设计 I |

每个页面的网页标题或文件注释中均包含完整的学号与姓名。

### 发布链接

- 仓库地址：**https://github.com/Yiizem/mcmod-clone**（公开，`main` 分支，提交粒度与功能一一对应）
- 提交物清单：源码包 `24001010430-孟思颐佳.zip`；`README.md` + `agents.md`；提示词记录 `-prompt.md`（15 条）；接口文档 `-interface.md`（29 个接口）；数据库文档 `-database.md`；数据库导出 `.sql` / `.json`；演示视频；项目报告 `.docx` / `.pdf`。

## 三、技术架构

- **结构**：HTML5 语义化标签，单页自包含，页面内联本页所需 CSS 与 JavaScript。
- **样式**：CSS3（Flex / Grid 布局、CSS 变量主题色、响应式断点），样式表与脚本不拆分为外链文件。
- **脚本**：原生 ES6（`async/await`、`fetch`、模板字符串、DOM 重建），函数与变量命名见名知义。
- **图标**：本地 `assets/iconfont`（自定义 iconfont 字体）与本地 `assets/fontawesome`，无外网字体图标请求。
- **资源本地化**：图片、样式、脚本、字体全部存放在本地 `assets/` 目录，页面不引用网络图片、网络 CSS、网络 JS 或网络字体；外链仅用于跳回原站的演示入口链接。
- **数据**：主数据存放在本地 SQLite（382 条模组、9 个分类、用户、评论、后台内容），由 Flask 接口提供；后端未启动时页面回落本地 mock JSON，保证离线可看版式（详见第六节）。
- **后端**：`server/` 下 Flask 应用，SQLite 单文件库，密码 PBKDF2-HMAC-SHA256 加盐存储，Bearer token 鉴权，接口文档见 `docs/api.md`、数据库文档见 `docs/database.md`。
- **规范**：根目录 `.editorconfig` 统一缩进与换行（html/js/css 2 空格、py 4 空格、UTF-8、LF）。

### 主题色变量（各页保持一致）

```css
--bg #ffffff  --panel #ffffff  --line rgba(0,0,0,.10)
--green #7CBD3F  --green2 #3E7B2C  --text #333333  --dim #9AA0A0
--orange #E8962A  --blue #4C7FE0  --purple #8A5AC8
--teal #2E9A8B  --red #E0603A
```

## 四、目录结构

```
代码/
├── index.html                  # 一级页面：网站首页
├── login.html                  # 入驻页：登录MC百科
├── register.html               # 入驻页：注册（加入MC百科）
├── tools.html                 # 二级页面：实用工具导航
├── achievement-generator.html  # 二级页面：成就生成器
├── calendar.html              # 二级页面：我的世界黄历
├── servers.html               # 二级页面：找服玩（服务器列表）
├── modpacks.html              # 二级页面：整合包检索
├── features.html              # 二级页面：MOD 特性警示
├── community.html             # 二级页面：百科社群
├── mystic-code.html           # 二级页面：神秘代码
├── thaumcraft-helper.html     # 二级页面：神秘时代研究助手
├── dictionary.html             # 二级页面：模组翻译参考词典
├── decide.html                # 二级页面：遇事不决（随机决策）
├── detail.html                 # 三级页面：模组详情（?id= 传参，优先读 SQLite）
├── modlist.html                # 二级页面：模组列表（分类/版本/关键词检索 + 分页）
├── profile.html               # 个人设置：我的
├── admin.html                  # 后台管理：数据看板 + 内容/用户/评论/分类管理
├── assets/
│   ├── data/                  # 本地 mock 数据（后端未启动时回落使用）
│   ├── js/                    # ai-assistant / ai-index / admin-pro / admin-dash
│   ├── logreg/                # 入驻页背景图、动态 Logo 与会员头像墙
│   ├── iconfont/              # 本地图标字体
│   ├── fontawesome/           # 本地 Font Awesome 图标资源
│   ├── modpack/               # 整合包封面
│   ├── review/                # 评论头像
│   ├── intro/                 # 介绍页素材与用户头像
│   └── …（其余分类图片目录）
├── server/                     # 后端：Flask + SQLite（见第七节）
│   ├── app.py                  # 29 个 REST 接口
│   ├── db.py                   # 建表、种子导入、密码哈希
│   ├── llm.py                  # 大模型调用与站内检索回落
│   ├── schema.sql              # 建表语句
│   ├── requirements.txt        # Flask / requests
│   └── data/mcmod.db           # SQLite 库文件（首次启动自动生成，不入库）
├── docs/                       # 交档文档：api.md / database.md / prompts.md
├── .editorconfig               # 编辑器统一规范
├── _dev/                      # 开发过程归档（不参与站点运行，可不纳入提交）
│   ├── scripts/               # 开发期构建与校验脚本
│   ├── logs/                  # 构建/校验日志
│   ├── data/                  # 中间数据 JSON
│   ├── original-site/         # 原站页面与样式残留（仅作对照）
│   ├── backup-pages/          # 旧版整页备份
│   ├── requirements/          # 大作业要求原文
│   ├── screenshots/           # 开发期测量与核对截图
│   ├── backups/               # 更早的整体备份
│   ├── downloads/             # 开发期下载的字体包
│   └── misc/                  # 其他临时文件
└── README.md
```

> `_dev/` 只是开发过程的留档，不包含任何页面运行所需的资源；部署或提交项目时只需保留 17 个 HTML 页面、`assets/` 与 `README.md`。

## 五、页面清单与层级

| 页面 | 文件 | 层级 | 主要内容 |
| --- | --- | --- | --- |
| 网站首页 | `index.html` | 一级页面 | 导航、教程帖列表、最受欢迎、版本检索、热门标签、贡献榜、社群动态 |
> 全站 17 个页面页脚已统一：左侧为原站动态史莱姆 Logo（`assets/logreg/logo_dynamic.gif`，265×172，36 帧 GIF）+ 品牌简介，右侧为百科导航/关于百科/关注百科/联系百科四列链接；<1279px 自动单列堆叠。

| 登录（入驻） | `login.html` | 入驻页 | 背景图双卡布局、会员头像墙、用户名/密码校验与登录、页脚动态史莱姆 Logo |
| 注册（入驻） | `register.html` | 入驻页 | 用户名、邮箱与邮箱验证码、密码、人机验证码校验与注册、页脚动态史莱姆 Logo |
| 实用工具 | `tools.html` | 二级页面 | 工具入口导航 |
| 成就生成器 | `achievement-generator.html` | 二级页面 | 成就卡面生成 |
| 我的世界黄历 | `calendar.html` | 二级页面 | 日期与趣味运势 |
| 找服玩 | `servers.html` | 二级页面 | 服务器列表与筛选 |
| 整合包检索 | `modpacks.html` | 二级页面 | 整合包卡片网格与检索 |
| MOD 特性警示 | `features.html` | 二级页面 | 模组特性/兼容性提示 |
| 百科社群 | `community.html` | 二级页面 | 社群动态、轮播、贡献排行 |
| 神秘代码 | `mystic-code.html` | 二级页面 | 代码线索解谜工具 |
| 神秘时代研究助手 | `thaumcraft-helper.html` | 二级页面 | 研究笔记辅助 |
| 翻译参考词典 | `dictionary.html` | 二级页面 | 模组术语对照检索 |
| 遇事不决 | `decide.html` | 二级页面 | 随机决策器与短评墙 |
| 模组列表 | `modlist.html` | 二级页面 | 分类/版本/关键词检索、卡片网格与分页，卡片进站内详情 |
| 模组详情 | `detail.html` | 三级页面 | `?id=` 传参；id=2021 机械动力为完整深度页，其余模组为接口简版；推荐整合包、用户评论 |
| 我的 | `profile.html` | 个人设置 | 个人资料与收藏 |
| 后台管理 | `admin.html` | 后台管理 | 数据看板（4 KPI + 3 张图）、内容/用户/评论/分类四表管理与审核 |

## 六、本地 mock 数据与 fetch 接口

主要数据（首页、栏目首页、内容页面）使用本地 mock JSON，共 **4 处**，页面通过 `fetch` 访问对应 JSON 后重建 DOM。

| 页面 | 接口文件 | 数据条数 | 主要字段 |
| --- | --- | --- | --- |
| `index.html` | `assets/data/posts.json` | 21 条教程帖 | `title`、`href`、`score`、`tags[{text,href}]`、`more` |
| `modpacks.html` | `assets/data/modpacks.json` | 32 条整合包 | `cover`、`alt`、`name`、`ename`、`tip` |
| `detail.html` | `assets/data/detail.json` | 推荐 3 + 评论 2 | `recommend[{cover,name,rate}]`、`comments[{avatar,author,time,text}]` |
| `admin.html` | `assets/data/admin_posts.json` | 6 条审核记录 | `title`、`type`、`author`、`date`、`status`、`statusText`、`actions` |

数据加载采用统一封装：

```js
async function msyjLoad(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
```

> 说明：在 `file://` 协议下直接双击打开 HTML 时，浏览器会对本地 JSON 的 `fetch` 发起 CORS 拦截（origin 为 `null`）；因此请按第七节通过本地 HTTP 服务运行。各页面同时保留了内联兜底内容，便于无服务环境下查看版式。

> 后端启动后，模组列表、详情页、后台四张管理表与看板全部改由 SQLite 接口供数，上面 4 份 JSON 只作为接口不可用时的回落数据。

## 七、安装与运行指南

### 环境要求

- 任意现代浏览器（Edge / Chrome 等）
- Python 3.10+（前端静态服务与后端均用 Python）
- 后端依赖：`pip install -r server/requirements.txt`（Flask 3.x、requests）

### 启动步骤

**第一步 · 启动后端（端口 5000）**

```bash
cd 代码
pip install -r server/requirements.txt
python server/app.py
```

首次启动会自动生成 `server/data/mcmod.db`、建表并导入种子数据，控制台打印 `[db] ready, seeded = True`。

**第二步 · 启动前端静态站（端口 8765）**

另开一个终端，在同一目录下：

```bash
python -m http.server 8765 --bind 127.0.0.1
```

**第三步 · 浏览器访问**

```
http://127.0.0.1:8765/index.html
```

### 演示账号

| 账号 | 密码 | 角色 | 说明 |
| --- | --- | --- | --- |
| `admin` | `123456` | admin | 可进入后台管理、审核、增删改 |
| `student` | `123456` | user | 可登录前台，进入后台会提示无权限 |

### 接口前缀与文档

接口统一前缀 `http://127.0.0.1:5000/api`，完整清单与请求/响应示例见 [`docs/api.md`](docs/api.md)，数据库结构与测试数据见 [`docs/database.md`](docs/database.md)。

### 可选 · 接入大模型

复制根目录 `.env.example` 为 `.env`，填入 `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` 后重启后端，站内 AI 助手会改由大模型回答（响应 `source=llm`）；不配置时自动回落站内 SQLite 检索（`source=local`），功能不中断。

### 为什么必须走 HTTP 服务

页面中的 `fetch` 读取本地 `assets/data/*.json`，受浏览器同源策略限制：以 `file://` 直接打开页面时请求会被拦截，数据无法加载。通过 `http.server` 等本地静态服务提供页面与 JSON，即可正常触发接口请求并渲染数据。

## 八、命名规范

- **布局选择器**：个人自定义的 `id` / `class` 以姓的拼音前缀 `meng-` 开头。全站骨架容器已统一加前缀，覆盖 18 页共享的头部、主体、页脚共 26 个类：`meng-top-nav`、`meng-frame`、`meng-inner`、`meng-navs`、`meng-top-right`、`meng-search-wrap`、`meng-search-dropdown`、`meng-pulldown-nav`、`meng-def-nav`、`meng-nav-tools`、`meng-nav-tools-panel`、`meng-nav-mp`、`meng-nav-mp-panel`、`meng-logo`、`meng-dropdown-wrap`、`meng-dropdown`、`meng-main`、`meng-main-col`、`meng-content`、`meng-content-main`、`meng-footer`、`meng-foot-main`、`meng-foot-brand`、`meng-brand-logo`、`meng-brand-desc`、`meng-foot-links`、`meng-copy-line`、`meng-foot-sub`。业务类（卡片、列表项、状态类）沿用原站缩写的短类名，便于与原站结构对照。
- **改名方式**：`_dev/scripts/prefix_layout.py` 一次性同步 HTML 属性、`<style>` 选择器、`<script>` 选择器字符串三处，幂等可重复执行；改后 `_dev/check_layout.py` 校验容器宽度 1200、导航高 49、下拉与页脚交互均正常。
- **变量与函数**：使用有意义的驼峰命名（如 `msyjLoad`、`msyjEsc`、`switchTab`），避免无意义的单字母或拼音缩写堆砌。
- **文件与目录**：页面文件使用英文名，图片等资源按模块放入独立目录，不使用中文目录名与中文文件名。
- **实名标注**：每页标题或文件注释中含完整学号 `24001010430` 与姓名 `孟思颐佳`。

## 九、主要 JavaScript 交互效果

- 导航菜单悬停下拉与联动展开
- 标签页切换（`switchTab`）
- 操作结果提示（`toast`）
- 社群内容轮播（`show` / `next` / `restart`）
- 列表检索与字母索引筛选
- 随机决策生成器（面数增减、权重随机）
- 用户头像懒加载与加载失败占位兜底
- 后台审核记录的通过 / 驳回演示操作
- 登录图形验证码（canvas 绘制 + 点击刷新）
- 后台表格分页（表头固定，只切换行）
- 数据看板图表（横向条形 / 竖向柱状 / SVG 折线，随接口数据重绘）
- 详情页按 URL 参数渲染与 404 兜底
- 站内 AI 助手（悬浮面板、逐字打字机、多轮对话）

## 十、资源与合规说明

- 页面使用的图片、CSS、JavaScript、字体均来自本地 `assets/`，不请求外部网络资源。
- 未使用表格布局、Bootstrap、Flash、jQuery、Vue、React、Tailwind 等未经审核的技术。
- 站点内图片为本地素材，未将带文字的整屏截图作为网站配图使用。

## 十一、后台管理与数据看板

### 登录与鉴权

- `login.html` 提交前先本地校验 4 位图形验证码（canvas 生成，字符集剔除 O/0/I/1，点击刷新），再 `POST /api/login`；成功后把 `{name, role, token}` 写入 `localStorage`/`sessionStorage`。
- `assets/js/admin-pro.js` 作为后台闸门：无登录记录 → 遮罩并 1.5 秒后跳登录页；`role` 不是 admin → 显示无权限；带真实 token 时调 `GET /api/me` 复核，返回 401 则清态跳登录。
- 后端不对 token 的接口返回 401，非管理员返回 403。

### 数据看板

菜单「数据看板」下四类图表，全部用原生 DOM/SVG 绘制，未引入图表库：

| 区域 | 数据来源 | 形式 |
| --- | --- | --- |
| 顶部 KPI | `/api/stats/overview` | 收录模组总数 / 待审核内容 / 注册用户 / 分类数量，附更新时间 |
| 分类分布 | `/api/stats/cats` | 横向条形，按收录数降序 |
| 版本分布 | `/api/stats/vers` | 竖向柱状，取前 10 个版本 |
| 评论趋势 | `/api/stats/trend` | SVG 折线，近 6 个月 |

### 四张管理表

内容（posts）、用户（users）、评论（comments）、分类（cats）均由接口分页拉取，`data-remote` 标记让前端分页逻辑跳过这些表，改由 `admin-dash.js` 自建分页器；行内「通过 / 驳回 / 删除」调用对应 `PUT` / `DELETE` 接口，成功后重载表格与 KPI。其余静态表仍走前端分页（每页 4 行，表头固定）。

## 十二、站内 AI 助手（百科小助手）

全站右下角的悬浮助手。**问答走三层**：优先调用后端 `/api/chat`（配置了 Key 时由大模型生成，`source=llm`）→ 后端未配 Key 时由服务端在 SQLite 中检索（`source=local`）→ 后端未启动时回落前端本地规则引擎。任一环节不可用都不会让功能中断，也不会编造站内没有的模组。

### 能力边界

| 意图 | 示例问法 | 行为 |
| --- | --- | --- |
| 分类 / 版本筛选 | 「1.20 有什么科技模组」「1.12.2 的冒险模组」 | 在 382 条模组中过滤，列出前 5 条并给出「查看全部 N 个」跳 `modlist.html?cat=&mcver=&key=` |
| 模组检索 | 「机械动力怎么样」「ae2」「Create」 | 名称命中的条目优先，附简介、分类、支持版本与原站搜索入口 |
| 页面导航 | 「合成表在哪」「服务器怎么进」「个人信息在哪改」 | 直接跳到对应页面并说明用途 |
| 兜底 | 站内确实没有的（如「加氟」） | 明确回答"没收录"，给出站内搜索与原站全文搜索两个入口，不编造模组 |

### 实现要点

**前端**（`assets/js/ai-assistant.js`）

- `ask()` 先 `POST /api/chat`，带上最近 6 轮对话作为上下文；15 秒超时或请求失败即回落本地规则引擎 `reply()`，用户侧只表现为答得慢一点。
- 本地规则引擎：中文 2-gram 切分 + 字段加权（名称 6 / 英文名 3~5 / 简介 2）+ 单字停用词剥离，名称命中与简介命中分开判定，避免把"简介里提过"当成"有这个模组"。
- 意图顺序：自我介绍 → 机械动力深答 → 强导航词（≥3 字）→ 分类/版本筛选 → 名称命中 → 短导航词 → 简介弱命中 → 兜底。
- 索引文件 `assets/js/ai-index.js` 由 `_dev/scripts/build_ai_index.py` 从 `modlist.json`（382 条）与 `detail.json`（机械动力深数据）生成，约 67 KB，以 `window.MC_AI` 加载，不用 `fetch`，因此 `file://` 双击打开同样可用。
- 界面自包含注入（`#mcAiBall` + `#mcAiPanel`），样式全部以 `#mcAi` / `.mcai-` 前缀隔离；支持 Esc 关闭、移动端自适应、`prefers-reduced-motion` 降级。各页仅在 `</body>` 前加两行 `<script src>`，由 `_dev/scripts/inject_ai.py` 批量注入（幂等，带 `<!--mc-ai-->` 标记）。

**后端**（`server/llm.py` + `POST /api/chat`）

- 读项目根 `.env` 的 `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL`，调 OpenAI 兼容的 `/chat/completions`；系统提示词约束"简体中文、150 字内、优先给站内相对链接、不确定就直说没收录"。
- 无 Key 时用 SQLite 做站内检索（按名称、英文名、简介匹配），响应 `source` 字段标明来源，便于评分时确认调用链真实存在。
- 公开仓库只提交 `.env.example`，`.env` 已加入 `.gitignore`，密钥不入库。

