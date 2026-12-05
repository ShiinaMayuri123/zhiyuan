# Phase 2 计划

对应 PRD 第二期（附件中的「双链自动解析、局部/全局星图与外部 AI 索引」）。不实现第三期：邀请码、注册审批、站内 AI、embeddings、RAG、MCP、API key。

沿用第一期的表和字段名：`notes.status`（`draft` / `published`）表示是否公开，正文是 `content`，摘要是 `excerpt`。不把它们改成附件草案里的 `is_published` / `content_md` / `summary`。

## 数据

- 新增迁移 `note_links`：`source_note_id` 级联删除，`target_note_id` 可空且目标删除时置空，`target_title_raw` 保存 `[[标题]]` 的标题。唯一约束 `(source_note_id, target_title_raw)`。
- `notes.title` 增加唯一约束，双链按标题精确匹配。重名保存返回「已经有一篇笔记用了这个标题」。
- `domains.color_hex` 用于星图着色。新建领域按固定色板轮流赋值，已有领域在迁移里按顺序上色。

## 保存时的双链

文件：`src/lib/wikilink.ts`、`src/server/services/note-links.ts`、`src/server/repositories/notes.ts`。

- 用 remark 抽出正文里的 `[[标题]]` 和 `[[标题|别名]]`。围栏代码、缩进代码和行内代码不计入。可选的 `#小节` 不参与标题匹配。
- 保存（新建或更新）放在同一事务：先删掉该笔记的旧出边，再写入新出边，并用当前标题回填 `target_note_id`。
- 标题被占用或改名时：把 `target_title_raw` 等于新标题的断链补上；把仍指向本笔记但原始标题已经对不上的边重新断开。

## 编辑器

`src/components/wikilink-completion.ts`、`src/components/note-editor.tsx`、`GET /api/notes/titles`。

输入 `[[` 时向主人标题搜索要结果，浮层列出标题。只允许主人调用。代码块内不弹出。

## 渲染与阅读页

- 访客：只有已发布目标渲染成 `/notes/:slug`。私密或不存在的双链变成别名或标题的普通文本，HTML 里不出现目标 slug。
- 主人：自己的草稿也可以点开。
- 阅读页右栏：1 跳局部图（出链和入链）。底部：引用了本篇的笔记。未公开节点对访客不返回。

## 全局星图

`/graph`。依赖 `react-force-graph-2d`（PRD 允许的力导向库）。按领域颜色筛选、搜索聚焦、悬停高亮邻居、点击打开文章。窄屏保留可缩放的图，并提示电脑浏览更合适。

## 外部纯文本

- `GET /llms.txt`：只含已发布笔记，按领域分组，每条是标题、`/raw/:slug.md`、一句话摘要。
- `GET /llms-full.txt`：已发布笔记的 Markdown 拼接。
- `GET /raw/:slug.md`：`text/markdown`。未发布或不存在都是纯文本 404，不返回 403，正文不带标题。
- 进程内轻量缓存。笔记创建、更新、发布切换、删除时清空。

这三条接口固定用访客视角读取，已登录主人也不会从这里拿到草稿。

## 验证

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

另外用浏览器和 curl 核对第二期三条 DoD，结果写入 `docs/phase-2-acceptance.md`。
