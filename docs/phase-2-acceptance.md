# Phase 2 验收

日期：2026-12-04。分支 `cursor/phase-2-wikilinks-graph-278b`。

## 命令

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run lint` | 通过 |
| `npm test` | 通过。12 项，含双链隐私集成测试和 `/llms` 摘要测试 |
| `npm run build` | 通过 |
| `npx tsx --conditions=react-server scripts/verify-phase2.ts`（开发服务器 `http://127.0.0.1:43123`） | 通过，输出 `phase 2 http checks passed` |

`npm run db:migrate` 已在本机 PostgreSQL 16 上应用 `0001_note_links`。Docker Compose 这次没有启动，本机没有 Docker。

## 对照 PRD 第 7.2 节

1. 已发布文章 A 写入 `[[文章 B]]` 并保存。
   - 操作：`scripts/verify-phase2.ts` 创建并发布 A、B，A 的正文是 `见 [[文章 B]] 与 [[私密草稿 C]]`。再在浏览器打开 `/notes/p2-a-dod` 与 `/notes/p2-b-dod`。
   - 观察到：A 的 `data-local-graph` 含 B 的 slug；B 的页面底部出现 A 的标题；`/graph` 的无障碍边列表含 `A>B`。浏览器右栏关系图同时画出 A 和 B，B 的「引用了本篇的笔记」列出 A。
   - 结论：通过。

2. 已发布文章 A 写入 `[[私密草稿 C]]`。未登录不能在局部图、全局图、`/llms.txt` 看到 C。
   - 操作：同一脚本不带 cookie 请求 A、`/graph`、`/llms.txt`。集成测试 `src/server/repositories/links.test.ts` 另外覆盖「先写断链、后建文再补上」以及代码块里的 `[[标题]]` 不建边。
   - 观察到：A 的 HTML 没有 C 的 slug，也没有 C 的正文；关系数据里没有 C。`/graph` 没有 C 的标题或 slug。`/llms.txt` 没有 C 的标题或 slug。C 的 `/notes` 与 `/raw` 都是 404，响应体没有标题。浏览器未登录时右栏只有 B，星图里没有 C。
   - 结论：通过。公开正文里仍能看到作者写下的「私密草稿 C dod」这几个字，但是普通文本，没有链接。

3. `/llms.txt` 与已发布笔记的 `/raw/:slug.md` 是纯文本。
   - 操作：脚本检查状态码、`content-type` 和正文。
   - 观察到：两者都是 `text/markdown`，正文以 Markdown 开头，不是 `<html`。未发布的 `/raw` 是 `text/plain` 的 `没有找到这篇文章`，状态码 404。
   - 结论：通过。

## 浏览器

在 `http://127.0.0.1:43123` 用桌面和约 390px 窄屏看过：

- 未登录阅读页：B 可点击，C 不可点击；右栏关系只有 B；B 的反向链接有 A。
- `/graph`：力导向图、搜索「文章 B dod」后聚焦并变淡其他节点、悬停时邻居和连线高亮、点击进入文章、关掉「未归类」后变成「没有符合筛选的笔记」。窄屏仍能看到图，并有「手机上可以双指缩放」的提示。
- 登录后在编辑器文末输入 `[[`，补全列表出现已发布和草稿标题。按 Esc 后没有保存。

页面没有控制台报错。
