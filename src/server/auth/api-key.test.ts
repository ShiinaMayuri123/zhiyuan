import assert from "node:assert/strict";
import test from "node:test";
import { apiKeyMatches, generateApiKey, hashApiKey } from "./api-key";

test("api keys are stored as sha-256 and compared without throwing", () => {
  const first = generateApiKey();
  const second = generateApiKey();
  assert.equal(first.keyHash, hashApiKey(first.plaintext));
  assert.equal(first.keyHash.length, 64);
  assert.equal(first.plaintext.includes(first.keyHash), false);
  assert.equal(first.keyPrefix, first.plaintext.slice(0, 16));
  assert.notEqual(first.keyPrefix, first.plaintext);
  assert.equal(apiKeyMatches(first.keyHash, first.plaintext), true);
  assert.equal(apiKeyMatches(first.keyHash, second.plaintext), false);
  assert.equal(apiKeyMatches("short", first.plaintext), false);
  assert.notEqual(first.keyHash, second.keyHash);
});
