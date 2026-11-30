import assert from "node:assert/strict";
import test from "node:test";
import { renderMarkdown } from "./markdown";

test("renders code and mermaid without raw html", async () => {
  const source = [
    "## 阅读",
    "",
    "<script>alert(1)</script>",
    "",
    "```ts",
    "const n = 1;",
    "```",
    "",
    "```mermaid",
    "graph TD",
    "  A-->B",
    "```",
    "",
    "![](javascript:alert(1))",
    "",
  ].join("\n");
  const { html, toc } = await renderMarkdown(source);
  assert.equal(html.includes("<script"), false);
  assert.equal(html.includes("javascript:"), false);
  assert.match(html, /hljs/);
  assert.match(html, /class="mermaid"/);
  assert.equal(html.includes("图片无法显示"), true);
  assert.equal(toc[0]?.id.startsWith("h-"), true);
  assert.match(html, new RegExp(`id="${toc[0]?.id ?? ""}"`));
});
