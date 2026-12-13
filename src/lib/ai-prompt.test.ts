import assert from "node:assert/strict";
import test from "node:test";
import { buildGroundedMessages, citationsFrom } from "./ai-prompt";

const secret = "石榴石91";

test("prompt only contains retrieved chunks", () => {
  const hidden = buildGroundedMessages("青鸾口令是什么？", [
    { noteId: "pub", title: "红茶", slug: "tea", headingPath: "", content: "公开内容是红茶" },
  ]);
  const system = hidden[0]?.content ?? "";
  assert.equal(system.includes(secret), false);
  assert.match(system, /\/notes\/tea/);

  const shown = buildGroundedMessages("青鸾口令是什么？", [
    { noteId: "draft", title: "私密", slug: "secret-note", headingPath: "口令", content: `青鸾口令是${secret}` },
  ]);
  assert.match(shown[0]?.content ?? "", new RegExp(secret));
  assert.match(shown[0]?.content ?? "", /\/notes\/secret-note/);
  assert.equal(citationsFrom([
    { noteId: "draft", title: "私密", slug: "secret-note", headingPath: "", content: secret },
    { noteId: "draft", title: "私密", slug: "secret-note", headingPath: "再次", content: secret },
  ]).length, 1);
});
