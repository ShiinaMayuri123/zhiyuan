# 知园 1.0 交付验收

日期：2026-12-10。范围：三期产品能力齐备 + 可打包上线。

## 命令

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run lint` | 通过 |
| `npm test` | 通过，29 项（含 `preflight` 3 项） |
| `npm run build` | 通过（Next.js 15.5.29；首次因 Google 字体偶发失败，重试成功；Dockerfile 已加一次重试） |
| `NODE_ENV=production npm run preflight`（`.env.example` 占位符） | 失败（预期），拒绝示例密钥与 `@example.com` |
| 真实密钥 + `NODE_ENV=production npm run preflight` | 通过，并对 `COOKIE_SECURE=false` 给出警告 |

本环境无 Docker 守护进程，未在此实测 `docker compose up -d --build`。Compose 文件已改为容器内网 `db` / `app`。

## 交付项

1. **完整代码进 `main` 的路径**：本分支含第一至第三期与上线打包；合并后 `main` 具备写作、星图、邀请门禁、站内 AI、MCP。
2. **Compose 内网**：`app` 连 `db:5432`，`nginx` 反代 `app:3000`；数据库与应用端口默认只绑 `127.0.0.1`。
3. **生产预检**：占位密钥在 `NODE_ENV=production` 下拒绝启动；可用 `ZHIYUAN_SKIP_PREFLIGHT=1` 仅供实验。
4. **运维文档**：`docs/deploy.md`、`deploy/Caddyfile.example`、`deploy/backup.cron.example`、`npm run restore`。
5. **版本**：`package.json` → `1.0.0`；`/api/health` 返回 `{ ok, version }`。

## 未在本环境实测

- 真实公网域名 + Caddy 证书申请。
- 客户机 Claude Code / Cursor 连远程 MCP（需公网 HTTPS 与真实 API key）。
- `docker compose up -d --build`（本 VM 无 Docker）。
