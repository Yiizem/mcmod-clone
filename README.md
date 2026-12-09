# MC百科（mcmod.cn）PC 站点复刻

> 《高级网页设计 I》三级项目 · 期末大作业

## 一、项目简介

本项目以国内最大的 Minecraft 中文 MOD 百科站点 **MC百科（mcmod.cn）** 的 PC 首页及周边栏目为参考，使用原生代码从零复刻完成。站点覆盖首页、栏目检索、模组详情、个人中心与后台审核等典型页面，包含教程帖、整合包、服务器、社群动态、模组特性警示、翻译词典及若干实用小工具等模块。

- **选题**：PC 网站模仿与设计（非手机 APP / 小程序）
- **页面数量**：17 个交付页面
- **开发方式**：原生 HTML5 + CSS3 + 原生 JavaScript（ES6），未使用 Bootstrap、jQuery、Vue、React、Tailwind 等第三方框架或 UI 库

## 二、学生信息

| 项目 | 内容 |
| --- | --- |
| 学号 | 24001010430 |
| 姓名 | 孟思颐佳 |
| 课程 | 高级网页设计 I |

每个页面的网页标题或文件注释中均包含完整的学号与姓名。

## 三、技术架构

- **结构**：HTML5 语义化标签，单页自包含，页面内联本页所需 CSS 与 JavaScript。
- **样式**：CSS3（Flex / Grid 布局、CSS 变量主题色、响应式断点），样式表与脚本不拆分为外链文件。
- **脚本**：原生 ES6（`async/await`、`fetch`、模板字符串、DOM 重建），函数与变量命名见名知义。
- **图标**：本地 `assets/iconfont`（自定义 iconfont 字体）与本地 `assets/fontawesome`，无外网字体图标请求。
- **资源本地化**：图片、样式、脚本、字体全部存放在本地 `assets/` 目录，页面不引用网络图片、网络 CSS、网络 JS 或网络字体；外链仅用于跳回原站的演示入口链接。
- **数据**：首页、栏目页、内容页的主要数据由本地 mock JSON 提供，通过 `fetch` 访问并重建页面 DOM（详见第六节）。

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
├── detail.html                 # 三级页面：模组详情
├── profile.html               # 个人设置：我的
├── admin.html                  # 后台管理：内容审核
├── assets/
│   ├── data/                  # 本地 mock 数据（fetch 接口）
│   ├── logreg/                # 入驻页背景图、动态 Logo 与会员头像墙
│   ├── iconfont/              # 本地图标字体
│   ├── fontawesome/           # 本地 Font Awesome 图标资源
│   ├── modpack/               # 整合包封面
│   ├── review/                # 评论头像
│   ├── intro/                 # 介绍页素材与用户头像
│   └── …（其余分类图片目录）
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
| 模组详情 | `detail.html` | 三级页面 | 推荐整合包、用户评论 |
| 我的 | `profile.html` | 个人设置 | 个人资料与收藏 |
| 后台管理 | `admin.html` | 后台管理 | 内容审核列表与通过/驳回操作 |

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

## 七、安装与运行指南

### 环境要求

- 任意现代浏览器（Edge / Chrome 等）
- Python 3（用于启动本地静态 HTTP 服务；如需在其他静态服务器下运行亦可）

### 启动步骤

1. 将整个 `代码/` 目录拷贝到本地，保持目录结构不变。
2. 在该目录下启动本地 HTTP 服务：

   ```bash
   python -m http.server 8765
   ```

3. 浏览器访问：

   ```
   http://localhost:8765/index.html
   ```

### 为什么必须走 HTTP 服务

页面中的 `fetch` 读取本地 `assets/data/*.json`，受浏览器同源策略限制：以 `file://` 直接打开页面时请求会被拦截，数据无法加载。通过 `http.server` 等本地静态服务提供页面与 JSON，即可正常触发接口请求并渲染数据。

## 八、命名规范

- **布局选择器**：个人自定义的 `id` / `class` 以姓的拼音前缀 `meng-` 开头（如 `meng-rel`、`meng-rel-item`、`meng-comment`、`meng-table`）；页面沿用原站通用的业务缩写类名保持不变。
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

## 十、资源与合规说明

- 页面使用的图片、CSS、JavaScript、字体均来自本地 `assets/`，不请求外部网络资源。
- 未使用表格布局、Bootstrap、Flash、jQuery、Vue、React、Tailwind 等未经审核的技术。
- 站点内图片为本地素材，未将带文字的整屏截图作为网站配图使用。

## 十一、站内 AI 助手（百科小助手）

全站右下角的悬浮助手，**纯前端实现、零外部请求、离线可用**，回答内容全部来自站内已收录数据，不调用任何在线大模型接口（公开仓库不放 API Key）。

### 能力边界

| 意图 | 示例问法 | 行为 |
| --- | --- | --- |
| 分类 / 版本筛选 | 「1.20 有什么科技模组」「1.12.2 的冒险模组」 | 在 382 条模组中过滤，列出前 5 条并给出「查看全部 N 个」跳 `modlist.html?cat=&mcver=&key=` |
| 模组检索 | 「机械动力怎么样」「ae2」「Create」 | 名称命中的条目优先，附简介、分类、支持版本与原站搜索入口 |
| 页面导航 | 「合成表在哪」「服务器怎么进」「个人信息在哪改」 | 直接跳到对应页面并说明用途 |
| 兜底 | 站内确实没有的（如「加氟」） | 明确回答"没收录"，给出站内搜索与原站全文搜索两个入口，不编造模组 |

### 实现要点

- 索引文件 `assets/js/ai-index.js` 由本地脚本 `_dev/scripts/build_ai_index.py`（开发脚本，未入库）从 `modlist.json`（382 条）与 `detail.json`（机械动力深数据）生成，约 67 KB，以 `window.MC_AI` 变量形式加载，**不用 `fetch`**，因此 `file://` 双击打开同样可用。
- 交互逻辑在 `assets/js/ai-assistant.js`：中文 2-gram 切分 + 字段加权（名称 6 / 英文名 3~5 / 简介 2）+ 单字停用词剥离，名称命中与简介命中分开判定，避免把"简介里提过"当成"有这个模组"。
- 意图顺序：自我介绍 → 机械动力深答 → 强导航词（≥3 字）→ 分类/版本筛选 → 名称命中 → 短导航词 → 简介弱命中 → 兜底。
- 界面自包含注入（`#mcAiBall` + `#mcAiPanel`），样式全部以 `#mcAi` / `.mcai-` 前缀隔离，不影响各页原有样式；支持 Esc 关闭、移动端自适应、`prefers-reduced-motion` 降级。
- 各页面仅在 `</body>` 前新增两行 `<script src>`，由本地脚本 `_dev/scripts/inject_ai.py` 批量注入（幂等，带 `<!--mc-ai-->` 标记）。
