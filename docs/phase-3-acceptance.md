# Phase 3 验收

本地预览只在这台执行环境的 `127.0.0.1` 上。主人的浏览器打不开这个地址。下面没有主人的密码，也没有 `.env` 里的真实密钥。

## 命令

| 命令 | 结果 |
| :--- | :--- |
| `npm run db:migrate` | 通过。打印 `migrations applied`。本机 PostgreSQL 16 已有 `vector` 扩展，迁移里的 `CREATE EXTENSION` 发出 NOTICE 后继续。 |
| `npm run db:seed` | 通过。打印 `owner created`。 |
| `npx tsc --noEmit` | 通过。 |
| `npm run lint` | 通过。 |
| `npm test` | 通过。26 项，0 失败。含邀请码并发、`member` 检索隔离、每日配额、API key 哈希、`create_draft` 强制私密。 |
| `npm run build` | 通过。第一次因 Google Fonts 的 CSS 解析偶发失败，同一命令重试后编译成功，并列出 `/ai`、`/admin/access`、`/api/mcp`。中间件改动之后又构建了一次，仍然通过。 |
| `npx tsx --conditions=react-server scripts/verify-phase3.ts` | 通过。打印 `phase 3 verification passed`。开发服务器是 `next start` 的 `http://127.0.0.1:43123`，大模型是本机模拟接口。 |

浏览器又走了一遍登录、注册表单、`/admin/access` 和 `/ai`。未登录首页顶栏没有「问答」。注册页有邀请码和申请说明。主人登录后能看到门禁页的四个模块和 Claude Code / Cursor 配置框。站内提问「祁门红茶的做法是什么」出现了可点击的「参考笔记」卡片，点进去是 `/notes/browser-tea`。退出后顶栏再次没有「问答」。

## 对照第三期 DoD

1. **未登录看不到问答入口，调用 AI 接口返回 401。**  
   通过。`scripts/verify-phase3.ts` 检查首页 HTML 没有 `href="/ai"`，`POST /api/ai/chat` 无 cookie 时是 401。未登录打开 `/ai` 由中间件 307 到 `/login?next=/ai`。浏览器里未登录顶栏只有目录、星图、登录。

2. **成员问私密草稿里的独有信息，答不出来；主人问同一句，能答出并带草稿链接。**  
   通过（脚本 + 单测，问答模型是本地模拟器）。模拟器只复述系统提示里的检索片段。私密句是草稿里的「青鸾口令是…」。成员的回答和引用里都没有这句，也没有草稿 slug。主人的回答包含这句，引用里有该草稿。单测 `members cannot retrieve a private chunk and owners can` 直接断言 `member` 的 SQL 结果为空、主人能命中，并且成员 SQL 常量里写死了 `notes.is_published = true`。浏览器里用一篇已发布笔记确认了引用卡片能点开；私密隔离没有在浏览器里再做一遍，以脚本为准。

3. **成员达到每日配额后被拦住，并提示明天再试。**  
   通过。脚本把一名成员的配额改成 1，第一问成功，第二问 HTTP 429，正文含「明天」。单测另插入一条三天前的提问，确认不计入今天，并且超限时不会再写入新问题。

4. **有效 API key 可以 `search_notes` / `get_note` / `list_notes`，`create_draft` 只生成私密草稿，并提供可复制的客户端配置。**  
   通过（HTTP，不是主人电脑上的 Claude Code 或 Cursor）。脚本用创建接口当场返回的明文密钥调用四个工具。`search_notes` 和 `get_note` 能读到私密草稿，`list_notes` 能按草稿状态列出它。`create_draft` 即使传入 `is_published: true`，读回来的 `status` 仍是 `draft`，`/raw/<slug>.md` 对访客是 404，首页也不出现标题。只读密钥调用 `create_draft` 会得到「只能读取」。`Accept: text/event-stream` 时同一地址返回 SSE。浏览器在 `/admin/access` 看到 Claude Code 与 Cursor 两段配置和复制按钮。没有把密钥配进主人的桌面客户端。

## 主人之后要做的事

1. 在服务器 `.env` 填写真实的 `LLM_BASE_URL`、`LLM_API_KEY`、`CHAT_MODEL`、`EMBEDDING_MODEL`。向量列固定 1536 维。密钥留空时站点能启动，问答会提示尚未配置，并且不扣配额。
2. 重启应用后，在 `/admin/access` 点一次「重建全库向量索引」。
3. 生成一把 MCP 密钥，把页面上的配置贴进自己电脑的 Claude Code 或 Cursor。地址要用对外的 HTTPS 源，不要用这台代理环境的 `127.0.0.1`。
4. `COOKIE_SECURE` 在本地 HTTP 保持 `false`，放到 HTTPS 前面再改为 `true`。
