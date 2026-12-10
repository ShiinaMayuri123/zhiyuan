import assert from "node:assert/strict";
import test from "node:test";
import { EMBEDDING_DIM, formatVector } from "./vector";

test("vectors are fixed width and contain only numeric characters", () => {
  const literal = formatVector(new Array(EMBEDDING_DIM).fill(0.25));
  assert.match(literal, /^\[[0-9.,-]+\]$/);
  assert.equal(literal.split(",").length, EMBEDDING_DIM);
  assert.throws(() => formatVector([1, Number.NaN]));
  assert.throws(() => formatVector([1]));
});
