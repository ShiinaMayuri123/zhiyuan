import assert from "node:assert/strict";
import test from "node:test";
import { shouldSkipOffsite } from "./offsite";

test("skips offsite sync only when both remotes are blank", () => {
  assert.equal(shouldSkipOffsite({ rclone: "", git: "" }), true);
  assert.equal(shouldSkipOffsite({ rclone: "   ", git: "" }), true);
  assert.equal(shouldSkipOffsite({ rclone: "b2:kb", git: "" }), false);
  assert.equal(shouldSkipOffsite({ rclone: "", git: "git@example.com:kb.git" }), false);
});
