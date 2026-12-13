# 知园 1.0

个人云端知识库。主人在浏览器写 Markdown，草稿默认私密；发布后访客能在首页、目录、三栏阅读页和知识星图里看到。受邀成员可以站内提问（只检索公开笔记），主人可以用 API key 接远程 MCP。规格见 `PRD.md`，工程约定见 `AGENTS.md`，上线步骤见 `docs/deploy.md`。

## 本地开发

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

本地 HTTP 保持 `COOKIE_SECURE=false`。放到 HTTPS 前面时改为 `true`。

## 检查

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run preflight   # NODE_ENV=production 时拒绝示例密钥
```

## 用 Docker Compose 打包上线

```bash
# .env 必须换成真实密钥，不能用 .env.example 占位符
docker compose up -d --build
curl -s http://127.0.0.1:43124/api/health
```

- Postgres（pgvector/pg16）：仅本机 `127.0.0.1:5432`
- 应用：容器内网 `app:3000`，本机调试口 `127.0.0.1:43125`
- Nginx 入口：<http://127.0.0.1:43124>
- 启动时：生产预检 → 迁移 → 播种主人
- 备份：`docker compose exec app npm run backup`
- 还原：`docker compose exec app npm run restore -- /app/data/backups/kb-….tar.gz`

公网 HTTPS、定时备份、升级步骤见 `docs/deploy.md`。

## 能力一览

### 写作与公开

- 登录后写作、上传图片（≤10MB）、一键发布
- 未登录访问草稿 → **404**（不是 403）；首页与目录不出现草稿

### 双链与星图

- `/graph` 全站星图；阅读页局部关系与反向链接
- 编辑器输入 `[[` 标题补全
- `GET /llms.txt`、`/llms-full.txt`、`/raw/:slug.md` 仅已发布内容

### 门禁、问答与 MCP

在 `.env` 按需填写（不要提交真实密钥）：

```bash
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=
CHAT_MODEL=gpt-4o-mini
EMBEDDING_MODEL=text-embedding-3-small
```

- `/login`：邀请码注册或提交申请
- `/admin/access`：邀请、配额、向量重建、MCP 密钥与客户端配置
- `/ai`：成员只能检索已公开笔记，受每日配额限制
- `POST /api/mcp`：Bearer API key；`create_draft` 永远是私密草稿

```bash
npx tsx --conditions=react-server scripts/verify-phase3.ts
```

## 备份

```bash
npm run backup
```

包在 `data/backups/kb-<时间>.tar.gz`：`database.dump`、全部笔记 Markdown（含草稿）、`uploads/`、`manifest.json`。  
`BACKUP_RCLONE_REMOTE` / `BACKUP_GIT_REMOTE` 都为空时打印 `offsite sync skipped: no remote configured`，退出码 0。
