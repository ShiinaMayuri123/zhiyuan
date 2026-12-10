# AGENTS.md — 项目工程规范与 AI 协作准则

本文档是本仓库所有 AI 编程工具（Claude Code / Cursor / Codex）必须严格遵守的执行规范。产品需求、数据表结构与三期验收标准以同级目录的 `PRD.md` 为唯一真相源。

---

## 1. 项目边界与核心技术栈

* **需求真相源**：开工前必须先通读 `PRD.md`，严禁偏离既定需求。
* **默认技术栈**：Next.js（App Router, TypeScript strict）+ Tailwind CSS + PostgreSQL 16（`pgvector`）+ Prisma/Drizzle ORM + Docker Compose + Nginx。
* **明确红线（Non-Goals）**：
  * 严禁自行实现自由白板 / Canvas 拖拽画布（流程图仅用 Markdown Mermaid 渲染）。
  * 严禁开发本地文件双向同步客户端。
  * 严禁开放无门槛自由注册接口。
  * 严禁跨阶段提前实现未到期的功能（例如在第一期提前写向量检索或 MCP 接口）。

---

## 2. AI 协作工作流（先计划，再动手）

1. **计划先行**：执行任何非单行修改任务前，先输出简明实现计划，包含：
   * 对应 `PRD.md` 的哪一期、哪一条任务；
   * 计划新增或修改的文件路径；
   * 是否涉及数据库 Schema 变更或新增第三方依赖；
   * 完成后的具体验证命令与预期结果。
2. **依赖克制**：新增任何 npm 包或系统依赖前，必须说明必要性；优先使用现有依赖和 Web/Node 标准能力，避免引入重型黑盒框架。
3. **小步闭环**：每次只聚焦一个可独立验证的子任务，改完立即运行类型检查、代码检查与构建验证，不把未跑通的代码堆叠到下一个任务。
4. **文档同步**：第一期脚手架搭好后，主动补全本文件第 6 节的实际运行命令；若 Schema 或环境变量有变动，必须同步更新迁移文件与 `.env.example`。

---

## 3. 目录约定与代码风格

### 3.1 推荐目录分层
```text
.
├── PRD.md                    # 产品需求与三期验收基准
├── AGENTS.md                 # 本规范文件
├── docker-compose.yml        # App + PostgreSQL(pgvector) + Nginx
├── .env.example              # 环境变量模板（严禁填入真实密钥）
├── scripts/                  # 种子脚本、每日备份脚本、索引重建脚本
└── src/
    ├── app/                  # Next.js App Router 页面与 Route Handlers
    ├── components/           # 纯展示组件与少量 'use client' 交互岛屿
    ├── lib/                  # 通用工具（env 校验、Markdown/双链解析、鉴权辅助）
    └── server/               # 服务端核心逻辑（禁止被客户端组件 import）
        ├── db/               # 数据库连接与 Schema
        ├── repositories/     # 唯一数据访问层（强制内置权限过滤）
        └── services/         # 业务编排（图谱同步、RAG 检索、MCP 工具）
```

### 3.2 编码规范
* **TypeScript 严格模式**：开启 `strict: true`，禁止使用 `any`（确实未知结构时使用 `unknown` 并通过 Zod 收窄类型）和 `@ts-ignore`。
* **边界校验**：所有 API Route、Server Action、MCP Tool 入参和环境变量必须用 `zod` 校验；环境变量集中通过 `src/lib/env.ts` 在启动时校验，禁止在业务代码中散落读取 `process.env`。
* **前后端边界清晰**：
  * 页面默认使用 Server Components；仅编辑器、星图画布、流式聊天框等强交互区域使用 `'use client'`。
  * 严禁在页面组件中直接拼接 SQL 或绕过权限直接查库；所有查询必须收口到 `src/server/repositories/`，并显式传入当前操作者 `Viewer`（`visitor`、`member` 或 `owner`）。环境变量集中在 `src/server/env.ts`。
* **统一错误响应**：所有 API 接口统一返回 `{ error: { code: string, message: string } }`，生产环境严禁将堆栈信息、SQL 语句或内部路径透传给前端。
* **数据库与事务**：涉及“核销邀请码 + 创建用户”“保存笔记 + 重建双链关系”等复合写操作，必须使用数据库事务保证原子性。
* **命名与注释**：
  * 文件名采用 `kebab-case`，React 组件采用 `PascalCase`，变量与函数采用 `camelCase`，数据库表与字段采用 `snake_case`。
  * 注释只解释“为什么这样做（业务约束或安全边界）”，不写复述代码字面意思的废话注释。

---

## 4. 安全检查清单（每次提交前强制自查）

凡涉及认证、笔记查询、双链渲染、AI 问答、文件上传或 MCP 接口的改动，提交前必须逐项核对以下清单：

* [ ] **默认拒绝原则**：所有后台接口（`/api/admin/*`）校验 `role === 'owner'`；所有站内 AI 接口校验已登录且 `status === 'active'`；未登录请求直接返回 `401`，越权请求返回 `403`。
* [ ] **私密草稿零泄露**：访客与 `member` 访问首页、目录树、单篇文章、局部图谱、全局星图、搜索、`/llms.txt`、`/llms-full.txt`、`/raw/:slug.md` 时，后端均已过滤 `is_published = false`；直接访问私密文章路由统一返回 `404`（不返回 `403`，避免暴露私密 slug 存在）。
* [ ] **双链脱敏**：公开文章正文中引用了私密草稿或不存在的 `[[双链]]` 时，对外渲染已降级为普通不可点击文本，不泄露目标 slug、ID 或摘要。
* [ ] **RAG 检索 SQL 级硬隔离**：`member` 角色调用站内 AI 检索 `note_chunks` 时，SQL `JOIN notes` 中**硬编码包含 `WHERE notes.is_published = true`**，未依赖大模型 Prompt 约束保密。
* [ ] **AI 配额与防刷**：站内 AI 提问在调用大模型接口前已在服务端校验 `member` 的 `daily_ai_quota`；邀请码核销使用事务/条件更新防止并发超发（`used_count < max_uses`）。
* [ ] **MCP 写入锁定私密**：远程 MCP 的 `create_draft` 工具在服务端强制写入 `is_published = false`，忽略外部传入的任何发布字段；`api_keys` 表仅存 SHA-256 哈希，明文只在创建接口返回一次，校验时使用常量时间比对。
* [ ] **上传与渲染安全**：图片上传校验真实 MIME、扩展名白名单与 10MB 大小限制，落盘文件名随机重命名防止路径穿越；Markdown 转 HTML 必须经过 XSS 消毒（禁止未过滤的原始 `<script>` 或危险事件属性）。
* [ ] **密钥与密码卫生**：密码使用 `argon2` 或 `bcrypt` 哈希存储；会话 Cookie 设置 `HttpOnly`、`SameSite=Lax` 与生产环境 `Secure`；仓库与提交记录中零硬编码密钥、零 `.env` 文件。

---

## 5. 分期开发与 Git 提交规范

### 5.1 严格分期闸门（Phase Gating）
必须严格按 `PRD.md` 第 7 节顺序推进，**未通过当前期全部 DoD 验收项前，禁止开始下一期编码**：
1. **第一期（`p1`）**：基础架构、认证、后台编辑与传图、三栏阅读、定时异地备份。
2. **第二期（`p2`）**：`[[双链]]` 解析与自动补全、局部/全局星图、`/llms.txt` 与 `/raw/:slug.md`。
3. **第三期（`p3`）**：邀请码与审批门禁、向量分块与隔离 RAG 问答、远程 MCP 接口。

三期 DoD 已完成后，上线打包与运维改动使用 scope `release`（见 `docs/release-plan.md`、`docs/deploy.md`），不要再假装未到期功能。

### 5.2 Commit Message 规范
采用 Conventional Commits，用 scope 标明所属阶段或模块，保持单次提交原子化（一个提交只做一件事，数据库迁移与前端页面尽量拆分）：

```text
<type>(<scope>): <简明中文或英文动词短语>

示例：
chore(p1): 初始化 Next.js、Docker Compose 与 PostgreSQL pgvector 配置
feat(p1): 新增 users/domains/notes/assets 数据表迁移与初始管理员种子脚本
feat(p1): 实现 owner 登录后在线 Markdown 编辑器与图片上传接口
fix(p1): 修复未登录访问私密草稿未返回 404 的问题
feat(p2): 实现 [[双链]] 正则解析器与新文自动回补断链逻辑
feat(p3): 强制在 member 站内 RAG 检索 SQL 中加入 is_published 隔离过滤
```

* 常用 `type`：`feat`、`fix`、`refactor`、`chore`、`docs`、`test`、`security`。
* **提交禁忌**：禁止提交 `.env`、本地上传图片目录、数据库导出文件、`node_modules` 或未经验证的半成品代码；禁止把无关的格式化改动混入核心逻辑提交。

### 5.3 阶段交付报告格式
每一期全部子任务完成后，AI 必须输出一份**阶段验收清单**：
1. 列出本阶段已跑通的检查命令结果（`typecheck` / `lint` / `build` / 测试）；
2. 对照 `PRD.md` 该期 DoD，逐条给出人工/脚本验证步骤；
3. 等待项目主人确认验收通过并打上阶段标签（如 `v0.1.0-p1`、`v0.2.0-p2`、`v1.0.0-p3`）后，再启动下一期。

---

## 6. 常用命令与验证入口（第一期初始化后由 AI 补全真实命令）

```bash
# 本地启动依赖数据库
docker compose up -d db

# 执行数据库迁移与初始管理员种子
npm run db:migrate
npm run db:seed

# 开发服务器 http://127.0.0.1:43123
npm run dev

# 提交前必跑检查
npm run typecheck
npm run lint
npm run test
npm run build

# 生产环境构建与启动。Nginx 入口 http://127.0.0.1:43124
docker compose up -d --build

# 备份。两个远程都为空时仍成功，并打印 offsite sync skipped: no remote configured
npm run backup

# 从备份包还原（覆盖数据库与 uploads）
npm run restore -- data/backups/kb-….tar.gz

# 生产密钥预检（NODE_ENV=production 时拒绝 .env.example 占位符）
npm run preflight

# Phase 3 验收（开发服务器已启动，且 LLM_* 指向可用接口或本地模拟）
npx tsx --conditions=react-server scripts/verify-phase3.ts
```

Phase 3 新增环境变量（只放 `.env`，仓库里只留占位符）：`LLM_BASE_URL`、`LLM_API_KEY`、`CHAT_MODEL`、`EMBEDDING_MODEL`。笔记是否公开仍由 `notes.status` 表示；迁移额外生成 `notes.is_published`，供 `member` 检索 SQL 硬编码过滤。本地 HTTP 保持 `COOKIE_SECURE=false`。上线步骤见 `docs/deploy.md`。
