import assert from "node:assert/strict";
import test from "node:test";
import { formatLlmsFull, formatLlmsIndex, formatRawNote, publicSummary, type LlmsNote } from "./llms-format";

const published: LlmsNote = {
  title: "文章 B",
  slug: "article-b",
  content: "正文提到要点。",
  excerpt: "一句话摘要",
  domainId: "d1",
  domainName: "基础原理",
  domainSort: 0,
};

test("llms index and raw note are plain markdown", () => {
  const index = formatLlmsIndex({
    siteTitle: "知园",
    siteDescription: "个人知识库",
    origin: "http://127.0.0.1:43123",
    notes: [published],
  });
  assert.match(index, /\[文章 B\]\(http:\/\/127\.0\.0\.1:43123\/raw\/article-b\.md\): 一句话摘要/);
  assert.equal(index.includes("<html"), false);
  assert.equal(index.includes("私密草稿"), false);

  const raw = formatRawNote(published);
  assert.match(raw, /^---\ntitle: "文章 B"\nsummary: "一句话摘要"\n---\n\n正文提到要点。\n$/);
  assert.equal(raw.includes("<html"), false);

  const full = formatLlmsFull({ siteTitle: "知园", siteDescription: "个人知识库", notes: [published] });
  assert.match(full, /正文提到要点。/);
  assert.equal(full.includes("<html"), false);
});

test("public summary drops wikilinks that are not published", () => {
  const summary = publicSummary("见 [[私密草稿 C]] 与 [[文章 B]]。", new Set(["文章 B"]));
  assert.equal(summary.includes("私密"), false);
  assert.match(summary, /文章 B/);
});
