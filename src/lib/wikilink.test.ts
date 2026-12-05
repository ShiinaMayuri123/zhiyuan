import assert from "node:assert/strict";
import test from "node:test";
import { parseWikilinkLabel, parseWikilinks, splitWikilinkText } from "./wikilink";

test("parses alias and heading, and ignores code", () => {
  const source = [
    "见 [[文章 B]] 和 [[文章 B#小节|别名]]。",
    "",
    "[[文章 D|展示]]",
    "",
    "```ts",
    "[[不要解析]]",
    "```",
    "",
    "行内 `[[也不要]]` 结束。",
    "",
    "    [[缩进代码]]",
    "",
  ].join("\n");
  const links = parseWikilinks(source);
  assert.deepEqual(
    links.map((link) => link.title),
    ["文章 B", "文章 D"],
  );
  assert.equal(links[1]?.display, "展示");
  assert.deepEqual(parseWikilinkLabel("文章 B#小节|别名"), { title: "文章 B", display: "别名" });
});

test("invalid brackets stay as text", () => {
  const parts = splitWikilinkText("[[|空]] 然后 [[有效]]");
  assert.equal(parts.some((part) => part.kind === "wikilink" && part.title === "有效"), true);
  assert.equal(parts.some((part) => part.kind === "text" && part.value.includes("[[|空]]")), true);
});
