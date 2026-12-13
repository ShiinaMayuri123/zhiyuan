import "server-only";
import { getEnv, type Env } from "./env";

const UNSAFE_SECRET_SNIPPETS = [
  "replace-with-a-random-string",
  "build-time-placeholder",
  "change-me",
  "changeme",
  "change-me-too",
] as const;

function looksLikePlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  return UNSAFE_SECRET_SNIPPETS.some((snippet) => lower.includes(snippet));
}

/** Production must not boot with .env.example placeholders. */
export function assertProductionSecrets(env: Env = getEnv()): void {
  if (env.NODE_ENV !== "production") return;

  const problems: string[] = [];
  if (looksLikePlaceholder(env.SESSION_SECRET) || env.SESSION_SECRET.length < 32) {
    problems.push("SESSION_SECRET 不能是示例占位符，且至少 32 个字符");
  }
  if (looksLikePlaceholder(env.OWNER_PASSWORD) || env.OWNER_PASSWORD.length < 12) {
    problems.push("OWNER_PASSWORD 不能是示例占位符，生产环境至少 12 个字符");
  }
  if (looksLikePlaceholder(env.DATABASE_URL)) {
    problems.push("DATABASE_URL / 数据库密码不能使用 change-me 一类示例值");
  }
  if (env.OWNER_EMAIL.endsWith("@example.com")) {
    problems.push("OWNER_EMAIL 请换成真实邮箱，不要使用 @example.com");
  }
  if (problems.length > 0) {
    throw new Error(`生产环境预检失败:\n- ${problems.join("\n- ")}`);
  }
}

export function cookieAdvice(env: Env = getEnv()): string | null {
  if (env.NODE_ENV !== "production") return null;
  if (env.COOKIE_SECURE === "false") {
    return "COOKIE_SECURE=false：仅在本地 HTTP 调试时使用。公网 HTTPS 请改为 true。";
  }
  return null;
}
