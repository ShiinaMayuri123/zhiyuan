# 代码完善计划（excellence）

对照 PRD 安全与产品体验，修代码缺口，不新开功能面。

## 改动

1. 图片：未关联或草稿附件对访客 404
2. 摘要：写入时用已发布标题集脱敏，支持手写摘要
3. Nginx / `publicOrigin`：保留上游 `X-Forwarded-Proto`
4. 问答：流式失败退回用户消息，不白扣配额
5. 索引：ingest 前先清空该笔记旧块
6. 登录：限流 + 缺失用户仍跑 argon2
7. 写接口：无 Origin 且带会话 cookie 时拒绝；健康检查探库
8. 阅读页主人可切换公开；`publishedAt` 只在首次公开写入

## 验证

```bash
npm run typecheck && npm run lint && npm test && npm run build
```
