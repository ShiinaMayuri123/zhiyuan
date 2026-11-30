# 知园

个人云端知识库。主人在浏览器里写 Markdown，草稿只对自己可见；一键发布后，访客能在首页、目录和三栏阅读页看到。规格见 `PRD.md`，工程约定见 `AGENTS.md`。本期只做 Phase 1。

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

## 对照 Phase 1 验收

1. 不带 cookie 打开一篇草稿的 `/notes/<slug>`，状态码是 404，不是 403。
2. 首页和 `/directory` 的 HTML 里没有这篇草稿的标题。
3. 登录后新建笔记，粘贴或上传一张图片，保存，刷新，正文和图片还在。
4. 点「发布」。换一个无痕窗口，首页、目录和文章页立刻能看到它；代码块有高亮，Mermaid 围栏画出图。
5. `npm run backup` 生成带日期的包。未配置远程时异地同步被跳过，命令仍然成功。
