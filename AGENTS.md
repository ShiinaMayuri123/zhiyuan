# 工程约定

本文件是实现标准。产品行为以 `PRD.md` 为准。两者冲突时，先改对话里的假设，再改代码，不要悄悄加范围。

## 1. 范围

当前只做 PRD 第 7.1 节 Phase 1。不要实现第 7.2、7.3 节列出的能力，也不要为它们预留可调用的解析器、页面或数据表。

## 2. 语言与类型

- TypeScript strict。禁止 `any`（含 `as any` 与 `eslint-disable` 放行）
- 环境变量和外部输入用 zod 解析后再使用
- 请求体不要直接塞进 SQL

## 3. 分层

- `src/app`：路由、页面、Route Handler。不写查询
- `src/server/repositories`：笔记、领域、上传文件的读写。每个导出函数的第一个参数是 `Viewer`
- `Viewer` 只有 `{ role: "visitor" }` 或 `{ role: "owner"; userId; name; email }`
- 访客读取草稿得到 `null` 或空列表，由页面变成 404，而不是 403
- 身份播种和登录发生在 viewer 存在之前，放在 `src/server/auth`，不绕过笔记仓库去查草稿

## 4. 安全

- 密码只存 argon2 哈希
- cookie 名 `kb_session`：HttpOnly，SameSite=Lax，Path=/。`COOKIE_SECURE=true` 或生产环境且未显式关闭时加 Secure
- `.env` 不入库。`.env.example` 只有占位符
- 上传：大小 ≤ 10MB，魔数嗅探，存储名为 16 字节随机十六进制加扩展名
- Markdown 不开启原始 HTML，渲染结果 sanitize

## 5. 工作方式

### 5.1 先写计划

动代码前在 `docs/phase-1-plan.md` 写清本期文件与验证步骤。计划与 PRD 冲突时以 PRD 为准并先改计划。

### 5.2 提交

Conventional Commits，本期 scope 固定为 `p1`：

```
feat(p1): ...
fix(p1): ...
docs(p1): ...
chore(p1): ...
```

### 5.3 阶段验收

Phase 1 做完时，在回复中给出验收清单，并写入 `docs/phase-1-acceptance.md`。清单必须包含：

- 实际运行的命令和结果（通过、失败、跳过）
- 对照 PRD 第 7.1 节 DoD 的逐条操作、观察到的结果、结论

没有实测的条目写「未验证」和原因，不要标成通过。

## 6. 命令

在仓库根目录执行。先复制 `.env.example` 为 `.env` 并改掉占位符。

```bash
docker compose up -d db
npm run db:migrate
npm run db:seed
npm run dev
```

开发服务器：<http://127.0.0.1:43123>

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run backup
docker compose up -d --build
```

`npm run backup` 在 `BACKUP_RCLONE_REMOTE` 与 `BACKUP_GIT_REMOTE` 都为空时仍成功，并打印 `offsite sync skipped: no remote configured`。

完整栈的 Nginx 入口是 <http://127.0.0.1:43124>。本地 HTTP 请保持 `COOKIE_SECURE=false`。放到 HTTPS 前面时改为 `true`。

应用容器内备份：

```bash
docker compose exec app npm run backup
```

## 7. 不要做的事

- 不解析 `[[wikilink]]`，不做自动补全
- 不做局部图或全局图
- 不做 `/llms.txt`、`/raw/:slug.md`
- 不做 embeddings、RAG、向量检索，即使数据库镜像带 pgvector
- 不做 MCP、邀请码、注册和成员审批
