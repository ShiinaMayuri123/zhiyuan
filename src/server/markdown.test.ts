import assert from "node:assert/strict";
import test from "node:test";
import { renderMarkdown } from "./markdown";

test("published wikilinks become links and unknown titles stay plain", async () => {
  const source = "见 [[文章 B]] 与 [[私密草稿 C]]，以及 `[[文章 B]]`。";
  const { html } = await renderMarkdown(source, new Map([["文章 B", { slug: "article-b" }]]));
  assert.match(html, /href="\/notes\/article-b"/);
  assert.match(html, /文章 B/);
  assert.match(html, /私密草稿 C/);
  assert.equal(html.includes("article-c"), false);
  assert.equal(html.includes("/notes/private"), false);
  const noteHrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]).filter((href) => href?.startsWith("/notes/"));
  assert.deepEqual(noteHrefs, ["/notes/article-b"]);
  assert.match(html, /\[\[文章 B\]\]/);
});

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
