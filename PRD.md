# 产品需求文档（PRD）：云端个人知识库、知识图谱博客与 AI 助手系统

## 1. 项目概述与范围边界

### 1.1 产品定位
部署于个人自有云服务器的**纯云端多设备知识库与对外展示博客系统**。系统以单一云端数据库为真相源，兼顾三项核心目标：

1. **私人知识沉淀**：默认私密写作，打磨完成后一键公开，支持电脑主力编辑与手机应急查看/记录。
2. **知识网络可视化**：通过正文双链与元数据，自动生成文章局部关系图与全站知识星图，对外展示技术体系。
3. **AI 全链路集成**：提供权限隔离的站内 AI 问答、面向外部网页 AI 的标准索引文件，以及面向桌面端 AI 工具的远程 MCP 服务。

### 1.2 明确不做的范围（Non-Goals）
AI 编程工具在开发过程中**严禁自行扩展**以下功能，以控制复杂度：

* **不做自由白板 / Canvas 拖拽画布**：若单篇文章需要流程图，直接在 Markdown 正文使用 Mermaid 语法渲染即可。
* **不做本地文件双向同步客户端**：所有数据纯云端维护，不开发桌面客户端或 Git 双向同步冲突解决机制。
* **不开放无门槛自由注册**：禁止陌生人直接注册并使用站内 AI 接口。
* **不做复杂移动端编辑器**：手机端仅需保证排版清爽、查资料顺手、应急修改纯文本草稿不出错，不针对手机小屏开发复杂星图交互。

---

## 2. 推荐技术架构（默认工程约束）

为便于单台 Linux 云服务器通过 Docker Compose 一键部署与维护，推荐采用以下单一代码库（全栈一体）技术选型：

* **全栈框架**：Next.js（App Router, TypeScript）+ Tailwind CSS
* **数据库与向量检索**：PostgreSQL 16 + `pgvector` 扩展（单库同时承载业务数据、全文检索与 AI 向量检索，避免额外维护独立向量库）
* **ORM 与迁移**：Prisma 或 Drizzle ORM
* **Markdown 渲染与编辑**：CodeMirror 6 或 TipTap（支持源码/分屏预览、`[[` 双链自动补全、粘贴/拖拽上传图片）+ Remark/Rehype（支持代码高亮、Mermaid 流程图）
* **图谱可视化**：`react-force-graph-2d` 或 `D3.js` / `Cytoscape.js`
* **大模型接口**：兼容 OpenAI SDK 格式（通过环境变量配置 `LLM_BASE_URL`、`LLM_API_KEY`、`CHAT_MODEL`、`EMBEDDING_MODEL`，方便随时切换国内外模型）
* **部署与网关**：Docker Compose + Nginx（HTTPS 反向代理与静态资源缓存）

---

## 3. 角色权限矩阵与安全底线

### 3.1 角色定义与权限表

| 角色（`role`） | 公开文章、目录与全局星图 | 私密草稿查看与在线编辑 | 站内 AI 聊天框 | 站内 AI 可检索的数据范围 | 账号与系统管理 |
| :--- | :---: | :---: | :---: | :--- | :---: |
| **普通访客**（未登录） | 允许 | 禁止 | 禁止（隐藏或提示登录） | 无 | 禁止 |
| **受邀用户**（`member`） | 允许 | 禁止 | 允许（受每日配额限制） | **严格仅限已公开笔记** | 禁止 |
| **主人管理员**（`owner`） | 允许 | 全部读写、发布切换 | 允许（无配额或高配额） | **公开 + 私密全部笔记** | 全部权限 |

### 3.2 必须强制执行的安全红线（Security Invariants）
1. **AI 检索隔离红线**：任何 `member` 角色发起的站内 AI 问答，在向量检索与关键词检索 SQL 查询中**必须硬编码联表过滤 `notes.is_published = true`**，严禁依赖大模型 Prompt 约束来保密。
2. **全局星图与目录隔离**：未登录访客与 `member` 访问目录树、局部图谱、全局星图、搜索接口及 `/llms.txt` 时，后端必须过滤掉所有 `is_published = false` 的节点及其关联边；若公开文章引用了私密笔记的 `[[双链]]`，对外渲染时仅显示普通不可点击文本，不泄露私密笔记内容与路由。
3. **注册门禁机制**：系统支持两种受控开通方式——用户凭有效**邀请码**注册（直接激活 `active`），或提交**注册申请**（初始状态 `pending`，仅当 `owner` 在后台点击批准后变为 `active` 才可登录）。
4. **AI 费用防刷**：为每个 `member` 配置 `daily_ai_quota`（默认每日 20 次提问），并在后端按日计数校验，超限返回友好提示。
5. **MCP 写入保护**：远程 MCP 接口创建的笔记**强制写入 `is_published = false`**，禁止外部 AI 工具直接向公网发布未经主人审核的文章。

---

## 4. 核心数据表结构（PostgreSQL）

以下为数据库 Schema 设计基准，开发时需建立对应外键约束与索引。

### 4.1 账号与门禁表

```sql
-- 1. 用户表
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           VARCHAR(255) UNIQUE NOT NULL,
  username        VARCHAR(100) NOT NULL,
  password_hash   TEXT NOT NULL,
  role            VARCHAR(20) NOT NULL DEFAULT 'member',  -- 'owner' | 'member'
  status          VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending' | 'active' | 'disabled'
  apply_reason    TEXT,                                   -- 无邀请码申请时的备注说明
  daily_ai_quota  INT NOT NULL DEFAULT 20,                -- 每日 AI 提问上限
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 邀请码表
CREATE TABLE invite_codes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            VARCHAR(64) UNIQUE NOT NULL,
  max_uses        INT NOT NULL DEFAULT 1,
  used_count      INT NOT NULL DEFAULT 0,
  expires_at      TIMESTAMPTZ,                            -- NULL 表示永不过期
  created_by      UUID NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 4.2 笔记、领域与双链图谱表

```sql
-- 3. 所属领域表（用于目录分类与星图节点着色）
CREATE TABLE domains (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(100) UNIQUE NOT NULL,           -- 如：基础原理、实战排错、工具链
  slug            VARCHAR(100) UNIQUE NOT NULL,
  color_hex       VARCHAR(7) NOT NULL DEFAULT '#3B82F6',  -- 星图节点颜色
  sort_order      INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. 笔记主表（核心数据）
CREATE TABLE notes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           VARCHAR(255) UNIQUE NOT NULL,           -- 唯一标题，便于 [[标题]] 精确双链
  slug            VARCHAR(255) UNIQUE NOT NULL,           -- URL 友好标识
  content_md      TEXT NOT NULL DEFAULT '',               -- Markdown 正文
  summary         TEXT NOT NULL DEFAULT '',               -- 一句话摘要（列表与 llms.txt 复用）
  domain_id       UUID REFERENCES domains(id) ON DELETE SET NULL,
  parent_id       UUID REFERENCES notes(id) ON DELETE SET NULL, -- 可选：用于左栏多级树状目录
  is_published    BOOLEAN NOT NULL DEFAULT FALSE,         -- 默认私密，TRUE 才对外公开
  sort_order      INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at    TIMESTAMPTZ                             -- 首次公开时间
);

-- 5. 双链关系表（每次保存笔记时由服务端正则解析 [[...]] 全量重建该笔记的出边）
CREATE TABLE note_links (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_note_id    UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  target_note_id    UUID REFERENCES notes(id) ON DELETE SET NULL, -- 目标笔记存在时填入，不存在时置空
  target_title_raw  VARCHAR(255) NOT NULL,                -- 原始 [[目标标题]]，便于后续建文自动补全关联
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_note_id, target_title_raw)
);

-- 6. 静态附件表（编辑器粘贴/上传的图片）
CREATE TABLE assets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename        VARCHAR(255) NOT NULL,
  storage_path    TEXT NOT NULL,                          -- 服务器本地持久化卷路径，如 /data/uploads/2026/11/xxx.webp
  mime_type       VARCHAR(100) NOT NULL,
  size_bytes      BIGINT NOT NULL,
  note_id         UUID REFERENCES notes(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 4.3 AI 检索、对话与 MCP 认证表

```sql
-- 7. 笔记分块向量表（用于站内 RAG 与 MCP 语义检索）
-- 需启用: CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE note_chunks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id         UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  chunk_index     INT NOT NULL,
  heading_path    VARCHAR(255) NOT NULL DEFAULT '',       -- 所属小节标题，增强上下文
  content         TEXT NOT NULL,
  embedding       VECTOR(1536),                           -- 维度随所选 Embedding 模型调整
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. 站内 AI 对话会话与消息表
CREATE TABLE ai_chat_sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           VARCHAR(255) NOT NULL DEFAULT '新对话',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_chat_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            VARCHAR(20) NOT NULL,                   -- 'user' | 'assistant'
  content         TEXT NOT NULL,
  citations_json  JSONB NOT NULL DEFAULT '[]',            -- 引用来源：[{noteId, title, slug}]
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. 远程 MCP 密钥表（供桌面端 AI 工具连接）
CREATE TABLE api_keys (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(100) NOT NULL,                  -- 如：主力电脑 Claude Code
  key_hash        TEXT UNIQUE NOT NULL,                   -- 仅存 SHA-256 哈希，明文仅创建时展示一次
  key_prefix      VARCHAR(20) NOT NULL,                   -- 展示用前缀，如 kb_live_8a2f...
  scope           VARCHAR(30) NOT NULL DEFAULT 'read_write_draft', -- 'read_only' | 'read_write_draft'
  last_used_at    TIMESTAMPTZ,
  revoked_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 5. 页面与特殊接口清单

### 5.1 前端页面清单

| 路由路径 | 页面名称 | 可访问角色 | 桌面端核心布局与功能 | 移动端适配要求 |
| :--- | :--- | :--- | :--- | :--- |
| `/` | 公开首页 / 个人橱窗 | 所有人 | 个人简介、领域导航卡片、最近公开文章列表、直达「全局星图」与「文章目录」的入口 | 单栏垂直流式排版 |
| `/notes/:slug` | 三栏阅读页（主阵地） | 所有人（私密文章仅 `owner`） | **左栏**：按领域/层级展示的树状目录；**中栏**：文章标题、摘要、Markdown 正文与底部反向引用列表；**右栏**：当前文章 1 跳局部关系图 + 页内大纲（TOC）；`owner` 登录时右上角显示「编辑」与「公开/私密切换」快捷按钮 | 自动隐藏左右两栏，通过顶部抽屉按钮呼出目录，确保阅读区占满宽度 |
| `/graph` | 全局知识星图页 | 所有人 | 全屏力导向星图，按 `domains.color_hex` 着色，节点大小与连接度正相关；顶部或右侧提供领域颜色筛选开关与关键词聚焦搜索；点击节点跳转阅读页 | 降级为简化缩放视图或提示建议使用电脑浏览 |
| `/login` | 登录与受控注册页 | 未登录用户 | Tab 1：邮箱密码登录；Tab 2：凭邀请码注册（即刻生效）或提交申请理由等待审核 | 单栏居中表单 |
| `/ai` 或右侧抽屉 | 站内 AI 问答界面 | `member`、`owner` | 流式对话界面、历史会话列表、剩余今日提问次数展示；每条回答底部附带可点击跳转的**参考笔记引用卡片**；支持限定“按某领域提问” | 底部固定输入框，全屏对话流 |
| `/admin/notes` | 主人笔记与草稿管理 | 仅 `owner` | 按「全部 / 私密草稿 / 已公开」与「领域」筛选列表；一键切换公开状态、新建笔记、删除、管理领域配色 | 简洁列表，支持快速进入某篇草稿 |
| `/admin/notes/:id/edit` | 在线 Markdown 编辑器 | 仅 `owner` | 顶部编辑 4 项元数据（标题、所属领域、一句话摘要、公开开关）；主体支持左右分屏或实时预览编辑；输入 `[[` 触发全库标题下拉补全；支持 Ctrl+V 粘贴/拖拽传图；支持 Ctrl+S 保存与未保存离开提醒 | 单栏纯文本编辑模式，满足应急记灵感与改错字 |
| `/admin/access` | 门禁与系统管理 | 仅 `owner` | 模块 1：生成/作废邀请码；模块 2：审批待处理（`pending`）账号申请、调整用户每日配额或禁用账号；模块 3：生成/吊销远程 MCP API Key | 基础列表管理即可 |

### 5.2 AI 专用与系统接口清单

| 接口路径 | 用途说明 | 权限控制 | 输出要求 |
| :--- | :--- | :--- | :--- |
| `GET /llms.txt` | 外部网页 AI 目录索引 | 公开（仅已公开笔记） | 纯文本 Markdown，按领域分组列出每篇公开文章的 `标题 + /raw/:slug.md 链接 + 一句话摘要` |
| `GET /llms-full.txt` | 外部网页 AI 全量汇总 | 公开（仅已公开笔记） | 拼接全部公开文章的纯净 Markdown 正文（不含网页 HTML 噪音），供长上下文模型直接读取 |
| `GET /raw/:slug.md` | 单篇纯净 Markdown 页 | 公开（私密返回 404） | `Content-Type: text/markdown; charset=utf-8`，附带 Frontmatter 摘要与正文 |
| `POST /api/mcp`（及 SSE/Streamable HTTP 端点） | 桌面端 AI 工具远程 MCP 服务 | `Authorization: Bearer API_KEY` 校验 `api_keys` 表 | 暴露 4 个标准 MCP Tools：`search_notes`（语义+关键词检索公开与私密笔记）、`get_note`（读取全文）、`list_notes`（按领域/状态列目录）、`create_draft`（写入新笔记，**强制 `is_published = false`**） |

---

## 6. 关键业务逻辑规范

### 6.1 双链解析与图谱同步逻辑
1. 当 `owner` 保存笔记（新建、修改正文或修改标题）时，服务端用正则提取正文中的 `[[目标标题]]`（支持 `[[目标标题|显示别名]]` 语法，忽略代码块内部文本）。
2. 先清空该 `source_note_id` 在 `note_links` 中的旧记录，再批量写入新记录；同时按 `title` 精确匹配 `notes` 表填充 `target_note_id`。
3. 当一篇新笔记创建或修改标题时，回扫 `note_links` 中 `target_title_raw = 新标题` 且 `target_note_id IS NULL` 的记录，自动补齐关联，解决“先提及、后建文”的断链问题。
4. 局部图谱接口仅返回距离当前文章 1 跳的出链与入链节点；若请求者非 `owner`，必须剔除 `is_published = false` 的节点和边。

### 6.2 站内 RAG 检索与索引更新逻辑
1. **增量分块入库**：笔记保存或 `is_published` 状态变更时，后台异步触发分块任务——按 Markdown 标题（`##` / `###`）优先切分，单块约 400–600 字符、保留 10% 重叠区，调用 Embedding API 写入 `note_chunks`。
2. **混合检索与权限强制过滤**：收到站内提问后，将问题向量化，在 `note_chunks JOIN notes` 上执行相似度 Top-K 检索（建议 K=6），并按当前登录用户身份强制附加条件：
   * 若 `user.role === 'member'`，必须加上 `WHERE notes.is_published = true`。
   * 若 `user.role === 'owner'`，不限 `is_published`。
3. **带引用的防幻觉回答**：将检索到的片段连同 `title`、`slug` 拼入 System Prompt，要求大模型优先依据知识库原文作答；若知识库未覆盖，需明确说明“当前知识库未记录该内容”，禁止编造出处，并返回结构化引用列表 `citations_json`。

---

## 7. 路线 B 三期开发任务拆解与验收标准

请 AI 编程工具严格按以下三个阶段递进开发，**每完成一期必须通过该期全部验收项后再进入下一期**。

### 第一期（MVP）：云端写作、公私隔离、三栏阅读与保底备份
**目标**：系统部署上线，可日常在电脑和手机浏览器里写笔记、传图片、挑文章公开展示，并完成数据防丢兜底。

* **开发任务清单**：
  1. 初始化全栈项目骨架、Docker Compose（App + PostgreSQL `pgvector` + Nginx）及环境变量模板 `.env.example`。
  2. 完成数据库迁移（`users`、`domains`、`notes`、`assets` 表）与初始化种子脚本（通过环境变量自动创建唯一 `owner` 账号）。
  3. 实现基于安全 Cookie/JWT 的登录认证与路由守卫中间件（区分未登录与 `owner`）。
  4. 开发图片上传接口（校验 MIME 与大小上限 10MB，落盘至持久化卷并通过受控路由访问）。
  5. 开发主人后台：领域增删改配色、笔记列表管理（按公开/私密筛选）、一键切换发布开关。
  6. 开发在线 Markdown 编辑器（元数据表单 + 分屏预览 + 粘贴/拖拽传图 + 快捷键保存）。
  7. 开发公开首页 `/` 与三栏阅读页 `/notes/:slug`（左栏目录树 + 中栏 Markdown/代码高亮/Mermaid 渲染 + 右栏页内 TOC；移动端抽屉适配）。
  8. 编写服务器定时备份脚本（每日凌晨 Cron 自动执行 `pg_dump` 导出数据库、导出全量 Markdown 压缩包并连同 `/uploads` 图片目录，通过 `rclone` 或私有 Git 仓库同步至异地备份）。
* **第一期验收标准（DoD）**：
  * 未登录浏览器访问私密草稿 URL 返回 404，首页与目录树中完全不出现私密笔记。
  * 在电脑和手机浏览器登录 `owner` 账号均可新建、修改笔记、粘贴图片并保存，刷新不丢数据。
  * 一键开启“公开”后，未登录访客立即可在首页和目录中看到该文章，排版与代码块正常。
  * 手动触发一次备份脚本，异地目标位置成功出现当日数据库与图片备份包。

### 第二期：双链自动解析、局部/全局星图与外部 AI 索引
**目标**：让所有知识点自动连成可视化网络，同时让外部网页版 AI 能通过链接高效读取公开知识库。

* **开发任务清单**：
  1. 新增 `note_links` 表迁移，实现保存笔记时的 `[[双链]]` 正则解析器与新文自动回补断链逻辑。
  2. 编辑器新增输入 `[[` 触发的实时标题搜索自动补全浮窗。
  3. 升级 Markdown 渲染器：已公开的双链渲染为站内可点击链接；指向私密笔记或尚未创建笔记的双链，对访客降级为普通样式文本且不暴露私密路由。
  4. 升级阅读页右栏与底部：展示 1 跳**局部关系小图**及“引用了本篇的笔记（反向链接）”列表。
  5. 开发独立页面 `/graph`：渲染全站力导向星图，支持按领域颜色图例开关筛选、节点搜索高亮聚焦、悬停高亮邻居节点、点击跳转文章。
  6. 开发外部 AI 专用端点：`GET /llms.txt`、`GET /llms-full.txt`、`GET /raw/:slug.md`（支持轻量缓存，笔记更新或切换公开状态时主动失效缓存）。
* **第二期验收标准（DoD）**：
  * 在公开文章 A 中写入 `[[文章 B]]` 并保存，文章 A 右侧局部图出现 B，文章 B 底部反向链接出现 A，全局星图出现 A 与 B 的连线。
  * 在公开文章 A 中写入 `[[私密草稿 C]]`，未登录访客在局部图、全局星图、`/llms.txt` 中均**完全看不到 C**。
  * 浏览器直接访问 `/llms.txt` 与 `/raw/:slug.md` 返回干净纯文本，复制链接丢给任意网页版 AI 均可准确概括文章要点。

### 第三期：邀请制门禁、权限隔离站内 AI 与远程 MCP 接口
**目标**：打通全场景 AI 闭环，支持受控分享站内问答，并让主力电脑的 AI 编程工具远程直连云端知识库。

* **开发任务清单**：
  1. 新增 `invite_codes`、`note_chunks`、`ai_chat_sessions`、`ai_chat_messages`、`api_keys` 表迁移。
  2. 开发门禁管理后台 `/admin/access` 与注册页：实现邀请码生成/核销、无码注册申请与主人后台审批、用户禁用与每日 AI 配额设置。
  3. 实现笔记异步分块与 Embedding 入库任务，支持后台一键触发“全库重建向量索引”。
  4. 开发站内 AI 流式问答接口与对话页面 `/ai`：强制按角色注入 `is_published` 过滤条件、记录并校验 `member` 每日配额、返回流式回答与可点击原文引用卡片。
  5. 开发远程 MCP 服务端点（Streamable HTTP / SSE）与 `api_keys` 密钥鉴权管理，实现 `search_notes`、`get_note`、`list_notes`、`create_draft`（强制私密）四个工具。
  6. 在后台提供一键复制的 MCP 客户端配置示例片段（适配 Claude Code / Cursor 配置文件格式）。
* **第三期验收标准（DoD）**：
  * 未登录访客看不到 AI 聊天入口，直接调用 AI 接口返回 `401 Unauthorized`。
  * 用普通受邀 `member` 账号登录，针对一篇**私密草稿里的独有信息**向站内 AI 提问，AI **无法答出该私密内容**；切换 `owner` 账号问同一问题，AI 准确作答并附带该私密草稿链接。
  * `member` 提问达到当日配额上限后被拦截并提示明日再试。
  * 在电脑端 AI 工具（如 Claude Code / Cursor）填入服务器 MCP 地址与 API Key，能够成功远程检索到云端笔记，并测试调用 `create_draft` 在网站私密草稿箱中生成一篇新草稿。

---

## 8. 给 AI 编程工具的开工提示（执行准则）

将本文档交给 AI 编程工具时，要求其遵守以下开发习惯：

* 每次动手写代码前，先输出当前子任务的修改计划与涉及文件，**严格按第一期 → 第二期 → 第三期顺序推进**，不要跨期提前实现未到阶段的功能。
* 所有敏感配置（数据库密码、JWT 密钥、大模型 API Key、初始管理员账号）必须通过 `.env` 注入，严禁硬编码到代码中。
* 每一期结束后，提供清晰的一键启动命令、初始化步骤与逐条验证方法，确认通过后再进入下一期。