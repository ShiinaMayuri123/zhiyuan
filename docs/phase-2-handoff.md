# Phase 2 交接

本分支在第二期中途暂停。第一期行为没有改。不要从这里开始第三期。

## 已经落地

- `docs/phase-2-plan.md`：第二期范围、文件和验证命令。产品以仓库外附件里的完整 PRD 为准；仓库里的 `PRD.md` / `AGENTS.md` 仍是第一期简版，还没改。
- `src/lib/wikilink.ts`：从 Markdown 抽出 `[[标题]]`、`[[标题|别名]]`，并去掉标题里的 `#小节`。围栏代码、行内代码不计入。解析走 remark，所以和阅读渲染用的是同一套代码块规则。
- `src/lib/wikilink.test.ts`：上面两条的单元测试，已挂进 `npm test`。
- 尚未接线、可以接着用的小模块：
  - `src/lib/domain-color.ts`：领域色板、`未归类` 颜色、`normalizeHex`
  - `src/lib/graph.ts`：星图节点、边、图例、反向链接的类型
  - `src/server/public-text-cache.ts`：进程内字符串缓存，`invalidatePublicTextCache()` 会清空

## 没有做

这些文件曾经开始写过，因为没有迁移、保存路径会在缺表时把第一期写坏，已经撤掉，工作区里不要再找它们：

- `note_links` 迁移，以及 `notes.title` 唯一约束、`domains.color_hex`
- 保存笔记时重建出边、新标题回补断链（`src/server/services/note-links.ts` 已删）
- 编辑器输入 `[[` 的标题补全，以及 `GET /api/notes/titles`
- 阅读页把已发布双链渲染成站内链接，私密或不存在的双链对访客变成普通文本
- 阅读页 1 跳局部图和底部反向链接
- `/graph` 力导向星图
- `GET /llms.txt`、`GET /llms-full.txt`、`GET /raw/:slug.md` 和缓存失效
- 双链隐私和纯文本接口的集成测试
- `docs/phase-2-acceptance.md`
- 依赖还没加：`react-force-graph-2d`、`@codemirror/autocomplete`（补全包可能已是间接依赖，接线时再显式装）

仓库 schema 仍是第一期：`notes.status` 为 `draft` | `published`，正文 `content`，摘要 `excerpt`。不要改成附件草案里的 `is_published` / `content_md` / `summary`。

## 接着做的顺序

1. 按 `docs/phase-2-plan.md` 改 `src/server/db/schema.ts`，用 drizzle-kit 生成 `drizzle/0001_*.sql`，并写进 `drizzle/meta/_journal.json`。迁移里给已有领域涂色。本地先有数据库再 `npm run db:migrate`。
2. 在笔记保存事务里调用双链同步：删掉该笔记旧出边，写入 `parseWikilinks` 的结果，按标题填 `target_note_id`；标题新建或改名时，把 `target_title_raw` 等于新标题的空目标补上，并把仍指向本笔记但原始标题已经对不上的边断开。标题冲突返回「已经有一篇笔记用了这个标题」。
3. 主人用的 `GET /api/notes/titles?q=`，编辑器里 `[[` 打开补全。代码块内不要弹。
4. `renderMarkdown` 接受「标题 → slug」映射。访客只映射已发布笔记。映射不到的双链只输出别名或标题，不要输出 slug。预览和阅读页走同一条路径。
5. 阅读页右栏 1 跳图，底部反向链接。访客过滤 `status = published`。直接打开草稿仍是 404，正文不泄露标题。
6. `/graph` 用 `react-force-graph-2d`（客户端动态加载，避免 SSR 碰 `window`）。领域颜色开关、搜索聚焦、悬停邻居、点击进文章。
7. 三个纯文本接口固定用访客身份读已发布笔记。`/raw/:slug.md` 的未发布是纯文本 404，不是 403，也不是 HTML。笔记创建、更新、发布切换、删除时调用 `invalidatePublicTextCache()`。
8. 补测试：公开文章里的 `[[私密草稿]]` 不出现在局部图、全局图、`/llms.txt`，HTML 里没有私密 slug。然后写 `docs/phase-2-acceptance.md`，并只在 README 里补新路由和怎么重做第二期 DoD。

## 怎么验证

第一期命令仍然适用。先复制 `.env.example` 为 `.env` 并改掉占位符，不要把 `.env` 或主人密码提交。

```bash
docker compose up -d db
npm run db:migrate
npm run db:seed
npm run typecheck
npm run lint
npm run test
npm run build
```

暂停时这台环境没有 Docker。本机曾用 Ubuntu 的 PostgreSQL 16 加 `postgresql-16-pgvector` 起过库，库名 `kb`，用户与 `.env.example` 里的占位符一致。那份 `.env` 只在运行机器上，不在仓库里。

第二期 DoD 还没跑。下一轮至少要看到：

1. 已发布 A 写入 `[[文章 B]]` 并保存后，A 的局部图有 B，B 的反向链接有 A，全局图有 A—B 边。
2. A 写入 `[[私密草稿 C]]` 后，未登录访客在局部图、全局图、`/llms.txt` 里都看不到 C，也看不到 C 的路由。
3. `GET /llms.txt` 和 `GET /raw/:slug.md` 是纯文本，不是 HTML 页面。未发布 slug 返回 404。

## 关键路径

| 路径 | 状态 |
| --- | --- |
| `docs/phase-2-plan.md` | 计划，仍有效 |
| `src/lib/wikilink.ts` | 解析器，已测，未接到保存和渲染 |
| `src/server/db/schema.ts` | 未改，还没有 `note_links` |
| `src/server/repositories/notes.ts` | 未改，保存还不解析双链 |
| `src/server/markdown.ts` | 未改，`[[...]]` 仍是普通文本 |
| `src/components/note-editor.tsx` | 未改，没有补全 |
| `src/app/notes/[slug]/page.tsx` | 未改，没有局部图和反向链接 |
| `drizzle/0000_init.sql` | 第一期迁移，不要改已发布的文件，新表用下一次迁移 |
