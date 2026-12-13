import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publicOrigin } from "./llms";

describe("publicOrigin", () => {
  it("prefers forwarded proto and host", () => {
    const request = new Request("http://127.0.0.1:3000/llms.txt", {
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "notes.example.com",
      },
    });
    assert.equal(publicOrigin(request), "https://notes.example.com");
  });
});
