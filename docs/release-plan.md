# 1.0 交付计划：可打包上线

对照 `PRD.md` 三期能力已齐。本期不新开产品功能，只把完整树接到可交付形态。

## 背景

- `main` 目前只有第一期 + 第二期。
- 第三期已合进 `cursor/phase-2-wikilinks-graph-278b`，尚未进 `main`。
- 本分支从完整树开出，目标合入 `main`，一次带上第三期与上线打包。

## 范围

1. Compose / Nginx 改为容器内网互通（`db`、`app`），去掉依赖宿主机转发的默认路径。
2. 生产启动前校验：拒绝示例口令、过短或占位 `SESSION_SECRET`。
3. 备份还原脚本、定时备份示例、HTTPS 入口示例。
4. `docs/deploy.md` 与 README：单机一键上线、升级、备份、验收。
5. 版本号 `1.0.0`，验收清单 `docs/release-1.0-acceptance.md`。

## 不做

- 不改视觉主题，不做新 PRD 功能。
- 不把真实密钥写进仓库。
- 不强制公开源码许可证；交付说明写明自用/商业分发由仓库主人决定。

## 验证

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run preflight   # 在已配置真实 .env 时通过；占位符生产配置应失败
```
