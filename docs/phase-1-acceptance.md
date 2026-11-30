# Phase 1 验收

对照 `PRD.md` 第 7.1 节。日期：2026-11-30。

## 命令

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过，`tsc --noEmit` 退出码 0 |
| `npm run lint` | 通过，eslint 无报告 |
| `npm test` | 通过，6 项（slug、目录树、会话、Markdown/Mermaid/sanitize、异地同步跳过判断、草稿对访客不可见） |
| `npm run build` | 通过，Next.js 15.5.29 |
| `npx tsx scripts/verify-dod.ts` | 通过。草稿 URL 为 404；首页和目录不含草稿标题；上传、保存、再读回图片地址；发布后首页、目录、文章均为 200，HTML 含 `hljs`、`mermaid` 和图片地址；备份包 `data/backups/kb-2026-11-30T14-04-16-080Z.tar.gz`，内有 `database.dump`、`notes/<slug>.md`、`uploads/<file>`；输出 `offsite sync skipped: no remote configured` |
| `docker compose up -d db` | 通过，`pgvector/pgvector:pg16` healthy，扩展 `vector` 已创建 |
| `docker compose up -d --build` | 通过。`zhiyuan-app-1` healthy，Nginx 在 43124。`/api/health` 200，已发布文章 200，不存在的笔记 404 |
| 浏览器走查 `http://127.0.0.1:43123` | 通过，见下 |

## DoD

1. **未登录访问草稿 URL 返回 404，不是 403。首页和目录不显示未发布笔记。**  
   `verify-dod` 对草稿 `GET /notes/<slug>` 得到 404，响应正文不含标题。同时的首页和 `/directory` 不含该标题。仓库测试 `drafts stay invisible until published` 也通过。Nginx 上不存在的笔记同样是 404。

2. **主人能登录，创建和编辑，粘贴或上传图片，保存，刷新后数据还在。**  
   浏览器使用 `OWNER_EMAIL` 登录。新建「发布后的第一篇」，上传 `/tmp/zhiyuan-dot.png`，正文插入 `![zhiyuan-dot](/assets/....png)`。保存后刷新，标题、代码、Mermaid 原文和图片标记都还在。

3. **一键发布后，访客立刻在首页和目录看到文章；排版、代码块正确；阅读页 Mermaid 成图。**  
   点击发布后的提示是「已发布。首页和目录现在能看到这篇文章。」退出后，首页和目录都列出这篇文章。阅读页是三栏；代码块为深色底并带 `ts` 标签；Mermaid 画出「草稿 → 发布 → 首页」，不是原文 `graph TD`。约 390px 宽时正文不横向溢出，目录在对话框里。

4. **手动备份打出带日期的包；远程未配置时异地同步跳过且命令成功。**  
   `npm run backup` 退出码 0。包内有 `database.dump`、完整 Markdown、uploads。日志为 `offsite sync skipped: no remote configured`。

5. **typecheck / lint / build 通过。Compose 能启动数据库和应用。README 说明本地运行、播种主人和如何核对 DoD。**  
   见上表。README 写了 `docker compose up -d db`、`db:migrate`、`db:seed`、`dev`、备份和整站 Compose。

## 未做

没有实现 Phase 2 / Phase 3：无 wikilink、图谱页、`/llms.txt`、`/raw/:slug.md`、向量检索、MCP、邀请码或注册。
