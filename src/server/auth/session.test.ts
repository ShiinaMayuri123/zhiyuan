import assert from "node:assert/strict";
import test from "node:test";
import { readSession, signSession } from "./session";

const secret = "test-secret-test-secret-test-secret";

test("accepts a signed session and rejects tampering or expiry", () => {
  const now = 1_700_000_000_000;
  const token = signSession("user-1", secret, now);
  assert.equal(readSession(token, secret, now), "user-1");
  assert.equal(readSession(token, `${secret}-other`, now), null);
  assert.equal(readSession(`${token}x`, secret, now), null);
  assert.equal(readSession(token, secret, now + 15 * 24 * 60 * 60 * 1000), null);
});
