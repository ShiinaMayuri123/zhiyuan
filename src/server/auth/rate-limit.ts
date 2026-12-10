import "server-only";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Returns true when the caller may proceed. */
export function consumeRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}

/**
 * Client IP for rate limits. Prefer X-Real-IP set by our Nginx to $remote_addr.
 * Do not trust the left-most X-Forwarded-For hop — clients can spoof it.
 */
export function clientKey(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    // When only one hop is present (direct / local), use it; otherwise take the last.
    const pick = parts.length <= 1 ? parts[0] : parts[parts.length - 1];
    if (pick) return pick;
  }
  return "unknown";
}
