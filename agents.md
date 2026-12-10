# agents.md · 项目协作说明

> 学号：24001010430　姓名：孟思颐佳
> 本文件面向接手本项目的 AI 代理或开发者，说明项目是什么、怎么跑、改代码要守哪些约定。

## 一、项目是什么

《高级网页设计 I》三级项目：复刻 MC百科（mcmod.cn）PC 站。18 个自包含 HTML 页面 + 本地静态资源 + 一个 Flask + SQLite 后端。选题与评分要求见课程大纲，交付物清单见 README 第「提交清单」节。

- 仓库：`git@github.com:Yiizem/mcmod-clone.git`（main 分支）
- 前端只依赖浏览器；后端只依赖 Python 3 + Flask + requests
- 不使用 Bootstrap / jQuery / Vue / React / Tailwind，不使用表格布局，不引外网 CDN

## 二、目录与职责

| 路径 | 职责 |
| --- | --- |
| `*.html`（18 个） | 每页自包含：样式内联在 `<style>`、脚本内联在 `<script>`，不拆外链 css/js |
| `assets/data/*.json` | 静态数据，后端不可用时的回落数据源 |
| `assets/js/ai-assistant.js` | 全站悬浮助手 UI + 本地规则引擎 |
| `assets/js/ai-index.js` | 由脚本生成的模组索引（`window.MC_AI`），不用 fetch |
| `assets/js/admin-pro.js` | 后台鉴权门 + 静态表前端分页 |
| `assets/js/admin-dash.js` | 后台数据看板图表 + 四张远程表渲染与接口操作 |
| `server/app.py` | Flask 应用，29 个 REST 接口，统一 `{code,data}` 返回 |
| `server/db.py` | 建表、种子导入、PBKDF2 密码哈希 |
| `server/llm.py` | 调用 OpenAI 兼容接口；无 Key 时回落 SQLite 检索 |
| `server/schema.sql` | 建表语句（唯一权威结构定义） |
| `server/data/mcmod.db` | SQLite 库文件，首次启动自动生成，**不入库** |
| `docs/` | 交档文档（api / database / prompts） |
| `_dev/` | 开发期脚本与截图，**已 gitignore**，不参与运行 |

## 三、本地运行

```powershell
# 1) 后端（5000）
pip install -r server/requirements.txt
python server/app.py            # 首次启动自动建库导种子

# 2) 前端（8765），另开窗口
python -m http.server 8765 --bind 127.0.0.1

# 3) 浏览器
http://127.0.0.1:8765/index.html
```

演示账号：`admin / 123456`（管理员）、`student / 123456`（普通用户）。

**必须走 HTTP 服务**：页面用 `fetch` 读本地 JSON，`file://` 下会被 CORS 拦截（个别页面有内联兜底，但数据接口不可用）。

## 四、改代码要守的约定

1. **骨架类名带 `meng-` 前缀**：头部、主体、页脚共 26 个布局容器已统一加前缀（`meng-top-nav`、`meng-frame`、`meng-main`、`meng-footer` 等）。新增布局容器沿用 `meng-`；业务类保持原站短名（`card`、`def-nav` 之外的 `td`、`on` 等不擅自改名）。
2. **改类名必须三处同步**：HTML `class` 属性、`<style>` 选择器、`<script>` 里的选择器字符串。用 `_dev/scripts/prefix_layout.py` 批量处理，别手改。
3. **实名标注**：每页 `<head>` 注释含学号与姓名，改页面别删。
4. **18 页共享的头部/页脚结构一致**：新增菜单项要 18 页同步，否则导航长度不齐。
5. **接口优先、mock 兜底**：前端请求后端失败必须回落到 `assets/data` 或 `FALLBACK` 常量，不能白屏。
6. **后台行操作用 `data-act` 前缀区分**：静态表演示用 `pass/reject/del`，接口操作必须用 `api-pass/api-reject/api-del`，否则会命中旧的演示逻辑。
7. **数据字段名不统一是有意的**：`ai-index.js` 用短名 `{id,n,e,i,c,v}`，`modlist.json` 用全名 `{id,name,ename,intro,cats,vers}`。消费 `MC_AI.mods` 的代码必须用短名。
8. **不要引入第三方运行时依赖**：图表用原生 DOM/SVG（见 `admin-dash.js`），图标用本地 `assets/iconfont` 与 `assets/fontawesome`。

## 五、验证方式（改完必跑）

```powershell
python _dev/_regress.py        # 18 页：预期 pages: 18 / ALL CLEAN: 0 error, 0 404
python _dev/check_api.py       # 后端 30 项接口自测，预期 FAILS: 0
python _dev/check_layout.py    # 骨架类与导航/页脚交互
python _dev/check_detail_id.py # 详情页 ?id= 四例 + 列表点击数
python _dev/check_dash.py      # 后台看板与分页
```

`_dev/scripts/git_push.ps1` 用于提交推送（git 不在 PATH，脚本内部用 `E:\Git\cmd\git.exe`）。

## 六、已知坑

- `ai-index.js` 在 `</body>` 前加载，body 中部的脚本执行时 `window.MC_AI` 还不存在——详情页用 50ms 轮询等它，别改成同步读取。
- `detail.html` 的整个渲染逻辑在一个 IIFE 里，`?id=` 分支必须 `return`，否则会继续渲染机械动力。
- 后台 `.meng-table` 是扁平 grid，`.th` 与 `.td` 平级，分页只能切 `.td` 的 display，不能整块隐藏。
- 图表条形图 `.fill` 必须 `display:block` 才有高度（inline 元素设 height 无效）。
- 折线图 Y 轴上限乘了 1.15，是为了给顶点数字留余量，别「化简」掉。
- 同时开两个 msedge 自动化实例会出现 `ERR_NO_BUFFER_SPACE` 假失败，跑 Playwright 前确认只开一个。

## 七、数据库

- 结构以 `server/schema.sql` 为准，改表要同步 `db.py` 的种子导入与 `docs/database.md`。
- 密码用 `pbkdf2_hmac('sha256', pwd, salt, 100000)`，盐 8 字节随机十六进制；不要改成 md5/sha1。
- 重置数据库：删掉 `server/data/mcmod.db*` 后重启后端即可重建。
