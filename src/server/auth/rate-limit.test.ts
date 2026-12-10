import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clientKey, consumeRateLimit, resetRateLimitsForTests } from "./rate-limit";

describe("consumeRateLimit", () => {
  it("allows up to the limit then blocks", () => {
    resetRateLimitsForTests();
    assert.equal(consumeRateLimit("t:a", 2, 60_000), true);
    assert.equal(consumeRateLimit("t:a", 2, 60_000), true);
    assert.equal(consumeRateLimit("t:a", 2, 60_000), false);
  });
});

describe("clientKey", () => {
  it("prefers X-Real-IP over spoofable X-Forwarded-For", () => {
    const request = new Request("http://example.com/login", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 10.0.0.1",
        "x-real-ip": "10.0.0.1",
      },
    });
    assert.equal(clientKey(request), "10.0.0.1");
  });
});
