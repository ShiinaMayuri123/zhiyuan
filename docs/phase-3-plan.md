# Phase 3 计划

对应 PRD 第三期：邀请制门禁、权限隔离的站内 AI、远程 MCP。不改 Phase 1/2 的阅读、编辑、星图和 `/llms.txt` 行为，也不做 PRD 明确排除的白板、本地双向同步和无门槛注册。

沿用已落地的字段：正文是 `content`，摘要是 `excerpt`，显示名是 `users.name`，公开与否是 `notes.status`（`draft` / `published`）。为满足检索红线，迁移增加生成列 `notes.is_published`（`status = 'published'`）。`member` 的分块检索 SQL 写死 `notes.is_published = true`。

## 数据

迁移 `drizzle/0002_phase3.sql`：

- `users` 增加 `role`、`status`、`apply_reason`、`daily_ai_quota`。升级时把已有账号标成 `owner` + `active`（Phase 2 只有主人）。
- `invite_codes`、`note_chunks`（`vector(1536)`）、`ai_chat_sessions`、`ai_chat_messages`、`api_keys`。
- 邀请码有 `used_count <= max_uses` 约束。核销用单条条件更新：`used_count < max_uses` 且未过期。

## 门禁

- `/login` 两个标签：登录；邀请码注册（立刻 `active` 并登录）或无码申请（`pending`，不能登录）。
- 核销和建用户在同一个事务里。并发下条件更新不会超发。
- `/admin/access` 仅主人：生成/作废邀请码、批准或停用用户、改 `member` 每日配额、生成/吊销 API key、复制 MCP 配置、重建向量索引。
- `/api/admin/*`：访客 401，`member` 403，主人放行。
- `pending` / `disabled` 不能登录。已登录后被停用，下一次请求按访客处理。

## 分块与问答

- 保存或切换公开状态后异步分块。按 `#`–`###` 切段，块长约 400–600 字，重叠约 10%。配置了 `LLM_API_KEY` 才调用 Embedding。
- `/ai` 与 `POST /api/ai/chat` 只给 `active` 的 `member` 和 `owner`。未登录 401。
- 配额在调用聊天模型之前、在数据库事务里按 `Asia/Shanghai` 自然日计数。超出返回「今日提问次数已用完，请明天再试」，且不调用模型。主人不限额。
- 引用卡片来自检索结果，不来自模型自由发挥。没检索到就要求模型说明知识库未记录。

## MCP

- `POST /api/mcp` 为 Streamable HTTP。`Accept` 含 `text/event-stream` 时用 SSE 包一层 JSON-RPC，否则返回 JSON。`GET /api/mcp` 为已鉴权的 SSE。
- `Authorization: Bearer` 只比对 `api_keys.key_hash`（SHA-256）。明文只在创建响应里出现一次。吊销后的密钥无效。
- 工具：`search_notes`、`get_note`、`list_notes`、`create_draft`。`create_draft` 固定 `status = draft`，丢掉客户端的发布字段。`read_only` 不能写。
- 后台给出 Claude Code 与 Cursor 的配置片段，密钥创建当次可一键复制。

## 环境变量

`LLM_BASE_URL`、`LLM_API_KEY`（可空）、`CHAT_MODEL`、`EMBEDDING_MODEL`。向量维度固定 1536。密钥为空时，分块仍写入，问答接口在调用模型前返回「尚未配置大模型接口」，不扣配额。

## 验证

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npx tsx --conditions=react-server scripts/verify-phase3.ts
```

安全路径另有节点测试：邀请码并发、`member` 检索隔离、配额、API key 哈希、`create_draft` 强制私密。结果写入 `docs/phase-3-acceptance.md`。
