import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const DUMMY_HASH = "0".repeat(64);

export type GeneratedApiKey = {
  plaintext: string;
  keyHash: string;
  keyPrefix: string;
};

export function hashApiKey(plaintext: string): string {
  return createHash("sha256").update(plaintext).digest("hex");
}

export function generateApiKey(): GeneratedApiKey {
  const plaintext = `kb_live_${randomBytes(32).toString("hex")}`;
  return {
    plaintext,
    keyHash: hashApiKey(plaintext),
    keyPrefix: plaintext.slice(0, 16),
  };
}

export function generateInviteCode(): string {
  return randomBytes(16).toString("hex");
}

export function apiKeyMatches(storedHash: string, plaintext: string): boolean {
  const computed = hashApiKey(plaintext);
  const actual = Buffer.from(computed);
  const expected = Buffer.from(storedHash);
  if (actual.length !== expected.length) {
    timingSafeEqual(actual, Buffer.from(DUMMY_HASH));
    return false;
  }
  return timingSafeEqual(actual, expected);
}
