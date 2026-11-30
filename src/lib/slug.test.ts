import assert from "node:assert/strict";
import test from "node:test";
import { suggestSlug } from "./slug";

test("suggests a latin slug from Chinese and English titles", () => {
  assert.equal(suggestSlug("React Server Components"), "react-server-components");
  assert.equal(suggestSlug("云端写作"), "yun-duan-xie-zuo");
});
