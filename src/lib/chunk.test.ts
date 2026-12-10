import assert from "node:assert/strict";
import test from "node:test";
import { chunkMarkdown } from "./chunk";

test("short notes stay one chunk and headings split sections", () => {
  const chunks = chunkMarkdown("## 第一节\n红茶\n### 第二节\n绿茶");
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0]?.headingPath, "第一节");
  assert.match(chunks[0]?.content ?? "", /红茶/);
  assert.equal(chunks[1]?.headingPath, "第二节");
  assert.match(chunks[1]?.content ?? "", /绿茶/);
});

test("long sections overlap by about ten percent", () => {
  const line = "甲乙丙丁戊己庚辛壬癸子丑寅卯";
  const body = Array.from({ length: 80 }, () => line).join("");
  const chunks = chunkMarkdown(body);
  assert.ok(chunks.length >= 2);
  const first = chunks[0]?.content ?? "";
  const second = chunks[1]?.content ?? "";
  const tail = first.slice(-30);
  assert.ok(tail.length > 10);
  assert.equal(second.includes(tail), true);
});
