# Phase 1 计划

对照 `PRD.md` 第 7.1 节。不实现第 7.2、7.3 节。

## 结构

- `src/server/env.ts`：zod 环境变量
- `src/server/db`：Drizzle schema（users、domains、notes、assets）与 migration
- `src/server/auth`：argon2、签名 cookie、viewer
- `src/server/repositories`：显式 viewer
- `src/server/markdown.ts`：sanitize、代码高亮、Mermaid 容器
- `src/app`：首页、目录、三栏阅读、登录、草稿、领域、编辑器、上传
- `scripts/backup.ts` 与 `src/server/offsite.ts`：日期包；远程未配置则跳过
- `docker-compose.yml`、`Dockerfile`、`nginx/nginx.conf`

## 验证

1. `typecheck` / `lint` / `test` / `build`
2. Compose 启动数据库；迁移并播种主人
3. 脚本：草稿 URL 为 404，首页和目录不含草稿，发布后立刻可见，备份包含 dump、Markdown、uploads，异地同步跳过
4. 浏览器：登录、写作、粘贴或上传图片、刷新、发布、访客视角、Mermaid 与代码块
5. Compose 启动 app 与 nginx，健康检查通过
6. 把命令结果写入 `docs/phase-1-acceptance.md`
