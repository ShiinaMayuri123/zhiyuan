# Phase 2 交接

第二期已经做完。验收记录在 `docs/phase-2-acceptance.md`。不要从这里开始第三期。

## 已落地

- `note_links` 迁移：`drizzle/0001_note_links.sql`。`notes.title` 唯一。`domains.color_hex` 按色板上色。
- 保存笔记时用 `parseWikilinks` 重建出边，并按标题补上断链、断开已经对不上的旧标题。
- 编辑器输入 `[[` 调用 `GET /api/notes/titles` 做标题补全。代码块内不弹出。
- 已发布双链渲染成 `/notes/:slug`。访客看不到私密或不存在目标的 slug。
- 阅读页右栏 1 跳关系，文末反向链接。`/graph` 使用 `react-force-graph-2d`。
- `GET /llms.txt`、`GET /llms-full.txt`、`GET /raw/:slug.md`。未发布是纯文本 404。笔记写入、发布切换、删除会清空 `src/server/public-text-cache.ts`。
- `/llms.txt` 的摘要会去掉尚未公开的 `[[标题]]`，避免索引里出现私密标题。

## 关键文件

| 路径 | 作用 |
| --- | --- |
| `src/lib/wikilink.ts` | 双链解析 |
| `src/server/services/note-links.ts` | 保存时同步出边 |
| `src/server/repositories/notes.ts` | 保存事务、标题搜索、公开语料 |
| `src/server/repositories/graph.ts` | 局部图与全局图，按 viewer 过滤 |
| `src/server/markdown.ts` | 双链渲染 |
| `src/components/wikilink-completion.ts` | 编辑器补全 |
| `src/components/star-graph.tsx` | 力导向图画布 |
| `src/app/graph/page.tsx` | 全局星图 |
| `src/app/llms.txt/route.ts` | 公开索引 |
| `src/app/llms-full.txt/route.ts` | 公开全文 |
| `src/app/raw/[slug]/route.ts` | 单篇 Markdown |

## 验证

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npx tsx --conditions=react-server scripts/verify-phase2.ts
```

`scripts/verify-phase2.ts` 需要开发服务器和已播种的主人账号。它使用 `.env` 里的主人密码登录，不要把密码写进输出或提交。
