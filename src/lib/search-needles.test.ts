import assert from "node:assert/strict";
import test from "node:test";
import { keywordPatterns } from "./search-needles";

test("question particles do not swallow the useful phrase", () => {
  const patterns = keywordPatterns("青鸾口令是什么？");
  assert.ok(patterns.some((pattern) => pattern?.includes("青鸾口令")));
});

test("ascii tokens are escaped for LIKE", () => {
  const patterns = keywordPatterns("find code_name please");
  assert.ok(patterns.some((pattern) => pattern?.includes("code\\_name")));
});
