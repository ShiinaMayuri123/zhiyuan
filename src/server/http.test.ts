import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "./errors";
import { assertSameOrigin } from "./http";

describe("assertSameOrigin", () => {
  it("allows matching Origin", () => {
    assert.doesNotThrow(() =>
      assertSameOrigin(
        new Request("http://example.com/api", {
          method: "POST",
          headers: { origin: "http://example.com", host: "example.com" },
        }),
      ),
    );
  });

  it("rejects cookie session without Origin or same-origin fetch site", () => {
    assert.throws(
      () =>
        assertSameOrigin(
          new Request("http://example.com/api", {
            method: "POST",
            headers: { host: "example.com", cookie: "kb_session=abc" },
          }),
        ),
      (error: unknown) => error instanceof AppError && error.status === 403,
    );
  });

  it("allows missing Origin when Sec-Fetch-Site is same-origin", () => {
    assert.doesNotThrow(() =>
      assertSameOrigin(
        new Request("http://example.com/api", {
          method: "POST",
          headers: {
            host: "example.com",
            cookie: "kb_session=abc",
            "sec-fetch-site": "same-origin",
          },
        }),
      ),
    );
  });
});
