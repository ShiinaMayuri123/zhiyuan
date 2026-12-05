# 知园 PRD

个人云端知识库 / 博客。产品主人自己使用，界面文案为简体中文。本文是产品、数据模型和验收的唯一来源。实现不得另起一套与本文冲突的规格。

Phase 1 与 Phase 2 是已经落地的行为。Phase 3 仍不实现。

## 1. 目标

主人可以在云端写 Markdown 笔记，保存草稿，粘贴或上传图片，一键发布。未登录访客只能看到已发布内容。私有草稿的地址对访客返回 **404**（不是 403）。首页和目录树永远不出现未发布笔记。阅读页是三栏。主人可以手动打出一个带日期的备份包；未配置异地目标时，异地同步必须安全跳过，本地开发不能因此失败。

## 2. 技术栈

- Next.js App Router，TypeScript strict，禁止 `any`
- Tailwind CSS
- PostgreSQL 16，镜像带 pgvector（本期不建向量表、不做检索）
- Drizzle ORM 与 SQL migration
- Docker Compose + Nginx
- Markdown 编辑器：CodeMirror 6
- 校验：zod（环境变量与请求体）
- 密码：argon2
- 会话：签名 cookie，HttpOnly，SameSite=Lax；生产环境 HTTPS 下 Secure 为 true

## 3. 角色

本期只有两种访问者：

- **主人**：由环境变量播种的唯一账号，可以登录、写作、上传、发布、撤回、管理领域
- **访客**：未登录。没有注册、邀请码、成员审批

不存在第二个可登录用户。

## 4. 数据模型

允许这些表：`users`、`domains`、`notes`、`assets`、`note_links`。可以执行 `CREATE EXTENSION vector`，但不得创建 `note_chunks` 或任何向量、对话、API key 表。

### users

| 列 | 说明 |
| --- | --- |
| id | UUID 主键 |
| email | 唯一，小写 |
| password_hash | argon2 |
| name | 显示名 |
| created_at / updated_at | 时间 |

### domains

目录树的领域节点。

| 列 | 说明 |
| --- | --- |
| id | UUID 主键 |
| name | 名称 |
| slug | 唯一链接名 |
| description | 可空字符串，默认空 |
| parent_id | 可空，自引用；禁止循环 |
| sort_order | 整数，默认 0 |
| color_hex | `#RRGGBB`，星图节点颜色。新建时按色板轮流赋值 |
| created_at / updated_at | 时间 |

### notes

| 列 | 说明 |
| --- | --- |
| id | UUID 主键 |
| title | 1–120 字，全库唯一，供 `[[标题]]` 精确匹配 |
| slug | 唯一。字母、数字、连字符，可含 Unicode 字母 |
| content | Markdown 原文，最大 20 万字符 |
| excerpt | 纯文本摘要，保存时生成 |
| status | `draft` 或 `published`，默认 `draft` |
| published_at | 发布时写入；撤回时清空 |
| domain_id | 可空，删除领域时置空 |
| author_id | 主人 |
| created_at / updated_at | 时间 |

### assets

| 列 | 说明 |
| --- | --- |
| id | UUID 主键 |
| stored_name | 随机文件名，唯一，不使用用户原始文件名 |
| original_name | 仅作记录 |
| mime_type | 嗅探结果，不是只信客户端声明 |
| size_bytes | 不超过 10MB |
| note_id | 可空，保存正文时按引用回填 |
| created_at | 时间 |

允许的图片：JPEG、PNG、GIF、WebP。拒绝 SVG 和其他类型。

### note_links

保存笔记时按正文重建该笔记的出边。

| 列 | 说明 |
| --- | --- |
| id | UUID 主键 |
| source_note_id | 来源笔记，删除时级联 |
| target_note_id | 目标笔记存在时填入，否则为空；目标删除时置空 |
| target_title_raw | `[[标题]]` 里的标题 |
| created_at | 时间 |

同一来源笔记对同一个标题只保留一条。

## 5. 信息架构

| 路径 | 谁能看 | 行为 |
| --- | --- | --- |
| `/` | 所有人 | 首页，只列已发布笔记 |
| `/directory` | 所有人 | 目录，只含已发布笔记 |
| `/notes/[slug]` | 已发布：所有人；草稿：仅主人 | 三栏阅读，右栏含 1 跳关系，文末有反向链接。访客请求草稿或未知 slug 一律 404，正文不暗示「这是私有的」 |
| `/graph` | 所有人 | 全站星图，只含调用者能看的笔记 |
| `/llms.txt`、`/llms-full.txt` | 所有人 | 已发布笔记的纯文本 Markdown |
| `/raw/[slug].md` | 已发布：所有人；未发布：404 | 单篇纯文本 Markdown，不是 HTML |
| `/login` | 所有人 | 主人登录 |
| `/drafts` | 主人 | 草稿列表。访客重定向到登录 |
| `/domains` | 主人 | 领域增删。访客重定向到登录 |
| `/write` | 主人 | 新建 |
| `/write/[slug]` | 主人 | 编辑。未知 slug 为 404 |
| `/assets/[name]` | 所有人 | 已入库图片。名字不可猜测；非法名字 404 |
| `/api/health` | 所有人 | `{ ok: true }` |

页面在服务端每次读取数据库，发布后刷新即可看见，不依赖重新构建。

### 三栏阅读

宽屏：

1. 左：目录树（领域可嵌套，其下只挂已发布笔记；无领域的已发布笔记归入「未归类」）
2. 中：标题、时间、Markdown 正文
3. 右：由二级、三级标题生成的本页大纲

窄屏：目录收进对话框，大纲放到正文上方。

### 写作

- 标题、链接、领域、Markdown 正文
- 保存后刷新不丢数据
- 粘贴图片或点击上传：校验类型与 10MB，随机文件名，插入 `/assets/...`
- 一键发布。发布后访客立刻能在首页、目录和文章页看到
- 可撤回为草稿。撤回后访客再打开该 URL 得到 404，首页和目录不再列出
- 预览与阅读页使用同一套渲染

### Markdown 阅读渲染

- 标题、段落、列表、引用、表格、链接、图片、行内代码
- 围栏代码块有语言高亮，可横向滚动
- `mermaid` 围栏在阅读页渲染成图；渲染失败时显示「图表无法渲染」，不把失败当成整页错误
- 不启用原始 HTML。输出再经 sanitize。图片只允许本站 `/assets/{32位十六进制}.{jpg|png|gif|webp}` 或 `https://` 链接。禁止 `javascript:` 与 `data:`

## 6. 备份

手动命令：`npm run backup`。

生成带日期的包 `data/backups/kb-<timestamp>.tar.gz`，内含：

- `database.dump`：`pg_dump` custom 格式
- `notes/*.md`：全部笔记的 Markdown（含草稿，这是主人备份，不是公开导出）
- `uploads/`：上传文件
- `manifest.json`

异地同步（都从环境变量读取，仓库里不写真实目标）：

- `BACKUP_RCLONE_REMOTE` 非空时，用 rclone 复制该包
- `BACKUP_GIT_REMOTE` 非空时，提交并推送到私有 Git 仓库的 `BACKUP_GIT_BRANCH`（默认 `main`）
- 两者都未配置：打印 `offsite sync skipped: no remote configured`，进程退出码 0
- 已配置但命令失败：本地包保留，进程非 0，便于发现错误配置

备份不是公开 HTTP 接口。

## 7. 分阶段

### 7.1 Phase 1（本期，MVP）

任务：

1. 主人账号从环境变量播种，密码哈希，会话 cookie 符合第 2 节
2. 云端创建、编辑、保存笔记；粘贴与上传图片
3. 一键发布 / 撤回
4. 公开与私有隔离：草稿 URL 对访客 404；首页和目录树不出现未发布笔记
5. 三栏阅读；排版、代码块、Mermaid 按第 5 节渲染
6. 领域目录树
7. 手动备份包，以及可安全跳过的异地同步
8. Docker Compose 能启动数据库、应用和 Nginx
9. `.env.example` 只有占位符，没有真实秘密

完成定义（DoD），必须逐条实测：

- 未登录访问私有草稿 URL 返回 404，不是 403。首页和目录树不显示未发布笔记。
- 主人能在浏览器登录，创建和编辑笔记，粘贴或上传图片，保存，刷新后数据仍在。
- 一键发布后，未登录访客立刻在首页和目录看到文章，排版和代码块正确。阅读页的 Mermaid 按第 5 节渲染。
- 备份脚本可手动触发，并产生带日期的包（pg_dump + 完整 Markdown 导出 + 上传文件）。异地同步已实现并写在 README；远程目标未配置时安全跳过，本地开发不会失败。
- `typecheck`、`lint`、`build` 通过。Docker Compose 能按设计启动数据库和应用。README 说明如何本地运行、播种主人、以及如何核对 DoD。

### 7.2 Phase 2（双链、星图、外部纯文本）

- 保存笔记时解析 `[[标题]]` 和 `[[标题|别名]]`，忽略代码块。新笔记或改名会补上原先对得上标题的断链。
- 编辑器输入 `[[` 时按标题搜索补全。
- 已发布目标渲染为站内链接。访客看到的私密或不存在目标只是普通文本，不出现对方的 slug。
- 阅读页有 1 跳局部图和反向链接。`/graph` 是全站力导向星图。
- `GET /llms.txt`、`GET /llms-full.txt`、`GET /raw/:slug.md` 只含已发布笔记。未发布是纯文本 404，不是 403。笔记更新或公开状态变化时清掉轻量缓存。

完成定义：

- 公开文章 A 写入 `[[文章 B]]` 并保存后，A 的局部图有 B，B 的反向链接有 A，全局图有 A 与 B 的边。
- 公开文章 A 写入 `[[私密草稿 C]]` 后，未登录访客在局部图、全局图、`/llms.txt` 中都看不到 C，也看不到 C 的路由。
- 浏览器访问 `/llms.txt` 和已发布笔记的 `/raw/:slug.md` 得到纯文本，不是 HTML 页面。

### 7.3 Phase 3（不做）

不要实现：RAG、embeddings、向量检索、站内 AI 对话、MCP、API key、邀请码、成员注册或审批。

## 8. 安全

- 仓库、镜像构建上下文、`.env.example` 不含真实密码、会话密钥或远程地址
- 上传校验 MIME 嗅探与大小；存储名随机
- Markdown 渲染路径不执行原文里的 HTML
- 访问笔记、目录、资源的仓库函数显式接收 viewer（访客或主人）。草稿对访客表现为不存在
