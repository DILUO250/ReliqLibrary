# 遗迹图书馆 · 开发规范

>
> 文中 **必须 / 禁止 / 应当** 遵循 [RFC 2119](https://www.ietf.org/rfc/rfc2119.txt) 语义。
> 本规范适用于 `reliqLibrary/` 新项目（自 2026-09 重建起）。

---

## 0. 一句话总纲

**后端 SQLite 是唯一数据源，前端是纯消费方。** 任何把领域数据塞回前端静态文件、用"补丁文件"覆盖原始数据、或绕过后端直写前端源码的做法，都是本规范明确禁止的回归行为。

---

## 1. 数据架构

### 1.1 数据流向（必须）

```
SQLite (backend/data/library.db)
   │  better-sqlite3, WAL, 自动迁移
   ▼
Fastify 路由 (backend/src/routes + backend/src/features/*)
   │  /api/<table>  generic CRUD
   │  /api/<table>/reorder  批量排序
   │  /api/pvz/*  素材与云端同步（feature 层）
   ▼
前端 fetch (frontend/src/app/services/api.ts)
   │
   ▼
Pinia store (app/stores/*、features/*/store/*)
   │  内存缓存 + 组装为视图形态
   ▼
Vue 视图 (features/*/views, features/*/components)
```

- **领域数据必须落库**：凡是会被运营/玩家读到、且需要运行时编辑的内容（词条、楼层、馆员、卡牌、植物……），**禁止**以前端 `.ts`/`.json` 静态文件为权威源。
- **前端只做消费**：视图通过 `api.list/get/create/update/remove` 拿数据，经 Pinia store 缓存后渲染。前端**不得**直接 `import` 任何领域数据 JSON/TS 作为展示源。
- **历史种子源已全部退役（2026-09 二次收敛）**：手写术语种子 → `_trash/seed-terms-2026-09/`；`seed/data.ts`/`syncSeed.ts`/`importPvz.ts`/`importCT2/34.ts`/`pvzwiki/data/*.json` → git 历史（见 `_trash/README.txt`）。现行体系：**一切数据落库，备份自动跟随**（§2.3 快照 + `termSeed.generated.ts`）；`frontend/.../pvzwiki/data/*.ts` 例外保留——它们是纯 store 形态适配层（≤28 行转发壳），不含数据本体。若确需新的一次性导入脚本，把种子文件放对应 feature 的 `data/` 下并用 `new Function('p','return import(p)')` 动态加载（避免 backend tsc rootDir 报错），**导入完必须退役**，禁止"跑完即弃"的注释骗人。

### 1.2 表与类型（应当）

- 新增表：先在 `backend/src/db/schema.ts` 的 DDL 里建表，再 push 进 `TABLES` 常量数组 → generic CRUD 自动产出 `/api/<table>` 全套端点。
- 对应的 TS 接口加在 `shared/src/` 的对应领域文件（数据库记录通常放 `records.ts`；`index.ts` 统一导出）。表列名与接口字段名保持一致（snake_case 表名，列名按需 camelCase 亦可，但同一张表内**必须**统一）。
- SQLite 关键字列名（如 `desc`、`order`、`key`）**应当**改用非保留词（`description`、`sortOrder`、`keyCode`），避免 generic CRUD 的 `${col}` 拼接踩坑。
- 外键约束**应当**写 `REFERENCES ... ON DELETE CASCADE`（如 `term_entries.sectionId`）；若业务要"级联置空"而非删除，则不靠 DB 外键，改在路由 DELETE 钩子里处理（见 §3.3）。

### 1.3 JSON 列约定（应当）

数组/对象类字段以 JSON 字符串存入 TEXT 列，列名语义清晰即可（如 `tags`、`format`、`sheet`）。前端 store 负责 `JSON.parse`/`JSON.stringify` 往返。**禁止**为此类字段单独建关联表——除非该字段会被独立查询/索引。

---

## 2. 后端路由

### 2.1 Generic CRUD（必须沿用）

`backend/src/routes/index.ts` 的 `registerRoutes` 已为 `TABLES` 中每张表自动注册：

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/<table>` | 列表 |
| GET | `/api/<table>/:id` | 单条 |
| POST | `/api/<table>` | 新建 |
| PUT | `/api/<table>/:id` | 更新 |
| DELETE | `/api/<table>/:id` | 删除 |

- **禁止**为已覆盖的表再手写一套重复端点。需要特殊行为时，在循环内按表名分支加钩子，而非新开路由。
- `columnsOf(table)` 内含 `TABLES.includes` 白名单断言——**必须**保持。任何把动态参数拼进 `${table}` 或 `${col}` 的做法都要先过白名单，**禁止**直接拼用户输入（SQL 注入）。
- **feature 专属端点**放 `backend/src/features/<模块>/` 下各自的注册函数（如 `features/armarium/projects/pvz/artRoutes.ts` 的 `/api/pvz/*`），由 `routes/index.ts` 统一挂载。**禁止**把某个 feature 的业务路由塞进通用层。

### 2.2 批量排序端点（应当复用）

需要拖拽排序的表**应当**加 `POST /api/<table>/reorder`，body 为 `[{id, sortOrder}]`，后端单 transaction 内 UPDATE 全部。**禁止**在前端循环发 N 次 PUT —— 既慢又留下半改的乱序态。

模板见 `routes/index.ts` 中 `floors`/`librarians` 的 reorder 实现。

### 2.3 数据备份与恢复脚本（必须）

一次性数据迁移脚本放 `backend/src/scripts/migrations/`，通过根 `package.json` 暴露为 npm script。

**数据流方向（2026-09 掉头，必须遵守）**：SQLite 是唯一权威源，一切"种子"都是库的**备份产物**，不是数据源。历史上术语数据从 Word 文档一次性硬编码进 TS 种子，导入者误把搬家当定型，种子长期过时、行丢失时复活错误值（月笼 幽灵→妖精 事故）。现行体系：

- **自动备份**：任何 `/api/*` 写请求成功后，`routes/index.ts` 的全局 `onResponse` 钩子调度 `db/backupScheduler.ts` 防抖导出（后台运行，失败静默重试+日志，不影响请求）：
  - `backend/data/db-snapshot.json`——`TABLES` **全部表**的实时 JSON 快照（临时文件 + rename 原子落盘）；
  - `frontend/src/features/turris/terms/data/termSeed.generated.ts`——库内术语表的 git 提交级生成种子，**文件头标注自动生成、禁止手改**。
  - 前端经 `GET /api/backup/status`（版本号）在右上角提示"数据已备份"。
- **手动全量导出**：`npm run export:snapshot`（等价于后台备份的一次性触发）。
- **恢复**：`import:terms` 从生成种子**合并恢复**术语表（新机引导/灾难恢复用，平时不需要跑）；术语表之外的恢复靠 git（`library.db`/快照均入库）。

历史条款（仍然有效的安全语义，2026-09 事故后确立）：恢复脚本**禁止**"先 DELETE 再重灌"运营数据，合并式导入**必须**遵守：
  1. 导入前自动备份目标表到 `backend/data/<表>-backup-<时间戳>.json`；
  2. 只增不改：种子有库无 → INSERT；库有 → **不碰**（最多补标记列）；库有种子无 → 原样保留（用户删过/挪过组是运营决定，禁止复制旧位置回来）；
  3. 同分区内**同名即已存在**（查重按词条名，不按"分组+名字"——渲染器按名建索引，重名会互相覆盖）；
  4. 导入后自检（在事务内做）：备份中每条已存在记录的最终值必须与导入后一致，漂移即 throw 回滚。
- 全量重灌（清空重建）必须显式 `--reset` 旗标 + 强制先自动备份；没有旗标 = 合并模式。
- 纯初始化表（首次建库的种子数据）可保留 DELETE+重灌语义（如 `seed.ts --reset`），但它**必须**被明确标注为"清库重建"命令。

### 2.4 数据库重建（必须）

**没有可编辑的种子文件**——`seed/data.ts`（一次性迁移化石）已于 2026-09 删除。`seed:reset` 的唯一合法语义：**事务内清空全部表 → 从 `backend/data/db-snapshot.json` 无损恢复**（快照由自动备份实时维护，永远与库同步，所以这是无损操作）；不带 `--reset` 旗标运行必须拒绝执行。首条记录类数据（如 PVZ 项目行）直接通过 API/词典页写入库，随快照固化——**禁止**再为"引导数据"新建手写种子文件。

### 2.5 服务端 PDF 导出（必须复用 features/pdf/，禁止另起炉灶）

导出文件的终局形态是**服务端出文件**（plans/paper-engine-promote-shared.md §导出请求路径），双段式接口：

```
① POST /api/<模块>/export/<文档>/:id   （带 x-rtl-key；同步阻塞至 PDF 就绪，返回 {id, filename}）
② GET  /api/<模块>/export/file/<UUID>  （GET 不设防；UUID 随机不可枚举 = 能力令牌；原生下载）
```

- **前端纸面渲染器 = 唯一权威渲染源（SSOT）**：后端 `features/pdf/pdfPrinter.ts` 只用 puppeteer-core 驱动本机 Chrome/Edge 加载前端 `/print` 无 UI 打印路由、等 `window.__PAPER_READY` 信号、`printToPDF`。**禁止**在后端重复实现任何分页/排版/绘制。
- 各模块的新导出端点**必须**挂在 `backend/src/features/<模块>/exportRoutes.ts` 并复用 `features/pdf/`；暂存统一走 `backend/data/export-cache/`（UUID 命名 + TTL 过期清理，已 gitignore），TTL 清理逻辑复用 exportRoutes 里的 sweepExpired 模式。
- 前端每模块一个无 UI 打印路由（`/print/<模块>/<文档>/:id`，chromeless），与预览页共用同一套纸面组件；**打印轨必须零偏移**——任何 wrapper 的上下 padding 都会把首张纸面顶出页界（一个 padding = 每页多一张 PDF，实测事故）。
- 生成依赖前端 dev server 在线（`FRONTEND_URL` 配置）；不可达时必须返回明确错误提示，禁止静默失败。

---

## 3. 数据完整性与素材治理

### 3.1 图片替换即回收（必须）

> 这是历史问题的第一道防线：旧版本上传立绘只新增文件不改旧文件，孤儿资源越积越多。

凡表含 `/art/` 图片 URL 列，其 PUT（替换/清空）与 DELETE（删行）**必须**走 `trashArt()` 回收旧文件，**禁止**让旧文件留在 `art/` 成孤儿。

**`art/` 目录按模块分治（对齐 features/ 逻辑）**：

```
art/
├─ turris/
│  ├─ librarian-portraits/   # 馆员全图（上传 + AI 生成）
│  ├─ librarian-previews/    # 馆员缩略图（裁剪产物）
│  ├─ floors/                # 楼层背景图
│  ├─ systems/               # 战斗系统页「机制说明」表格图（代码常量引用，见 §4.5，不回收）
│  ├─ card-materials/        # 精装卡牌材质（代码常量引用，assets:card-materials 生成 WebP）
│  ├─ icons/                 # 词条前缀自制图标（成品 48×48 WebP，代码常量/词条 emoji 字段引用）
│  │  └─ src/                # 图标母本原图（不进构建，`npm run icons:build` 从这里生成成品）
│  └─ _trash/                # turris 素材回收站
├─ armarium/
│  ├─ projects/<项目>/        # ★ 研究项目的资产分支（PVZ = projects/pvz/）
│  │  ├─ plants/{card,full,icon}/  # 库图（卡片图/高清立绘/家族图标），文件名按实体命名
│  │  ├─ plants/<code>.<ext>     # 用户上传立绘通道
│  │  ├─ cards/<code>.<ext>      # 卡面生成/上传通道
│  │  ├─ backgrounds/            # 内置背景库 + custom/ 自定义背景
│  │  ├─ fonts/                  # 项目专属静态资源
│  │  └─ pvzg_nav.webp           # 项目卡封面
│  └─ _trash/                # armarium 素材回收站
└─ _trash/                   # 通用回收站
```

- 上传端点按 feature 归属：`POST /api/turris/upload?kind=portrait|preview|floor`（features/turris/artRoutes.ts）、`/api/pvz/*`（features/armarium/projects/pvz/artRoutes.ts）。**禁止**新开往 art/ 顶层平铺的通道
- **文件在「保存」时才上传**（延迟上传）：选文件/裁剪只在本地暂存（File + objectURL），取消编辑即零服务器文件。服务端即时产出的通道（如 AI 生成）例外，其取消产生的孤儿由 `audit:art` 报告人工处置
- 图片列登记在 `routes/index.ts` 的 `IMAGE_COLUMNS` 常量（单一来源，`auditArt.ts` 直接 import）：`{ floors: ['artwork'], librarians: ['portrait','portraitPreview'], armarium_projects: ['cover'] }`。**新表有图片列就往这里加，漏登记 = 孤儿资源回归。**
- **词条自制图标（`art/turris/icons/`）的规格与管线（必须）**：成品**48×48、透明底、WebP**，源图放 `icons/src/`，用 `npm run icons:build` 裁边等比缩放生成（8KB/张上限，超标即报错）。理由：图标在界面上只占 1em（正文约 14px），塞 256px PNG 会让单张解码位图到 1MB、体积到 257KB，图标一多就是可见卡顿（实测一张 256.7KB PNG → 48px WebP 后 1.5KB，降 99%）。`icons/` 属**代码常量引用**目录（`termMarks.ts` 的 `I()` 规则表 + 词条 `emoji` 字段里的路径），已在 `backend/src/scripts/artAudit/turris.ts` 的 `TURRIS_CODE_REFS` 登记豁免；新增同类"代码拼路径"目录必须同样登记，否则审计必然误报孤儿。
- **现实主义卡牌材质（`art/turris/card-materials/`）**：由 `npm run assets:card-materials` 从 `draft/16.5-一级卡牌材质母版/assets/` 生成，实际使用 PNG 转 WebP，候选与备份目录不带入产品；共享纸纹 SVG 放 `shared/`。配方唯一来源为 `repentance/turris/card/realistic/materials.ts`，新增配方必须同步补素材并在 `TURRIS_CODE_REFS` 的该目录规则内引用，禁止把卡名、数值、规则正文或字段标志烘焙进材质。
- **表现主义共享纹理（`art/turris/card-materials/shared/`）**：`hatch.svg` 与 `dots.svg` 来自 17.3 草稿，由 `repentance/turris/card/expressionist/materials.ts` 引用，仅用于表现主义骰片与印刷纹理；现实主义的既有材质配方不变。新增“代码拼路径”目录必须登记，禁止把卡名、数值、规则正文或字段标志烘焙进材质。
- PVZ 用户素材（立绘/卡图/背景）的替换与删除统一走 `features/armarium/projects/pvz/artRoutes.ts` 的 `pvzTrash()` → `art/armarium/_trash/`
- `trashArt()` 回收目标跟随素材所属模块（URL 含模块段 → `art/<模块>/_trash/`，否则全局 `art/_trash/`）；只改名不删除，失败时静默保留原文件（防丢）。`_trash/` 由人工定期清理
- **DB 里的图片 URL 即最终显示路径**（`/art/...` 开头，`/art/` 之外的 URL 一律禁止入库）——2026-09 资产迁家后 PVZ 的 `/assets/...`、`/features/...` 历史前缀已全部改写，前端不存在任何路径翻译层

### 3.2 现存孤儿处置（人工，禁止自动删）

`npm run audit:art` 生成只读清单 `backend/data/art-audit/art-audit-<ts>.md`（`--json` 另出机器可读版）。脚本**绝不**自动移动或删除现有孤儿——由维护者照清单逐个决定。新模块产生的孤儿**禁止**再回头扫历史，只靠 §3.1 的钩子从源头止住。

**审计按模块分家（2026-12 重写）**：`audit:art` 全扫，`audit:art:turris`（迎书楼）/ `audit:art:armarium`（藏书阁）只扫各自那棵树。

- 内核 `backend/src/scripts/artAudit/core.ts`：引用收集与判定，与模块无关；
- 模块 `artAudit/turris.ts`、`artAudit/armarium.ts`：只声明自己那半边的代码常量引用、项目结构约定与处置建议，**禁止跨模块写规则**（旧版把 PVZ 研究项目的约定硬编进通用审计，正是"与藏书阁纠缠"的由来）；
- 入口 `auditArt.ts`：命令行与报告输出。

**判定顺序（宁判"在用"不判"孤儿"）**：DB 引用 → 项目结构约定 → 代码常量 → 孤儿。

- **DB 引用**走全表全文本列扫描（含 JSON 内的 `figures[].url`），不再依赖 `IMAGE_COLUMNS` 白名单，新表/新列自动覆盖（旧版漏掉 `supernatural_spaces.report`，10 张空间报告插图被误判）；
- **代码常量引用**必须在该模块的 `codeRefs` 登记（`turris/deck_icons`、`turris/element`、`turris/rarity`、`turris/stars`、`armarium/report/bg.png|bg2.png` 等）。**新增"代码里拼路径"的贴图目录必须登记，否则必然误报孤儿**；
- **项目结构约定**（地址由代号推算、有意不入库）写在对应模块的 `structuralRules`，如 PVZ 的 `plants/<codename>` 通道。

报告目录 `backend/data/art-audit/` 已 gitignore（只读产物，可随时重跑）。

**一键回收孤儿（只移动、不删除）**：

```bash
# 1) 预演：只打印将移动的文件与体积，不动任何文件
npm run audit:art:trash --workspace backend -- --module=turris
# 2) 确认后执行：移入 art/<模块>/_trash/（同名自动加 -2/-3，绝不覆盖）
npm run audit:art:trash:apply --workspace backend -- --module=turris
```

- `--module=turris|armarium|all` 决定扫哪半边，**不带则两边一起处理**；
- 每次执行写回滚清单 `backend/data/art-audit/trash-<ts>.json`（`from → to`），反悔照着搬回去即可；
- 回收站**不进 git**，磁盘占用要人工清空 `_trash/` 才真正释放（`rm -rf frontend/public/art/turris/_trash/*`）。

### 3.3 删除上级记录的级联策略（应当）

默认"级联置空"而非"级联删除"——保留子数据，归入"未分配"区由用户重新分配。在 `routes/index.ts` 的 `DELETE_NULLIFY_HOOKS` 登记：

```ts
const DELETE_NULLIFY_HOOKS: Record<string, { table: string; fk: string }> = {
  floors: { table: 'librarians', fk: 'floorId' },
}
```

DELETE 钩子会在删父行前 `UPDATE <子表> SET <fk> = NULL WHERE <fk> = ?`。需要"连带删除子数据"的场景**应当**改用 DB 外键 `ON DELETE CASCADE`，并在提交说明里明确理由（这是丢数据方向）。

### 3.4 词条/文案直接改库（必须）

> 这是历史问题的第二道防线：旧版本靠"覆盖脚本"检索修改区再二次渲染，原始数据从未被改变。

- 词条字体格式一律编辑 DB 原行（词典页"编辑"入口 → `PUT /api/term_entries/:id`）。`mergedFormat()` 直接返回 `entry.format`。
- **禁止**再引入任何 overrides/patch 覆盖层（旧 `sync-term-overrides.ts`/`terms:sync` 机制已弃用并删除）。种子文件中的 `termOverrides.ts` 只在导入时合并为最终值。
- 种子 JSON 与库不一致时，**以库为准反向重建种子**（`overrides.json`/`pvz-user-edits.json` 即由此而来），保证重跑导入脚本结果与库一致。

---

## 4. 前端

### 4.1 数据访问层（必须）

- 视图**禁止**直接 `fetch('/api/...')`，**必须**经 `frontend/src/app/services/api.ts` 的 `api` 对象（统一 BASE、错误处理、JSON header）。例外：PVZ 素材通道（`store/plantImage.ts`）历史上直连 `/api/pvz/*`，**允许**保留现状，新增功能仍应走 `api`。
- 跨视图共享的数据**必须**走 Pinia store（`app/stores/*` 或各 feature 的 `store/*`），store 负责 load/reload/缓存。视图 `onMounted` 调 `store.load()`，加载态展示骨架，**禁止**在视图里散落 `ref([])` + `fetch` 的样板。
- store 的 load**应当**幂等（`loaded` flag 守卫，避免重复请求）；提供 `reload()` 供编辑后刷新。

### 4.2 弹窗（必须沿用 Modal 组件）

`frontend/src/app/pages/utility/shared/Modal.vue` 是唯一的弹窗容器：`align-items: center` 居中、遮罩 `overflow-y: auto`、内容区内部滚动。**禁止**新写 `position: fixed; inset: 0` 的自制遮罩——会重蹈"视窗不居中"覆辙。需要宽弹窗传 `wide` prop。

### 4.3 术语单一源（必须遵守）

**SQLite 的 `term_sections` / `term_entries` 是术语的唯一权威源**（2026-09 术语源合并，前身项目的双轨制已废除；那次事故的直接原因正是破坏性重灌，见 §2.3 事故条款）：

- **渲染器**（`terms/core/renderer.ts`）、**插入术语面板**（`editor/TermInserter.vue`）、**卡牌编辑器表单下拉**（`CardEditor.vue` 的类型/骰子/标签候选/前缀兜底）、**机制分类下拉**（`LibrarianSheetEditor.vue` / `AnomalyEntityEditorModal.vue`）全部从 `store/terms`（Pinia）读取同一份库数据；**禁止**再从前端任何静态 TS/JSON 文件 import 词条数据。
- `term_entries.hasParam` 列标记"带参数位"词条；插入面板据此插入 `“词条” X层`（普通词条插入 `“词条”`，自带引号，渲染器立即可识别）。
- 修改术语内容/格式：词典页直接改库（PUT `term_entries`），**以库为准**；新增词条也在词典页直接建，`import:terms` 仅是新机引导/灾难恢复的合并恢复工具。
- **备份自动跟随每次写操作**（§2.3）：`db-snapshot.json` 全表快照 + `termSeed.generated.ts` 生成种子（禁止手改），右上角"数据已备份"提示。
- 原 `shared/src/terms/` 静态数据已移入 `_trash/shared-terms-2026-09/`；原 5 个手写 TS 种子已移入 `_trash/seed-terms-2026-09/`，仅作历史查证。

### 4.4 术语渲染器（异步索引，必须遵守）

`frontend/src/features/turris/terms/core/renderer.ts` 的 `renderTermText` 依赖后端术语索引（经 `store/terms` 加载 `term_sections`/`term_entries`）。调用方（如 `app/pages/{default,legacy,repentance}/turris/terms/RenderedText.vue`）**必须**：

1. `onMounted` 调 `ensureTermIndex()` 预热；
2. 用 `termIndexReady()` 做"未就绪降级为纯文本、就绪后格式化"的双态渲染。

**禁止**把 `renderTermText` 当同步函数用且不做就绪判断——索引未加载时全部词条会落 `unknown`。**禁止**把 `renderTermText` 当同步函数用且不做就绪判断。

**引号方向不敏感**：`renderTermText` 的切分器接受 `“词条”` 与 `”词条“`（Word 转档、输入法把闭合键按在前面都会产出反向引号），也接受半角 `"词条"`。修改切分逻辑时**必须**保持三件事：①反向写法仍能识别；②嵌套写法（`“共用消耗“血宴”总数”`）仍命中内层；③孤立/未闭合引号退化为普通文本，绝不吞掉后面正常的引号对。回归方法：把全库 `librarians`/`anomaly_entities`/`floors`/`anomalies` 的解析后文本过一遍旧/新切分，要求「旧能命中而新不命中」为 0。

**格式样式容错**：`terms/format.ts` 的 `formatToCss` / `readableColor` 遇到缺失或非法 `color` 必须降级（不写 `color`、交给 `.rt-term` 的 `var(--c-ink)`），**禁止**抛错——一次抛错会让整张卡面/整段被动渲染失败，表象就是"渲染器不生效"。

**合成词（渲染拼接）**：未收录的引号词会尝试拆成「词缀 + 词根」，格式一律取**词根**（`基础状态` 分区）的 format。词缀有三个来源：`机制类状态`、`基础骰子`（这两类受 `terms/core/compound.ts` 的 `MECH_AXES`/`DICE_AXES` 轴清单约束，供插入面板「专项状态」弹窗使用），以及 **`基础数值` 隐藏区（`term_sections.id = 12`，`visible = 0`）**——隐藏区词缀**不受轴清单限制**，凡 `基础状态` 里的词根都能拼（例：“火元素伤害易损” = 受到的火元素伤害+X*10%）。隐藏区词条本身仍是显式词条（“火元素伤害”照常命中自己的 format = 属性色），组合解析只在显式查表落空时兜底。新增/改名分区时**必须**同步 `renderer.ts` 的 `HIDDEN_AFFIX_SECTION` 常量。

**引注字形单一源（必须，2026-11）**：正文的 5 类引注字形只在 `shared/src/marks.ts` 定义一次——四类三重引注 `『『『』』』`/`「「「」」」`/`〈〈〈〉〉〉`/`【【【】】】`（`ZONE_REF_MARKS`）与风味文本 `'''…'''`（`FLAVOR_MARK`）。渲染器（`terms/core/tokens.ts`）与插入器（`editor/controls/MarkInserter.vue`）都从这里取，**禁止**在别处写字面量。

**风味文本两套语法（必须，2026-11 二次改版）**：旧的单层单引号 `‘…’` 引注**已退役**（与行内强调引号同形，正文出现一个 `’` 就误判），`‘’` 退回普通标点。现行语法按记号分流，**不靠字数或换行去猜**：

| | 记号 | 形态 | 约束 |
|---|---|---|---|
| 短文本 | `'''…'''` | 行内，一行一句 | 必须**本行内**闭合；跨行即判为无效，退回普通文本 |
| 长文本 | `/* … */` | 块级 | 可跨任意多行；内容 trim，内部换行原样保留 |

- 字形单一源：`shared/src/marks.ts` 的 `FLAVOR_MARK` / `FLAVOR_BLOCK_MARK`；`terms/core/tokens.ts` 是纯切分器（不 import Pinia，可在 node 里跑全库回归），`renderer.ts` 只做 token→Seg 的查表与缓存。
- 渲染：短文本 = `inline` + 🗨️ + `.rt-ico` 的 2px 间距 + 斜体 + `--ref-quote`（与其它引注同一套间距规则，**禁止**另造固定宽度容器）；长文本 = 图标独占首行（`display:block`）+ 正文块（`display:block; white-space:pre-wrap`），两者同块同左缘，因此第 2 行起天然与首行对齐，**不需要 padding / text-indent / 测量**。
- 未闭合记号一律退化为可见普通文本，绝不吞后文；插入入口是 `MarkInserter` 的「风味（短）」与「风味块（长）」两项。
- 旧数据迁移：`npm run migrate:flavor`（`‘…’` → `'''…'''`，已执行）与 `npm run migrate:flavor-block`（`'''…'''` → `/* … */`，已执行）；两者都默认 dry-run，`--apply` 才写库并自动备份 + 出人工核验清单。

**段渲染单一源（必须，2026-11）**：所有段（text / term / unknown / ref / flavor）只由 `app/pages/utility/turris/terms/TermSegs.vue` 渲染一份。三套主题的 `RenderedText.vue` 是**薄壳**（只留索引就绪双态 + 悬浮交互），词条悬浮面板 `TermTipCard.vue` 的描述行也直接复用 `TermSegs`（`hoverable=false`）。**禁止**再为面板或某个视图手写第二套 mini 渲染——面板里风味/阵营/单位渲染不出来正是这么来的。主题差异只允许用 CSS 变量（`--rt-ref-*` 默认档 + `light` 浅底档；卡面 `refPalette` 的 `--ref-*` 内联变量优先级更高）。

### 4.4 展示层常量 vs 领域数据（应当区分）

- 配色/布局等纯展示层常量（如 `features/turris/terms/tagStyles.ts` 的 `TAG_STYLES` 状态标签→颜色映射、`styles/tokens.css` 的全局设计 token）可保留为前端静态文件。
- 词条内容、楼层数据、馆员卡组等领域数据**必须**落库。判断标准：**这条数据会不会被运营编辑？** 会 → 入库；不会（纯前端样式） → 静态常量。

### 4.5 战斗系统配置（v2，必须遵守）

战斗系统采用"**设定层代码常量 + 运营层 JSON 落库**"的双层结构：

- **设定层（代码常量，改数据 = 改代码）**：`shared/src/battleSystems.ts` 的 `BATTLE_SYSTEMS`（`deckZones` 卡组区、`cardPrefixes`/`passivePrefixes` 前缀白名单、`statTables` 开局数值表、`metrics`/`pros`/`cons`/`speedPassives`）与 `shared/src/battleMechanics.ts`（`MECHANICS_TEXT` 机制说明长文本、`MECHANICS_IMAGES` 表格图片路径）。这些是策划设定，不随运营变化，**禁止**为它们建数据库表。
- **运营层（落库）**：馆员/楼层/异常实体的战斗数据是 `librarians.sheet` / `anomaly_entities.sheet` JSON 列（`battleSystem` + `systemData` 各系统专属字段），经 generic CRUD 读写。新增 `systemData` 字段**必须**可缺省（老数据零迁移）。
- **编辑器 UI 由配置驱动**：卡牌区**禁止**手写 `v-if` 罗列——一律按 `system.deckZones` 循环渲染（`LibrarianSheetEditor.vue` / `DeckPreviewModal.vue` / `FloorDeck.vue`）；**楼层卡下的二级子菜单**一律按 `system.floorTabs` 渲染（`FloorDeck.vue`；librarians/extras 通用、abnormalEntities=LOB、未设计系统走 reserved 预留占位，未知 key 回退占位面板）；卡牌前缀下拉**必须**按 `system.cardPrefixes` 白名单过滤，**禁止**展示全量前缀。每个系统允许的前缀是设定决定，不是编辑器自由。
- **机制说明表格图**：静态文件放 `frontend/public/art/turris/systems/`，文件名**必须**与 `MECHANICS_IMAGES`（`shared/src/battleMechanics.ts`）声明一致，替换图片直接换文件；此目录不经 `IMAGE_COLUMNS`/`trashArt()`（无 DB 图片列），`audit:art` 报告中的"孤儿"可能包含它们，处置前先对照 `MECHANICS_IMAGES`。
- **新增系统专属字段**：加进 `LibrarianSystemData`（注明所属系统），并同步在 `LibrarianSheetEditor.vue` 的系统分支（`v-if="system.id === 'xxx'"`）补编辑 UI；未实现的系统走"预留"占位，**禁止**提前为未设计的系统堆字段 UI。

---

## 5. 结构与资源命名（必须）

> 这是历史问题的第三道防线：旧项目分层混乱（业务/技术混用）、资源命名无规范、模块间互相纠缠。

### 5.1 分层只按一种逻辑

- **后端按 feature 分目录**：`backend/src/features/{turris,armarium,collegium}`。
- **前端分两层**：`frontend/src/app/pages/`（视觉层，按主题分 `{default,legacy,repentance,utility}`）+ `frontend/src/features/`（功能/数据层，纯逻辑 + 编辑器 + 独立子项目）。
- **视觉组件一律进 `app/pages/`**：主题化组件按主题树拆分（原初 → `legacy/`、忏悔 → `repentance/`，`default/` 存兜底份 = 原版视觉）；主题无关共享零件 → `utility/`。
- **功能/数据**（store、renderer、编辑器弹窗、battle 引擎、reportRender）留在 `features/`，**禁止**在 features 里放主题化视图。
- **主题解析唯一入口 `app/theme/resolve.ts`**：`loadUiVersion()` 只允许出现在 theme.ts 与 resolve.ts；组件缺失回退 default；组件/路由内**禁止**散落版本判断（如 `loadUiVersion() ? A : B`）。卡牌工艺按实体解析：`BattleCard.finish` 只决定一级卡（`paperback` / `realistic` / `expressionist`，缺省表现主义）；`anomaly_entities.finish` 决定整个异常实体的规则母页、衍生二级卡与 EGO。二级卡不保存独立版本，必须跟随宿主。组件与预览统一经 `resolveCard(finish)`、`resolveMiniCard(finish)`、`resolveSecondaryCard(finish)`、`resolveAnomalies(finish)` 或对应 `*Component()` 缓存函数；禁止组件自行读取已退役的 `rtl.card-finish` 或另写全局版本判断。
- **目录分类规则（2026-12 重构）**：视觉层在主题树内按领域归档（`floor / librarian / anomaly / card / terms / systems / invitations`），装订变体位于对应领域末尾（`card/{paperback,realistic,expressionist}`，`anomaly/` 同理）；`default/legacy` 只镜像实际存在的路径，缺失仍回退 default。功能层编辑器按 `editor/{librarian,card,anomaly,floor,controls}` 分组，术语按 `terms/{core,editor,tips}` 分组。主题无关 Modal 位于 `app/pages/utility/shared/Modal.vue`。视觉专用 TS/CSS 跟随组件，不按扩展名机械分堆；数据库、API 和素材 URL 不随目录迁移改变。
- 各层内部互不跨模块 import（跨模块复用放 `utility/` 或 `app/`）；lint/review 把跨 feature / 跨主题 import 视为违规。

### 5.2 资源命名规范

- **可独立寻址实体的资源**（植物立绘/卡图、馆员立绘、楼层图）→ 以实体 codename 单文件存放：`<codename>.<ext>`（现有 PVZ 图 `plants/<code>.png`、`plants_<code>_c.webp` 即此风格；后端上传图用 `<timestamp>-<slug>.<ext>`）。
- **无主公共资源**（背景、图标、字体、剪影）→ 按 feature + 类别集中池存放：`public/features/<模块>/.../assets/<类别>/<文件>`。
- **禁止**混合命名：既不按实体也不按类别的散落文件，或同一类资源一半按个体一半按池存放。

---

## 6. 命令速查

```bash
# 开发（均在仓库根目录执行）
npm run node:check           # 环境自检：Node 22.x + better-sqlite3 原生模块能否加载（换设备必跑）
npm run dev:backend          # tsx watch backend/src/server.ts（默认 0.0.0.0:3000，局域网可访问，写操作需 token）
npm run dev:frontend         # vite（0.0.0.0:4290，/api 代理到后端）
npm start                    # 或双击 start.bat（自动安装依赖 + 开两个窗口）

# 校验（提交前必跑）
npm run type-check           # vue-tsc + tsc，零报错才合格
npm run lint --workspace frontend   # oxlint，零告警才合格

# 数据运维
npm run export:snapshot      # 手动取一份新鲜全表快照 + 重生成术语种子
npm run seed:reset           # 清库后从自动快照无损恢复（无旗标运行会拒绝执行）
npm run import:terms         # 术语恢复/新机引导（合并模式，绝不覆盖库内修改）
npm run audit:art            # 只读扫描 art/ 孤儿，生成报告（不删任何文件）
```

---

## 7. 已知的待办（不在本次规范范围）

- 藏书阁五 Tab 中：总览（方案 D 双子铭章已落地，计数全来自 DB）/ 书库管理员（`librarians.department='armarium'`）的 **UI 待建**；寻书社全部页仍是占位。数据表均已建好（generic CRUD 就绪），按需填充。**异常实体库已完成**（2026-09-16）：报告单整体存 `anomalies.report` JSON 列（结构见 `shared/src/anomaly.ts` 的 `AnomalyReport`），格式权威依据 = `草稿\1.2-藏书阁异常实体报告单\03-异常实体报告单-格式规范.md`（2026-09-16 二次决议：屏幕/打印/导出统一 §9.1 屏幕增强版式，双轨已合并；警告线为区间覆盖制 + 条目级锚点 anchor，见 shared/src/anomaly.ts）；报告插图不登记 `IMAGE_COLUMNS`（存在 JSON 内部，由 `anomalyArtRoutes` 的替换/删除通道 + anomalies 删行钩子集中回收）。**超自然空间库已完成**（2026-09-20）：报告单存 `supernatural_spaces.report` JSON 列（结构 `SpaceReport` 定义于 `shared/src/space.ts`，与实体报告单同族——无「产出」区、新增入口与出口/现象分布/实体分布，格式权威依据 = `草稿\2.5-超自然空间报告单\01-空间报告单-格式规范.md`）；纸面皮肤用 `bg2.png` 档案纸（`.spc-paper`）；插图通道 `/api/armarium/space-image`（`art/armarium/spaces/<SCL-编号>/`），删行回收与 anomalies 共用 `collectReportJsonArt()` 钩子；列表缩略图复用 `/api/armarium/anomaly-thumb`（`/art/armarium/` 全模块守卫）。**纸面分页引擎在 `frontend/src/shared/paper/`**（2026-09-17 升舱）：`paginate.ts`/`PaperPages.vue`/`printPageStyle.ts`/`paper-base.css` 为跨模块通用件（SCL 报告单与空间报告单均已接入）；其它模块做"纸面文档/导出"时必须复用该层（禁止把分页机制复制进 feature 或升到后端——服务端 PDF 走无头浏览器加载纸面页面的路线，渲染逻辑零重复）。
- `art/armarium/_trash/`（根级 `art/_trash/` 中的历史遗留文件）需要人工定期清理。
- `term-backup-*.json` 由恢复脚本轮转（保留最近 3 份）并被 git 跟踪（备份策略待议）。

---

## 8. 反模式清单（禁止）

| 反模式 | 正确做法 |
|---|---|
| 前端 `.ts`/`.json` 存领域数据并直接 import 展示 | 落 SQLite，前端 store 消费 |
| 用 overrides/patch 文件覆盖原始数据，原数据不动 | 直接改 DB 原行，入库即最终值 |
| 上传新图后旧文件留在原处成孤儿 | `trashArt()`/`pvzTrash()` 移入 `_trash/`，图片列必须登记 `IMAGE_COLUMNS` |
| 删楼层时子馆员凭空消失（不级联） | `DELETE_NULLIFY_HOOKS` 置空 floorId |
| 拖拽排序发 N 次 PUT | `POST /<table>/reorder` 单事务 |
| 弹窗 `align-items: flex-start` 贴顶 | 复用 `Modal.vue`，居中 |
| `import type` 静态建术语索引 | `ensureTermIndex()` 异步从后端建索引 |
| generic CRUD 拼 `${table}` 不校验 | `columnsOf` 白名单断言 |
| 为"引导数据"新建手写种子文件 | 首条记录走 API/界面入库，随自动快照固化（§2.4） |
| feature 之间互相 import / 业务代码混进共享层 | 按模块平行分层，复用走 `shared/` |
| 资源命名一半按实体一半按池 | §5.2 二选一，同类内统一 |
| 编辑器手写 `v-if` 罗列卡组区（BASE 出现 EGO 区的旧 bug 之源） | 按 `system.deckZones` 配置循环渲染 |
| 页面里再画一层模块 Tab（ModuleLayout 的 module-tabs 之外又加 arm-tabs，出现双层导航） | Tab 导航只属于 ModuleLayout，页面组件只按路由渲染内容 |
| 修改后的数据硬编入"覆盖脚本"、库里原数据原封不动（2026-09 前数据储存混乱崩溃事故的推手之一；PVZ overrides 层的旧形态） | 一切编辑 PUT 落库，库里永远是最终值；禁用任何加载时覆盖机制 |
| DB 存"规范形态"URL、前端翻译层换算真实路径（/assets/… 四套前缀 + asset.ts 映射，PVZ 迁家前） | DB 直接存 `/art/...` 最终显示路径，零翻译层 |
| 卡牌前缀下拉展示全量前缀（所有系统同列） | 按 `system.cardPrefixes` 白名单过滤 |
| 改了术语种子文件没跑导入，库里还是旧词 | 种子已退役（§2.3）：改词条一律词典页直接改库，备份自动跟随 |
| 导入脚本 DELETE 重灌运营数据（2026-09 词典回溯事故） | §2.3 合并式导入：先备份、只增不改、同名查重、导入后自检 |
| 词条跨组被复制出重名（渲染器按名索引互相覆盖） | 同分区内同名即已存在，查重不按"分组+名字" |
| 删除/替换 `art/turris/systems/` 下的静态表格图 | 先对照 `shared/src/battleMechanics.ts` 的 `MECHANICS_IMAGES` |

每一条都曾真实出现过。别让它们复活。

---

## 9. 运行环境与原生模块（必须）

后端的 `better-sqlite3`（SQLite）与 `sharp`（缩略图）都是**原生模块**：`node_modules` 里的 `.node` 二进制绑定编译时 Node 的 `NODE_MODULE_VERSION`。项目依赖整包拷到新设备后，只要新设备默认 `node -v` 的主版本变了，进程照样能起来、`/api/health` 也回 200，但**任何读库接口都 500 `ERR_DLOPEN_FAILED`**，前端首页显示「馆藏脉络 · 本机服务未连接」。这不是数据损坏，是 ABI 对不上。

### 9.1 版本基线（必须）

- 项目运行环境固定为 **Node 22.x**（仓库根 `.nvmrc` = `22.20.0`，根/后端 `package.json` 的 `engines.node` = `^22.0.0`）。原生二进制按 Node 22 编译，**禁止**在没有重建原生模块的情况下用其它主版本的 Node 启动后端。
- 想在新 Node 上跑，只有一条合法路径：重建原生模块（`npm rebuild better-sqlite3`，需要编译环境），并同步更新 `engines`、`.nvmrc`、本规范与 `AGENTS.md` 的基线说明。

### 9.2 启动路径（必须）

- **`start.bat` 是唯一的推荐入口**：它检测 `node -v`，不是 22.x 就到 nvm-windows 的 `v22.*` 目录里找一份临时前置进 `PATH`，然后跑 `scripts/node-guard.mjs` 自检，不通过直接中止（不允许"带着 500 硬跑"）。脚本编码为 **UTF-8 无 BOM + CRLF + 首行 `chcp 65001`**，改它时三样都别动。
- 手动启动前先 `npm run node:check`。判定标准不是版本号好看，而是**真的 `require('better-sqlite3')` 并 `new Database(':memory:')` 成功**。
- `backend/src/db/index.ts` 打开数据库时会把 ABI 错误翻译成一句能看懂的报错；`server.ts` 启动即调用一次 `getDb()`，失败只记 `error` 日志但不阻断 listen（便于只查静态路由）。启动日志出现 `[db] SQLite 已就绪` 才算后端真就绪。

### 9.3 新设备迁移清单（应当）

1. `npm run node:check` → 不通先按提示切 Node 22，再重跑。
2. `backend/data/library.db` 是权威数据，**必须整包连 `-wal`/`-shm` 一起搬**（或搬前先正常关停后端，让 WAL checkpoint 落盘）；只搬 `.db` 会丢最后一次会话的写入。
3. 迁移后跑一次 `npm run export:snapshot`，让 `db-snapshot.json` 与库对齐；`library.db.bak-*` 是历史备份，别当权威源。
4. 端口冲突（`EADDRINUSE`）先查 `netstat -ano | findstr :3000`，别靠改端口绕——前端 Vite 代理与 `FRONTEND_URL` 都写死 3000/4290。

