# 知园

个人云端知识库。主人在浏览器里写 Markdown，草稿只对自己可见；一键发布后，访客能在首页、目录和三栏阅读页看到。已发布笔记会按 `[[双链]]` 连成星图，并用 `/llms.txt` 给外部网页 AI 读取。受邀成员可以在站内提问，主人可以用 API key 接远程 MCP。规格见 `PRD.md`，工程约定见 `AGENTS.md`。当前做到 Phase 3。

## 本地运行

需要 Node.js 22、Docker Compose，以及 `pg_dump`（PostgreSQL 16 客户端）。

```bash
cp .env.example .env
# 改掉 SESSION_SECRET、OWNER_PASSWORD、POSTGRES_PASSWORD，并让 DATABASE_URL 使用同一个数据库密码

docker compose up -d db
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

开发站点是 [http://127.0.0.1:43123](http://127.0.0.1:43123)。用 `.env` 里的 `OWNER_EMAIL` 和 `OWNER_PASSWORD` 登录。`npm run db:seed` 只在用户不存在时创建主人，不会覆盖已有密码。

本地 HTTP 保持 `COOKIE_SECURE=false`。放到 HTTPS 前面时改为 `true`，cookie 才会带 Secure。

## 检查

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

`npm test` 里的可见性用例需要数据库已经迁移并播种。

## 备份

```bash
npm run backup
```

包写在 `data/backups/kb-<时间>.tar.gz`，里面有：

- `database.dump`：`pg_dump` custom 格式
- `notes/*.md`：全部笔记，含草稿
- `uploads/`：上传的图片
- `manifest.json`

异地同步：

- 设置 `BACKUP_RCLONE_REMOTE`（例如 `b2:bucket/zhiyuan`）后，脚本会 `rclone copy` 这个包
- 设置 `BACKUP_GIT_REMOTE` 后，脚本会把包提交并推到 `BACKUP_GIT_BRANCH`（默认 `main`）
- 两个都留空时打印 `offsite sync skipped: no remote configured`，退出码为 0

不要把真实远程地址写进仓库。

## 用 Docker Compose 跑整站

```bash
docker compose up -d --build
```

- Postgres（pgvector/pg16）：本机 `5432`
- 应用容器通过 `host.docker.internal:5432` 连数据库，Nginx 再通过 `host.docker.internal:43125` 转发到应用。这样在容器之间转发被丢掉的环境里也能通。
- 应用经 Nginx：<http://127.0.0.1:43124>
- 容器启动时会自己迁移并播种主人
- 容器内备份：`docker compose exec app npm run backup`

只启动数据库：`docker compose up -d db`。

## Phase 2 路由

- `/graph`：全站知识星图。可按领域颜色开关筛选，搜索标题后聚焦，悬停高亮相邻笔记，点击打开文章。
- `/notes/<slug>`：右栏是这篇笔记的 1 跳关系，文末是「引用了本篇的笔记」。
- 编辑页输入 `[[` 会按标题搜索并补全。
- `GET /llms.txt`：已发布笔记索引，按领域分组。
- `GET /llms-full.txt`：已发布笔记的 Markdown 拼接。
- `GET /raw/<slug>.md`：单篇已发布 Markdown。未发布返回纯文本 404，不是 403，也不返回 HTML。

这三条文本接口只列出已发布笔记。笔记保存、发布或撤回后，进程内缓存会清空。

## Phase 3

在 `.env` 里按需填写（不要把真实密钥提交进仓库）：

```bash
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=
CHAT_MODEL=gpt-4o-mini
EMBEDDING_MODEL=text-embedding-3-small
```

`LLM_API_KEY` 为空时站点仍能启动。问答会提示尚未配置，并且不扣每日次数。向量列固定 1536 维。

- `/login`：登录，或凭邀请码注册；没有邀请码则提交申请，等主人在 `/admin/access` 批准。
- `/admin/access`：邀请码、用户配额与停用、重建向量索引、MCP 密钥和客户端配置。
- `/ai`：已登录的成员和主人使用。成员只能检索已公开笔记，并且受每日配额限制。
- `POST /api/mcp`：`Authorization: Bearer` API key。工具为 `search_notes`、`get_note`、`list_notes`、`create_draft`（永远是私密草稿）。

验收脚本（需要开发服务器，以及一个可用的或本地模拟的大模型接口）：

```bash
npx tsx --conditions=react-server scripts/verify-phase3.ts
```

## 对照 Phase 1 验收

1. 不带 cookie 打开一篇草稿的 `/notes/<slug>`，状态码是 404，不是 403。
2. 首页和 `/directory` 的 HTML 里没有这篇草稿的标题。
3. 登录后新建笔记，粘贴或上传一张图片，保存，刷新，正文和图片还在。
4. 点「发布」。换一个无痕窗口，首页、目录和文章页立刻能看到它；代码块有高亮，Mermaid 围栏画出图。
5. `npm run backup` 生成带日期的包。未配置远程时异地同步被跳过，命令仍然成功。

## 对照 Phase 2 验收

1. 发布文章 A 和文章 B。在 A 里写 `[[文章 B 的标题]]` 并保存。打开 A，右侧关系里有 B；打开 B，底部「引用了本篇的笔记」有 A；打开 `/graph`，能看到 A 与 B 相连。
2. 再建一篇不发布的草稿 C。在 A 里写 `[[草稿 C 的标题]]` 并保存。退出登录后，A 的关系、`/graph` 和 `/llms.txt` 里都没有 C，页面源码里也没有 C 的 `/notes/` 地址。
3. 不带 cookie 访问 `/llms.txt`，以及一篇已发布笔记的 `/raw/<slug>.md`。响应是 `text/markdown`，正文是 Markdown，不是网页。草稿的 `/raw/<slug>.md` 是 404 纯文本。
