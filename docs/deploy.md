# 知园 1.0 上线手册

面向单台 Linux 云服务器：Docker Compose 打包、HTTPS、备份与升级。

## 1. 准备

- 一台有公网 IP 的 Linux（2 核 / 2GB 起）
- 已安装 Docker 与 Docker Compose 插件
- 域名已解析到该机器（要用 HTTPS 时）

```bash
git clone https://github.com/ShiinaMayuri123/zhiyuan.git
cd zhiyuan
git checkout main
cp .env.example .env
```

编辑 `.env`，至少改掉这些：

| 变量 | 要求 |
| --- | --- |
| `POSTGRES_PASSWORD` | 强密码；字母数字最省事（避免 `@` `#` 弄坏 `DATABASE_URL`） |
| `DATABASE_URL` | 与上面同一套用户、密码、库名；Compose 内网主机名是 `db` |
| `SESSION_SECRET` | ≥32 随机字符，不能是示例文案 |
| `OWNER_EMAIL` | 真实邮箱，不要 `@example.com` |
| `OWNER_PASSWORD` | ≥12 字符，不能是 `change-me` |
| `COOKIE_SECURE` | 公网 HTTPS 设 `true`；仅本机 HTTP 调试才 `false` |
| `LLM_*` | 要用站内问答 / 向量时再填；可先留空 |

本地开发继续用 `DATABASE_URL=...@127.0.0.1:5432/...`。  
`docker compose` 会忽略 `.env` 里的 `DATABASE_URL`，改写成容器内网地址 `postgres://...@db:5432/...`。

## 2. 一键启动

```bash
docker compose up -d --build
curl -s http://127.0.0.1:43124/api/health
```

期望返回含 `"ok":true` 的 JSON。浏览器打开 `http://服务器IP:43124`，用 `OWNER_EMAIL` / `OWNER_PASSWORD` 登录。

容器启动时会：生产预检 → 迁移 → 播种主人 → 启动 Next。  
若仍用 `.env.example` 占位符，应用容器会拒绝启动，这是预期行为。

## 3. HTTPS（推荐 Caddy）

```bash
# 安装 Caddy 后，复制示例并改域名
cp deploy/Caddyfile.example /etc/caddy/Caddyfile
# 编辑 example.com → 你的域名
systemctl reload caddy
```

然后把 `.env` 的 `COOKIE_SECURE=true`，再 `docker compose up -d`。

## 4. 备份与还原

```bash
# 立刻打一份
docker compose exec app npm run backup

# 定时：见 deploy/backup.cron.example
```

还原（会覆盖当前数据库与 uploads，先停写再操作）：

```bash
docker compose exec app npm run restore -- /app/data/backups/kb-某时间.tar.gz
docker compose restart app
```

异地：配置 `BACKUP_RCLONE_REMOTE` 或 `BACKUP_GIT_REMOTE`。都为空时备份仍成功，只写本地卷。

## 5. 升级

```bash
cd /path/to/zhiyuan
git pull
docker compose up -d --build
```

迁移由入口脚本自动执行。升级前先备份。

## 6. 交付验收清单

1. 未登录打开一篇草稿 URL → 404。
2. 发布一篇后，无痕窗口首页能看到。
3. `/graph`、`/llms.txt` 仅含已发布内容。
4. `/admin/access` 能发邀请码；成员无法问出私密草稿里的独有事实。
5. `POST /api/mcp` 用新密钥可 `list_notes`；`create_draft` 一定是草稿。
6. `npm run backup`（或容器内）生成 `data/backups/kb-*.tar.gz`。

## 7. 售卖 / 交付给客户时

- 给客户一份改好占位符的 `.env` 说明，**不要**把你的生产密钥放进 Git。
- 默认数据与品牌可用 `SITE_TITLE`、`SITE_DESCRIPTION`、`OWNER_NAME` 定制。
- 源代码分发与授权由仓库主人自行约定；本仓库未附带开放源码许可证文件。
