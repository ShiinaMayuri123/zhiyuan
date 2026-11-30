import { createHmac, timingSafeEqual } from "node:crypto";

const TTL_MS = 14 * 24 * 60 * 60 * 1000;

type SessionClaims = { sub: string; exp: number };

function claims(value: unknown): SessionClaims | null {
  if (!value || typeof value !== "object") return null;
  const sub = "sub" in value ? value.sub : undefined;
  const exp = "exp" in value ? value.exp : undefined;
  if (typeof sub !== "string" || sub.length === 0) return null;
  if (typeof exp !== "number" || !Number.isFinite(exp)) return null;
  return { sub, exp };
}

export function signSession(userId: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: now + TTL_MS }), "utf8").toString(
    "base64url",
  );
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readSession(token: string | undefined, secret: string, now = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const payload = parts[0];
  const signature = parts[1];
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const session = claims(parsed);
    if (!session || session.exp < now) return null;
    return session.sub;
  } catch {
    return null;
  }
}
