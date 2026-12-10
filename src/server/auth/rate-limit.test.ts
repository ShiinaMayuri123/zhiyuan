import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { consumeRateLimit, resetRateLimitsForTests } from "./rate-limit";

describe("consumeRateLimit", () => {
  it("allows up to the limit then blocks", () => {
    resetRateLimitsForTests();
    assert.equal(consumeRateLimit("t:a", 2, 60_000), true);
    assert.equal(consumeRateLimit("t:a", 2, 60_000), true);
    assert.equal(consumeRateLimit("t:a", 2, 60_000), false);
  });
});
