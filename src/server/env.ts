import { readFileSync } from "node:fs";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET 至少 32 个字符"),
  OWNER_EMAIL: z.email(),
  OWNER_PASSWORD: z.string().min(8, "OWNER_PASSWORD 至少 8 个字符"),
  OWNER_NAME: z.string().trim().min(1).max(80),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  SITE_TITLE: z.string().trim().min(1).default("知园"),
  SITE_DESCRIPTION: z.string().default("把草稿留在自己这里，把想公开的写成文章。"),
  UPLOAD_DIR: z.string().min(1).default("./data/uploads"),
  BACKUP_DIR: z.string().min(1).default("./data/backups"),
  BACKUP_RCLONE_REMOTE: z.string().default(""),
  BACKUP_GIT_REMOTE: z.string().default(""),
  BACKUP_GIT_BRANCH: z.string().trim().min(1).default("main"),
  LLM_BASE_URL: z.string().trim().min(1).default("https://api.openai.com/v1"),
  LLM_API_KEY: z.string().default(""),
  CHAT_MODEL: z.string().trim().min(1).default("gpt-4o-mini"),
  EMBEDDING_MODEL: z.string().trim().min(1).default("text-embedding-3-small"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;
let loadedFile = false;

function loadEnvFile(): void {
  if (loadedFile) return;
  loadedFile = true;
  let text = "";
  try {
    text = readFileSync(".env", "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function blankToUndefined(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function readRaw(): Record<string, string | undefined> {
  loadEnvFile();
  return {
    DATABASE_URL: process.env.DATABASE_URL,
    SESSION_SECRET: process.env.SESSION_SECRET,
    OWNER_EMAIL: process.env.OWNER_EMAIL?.trim().toLowerCase(),
    OWNER_PASSWORD: process.env.OWNER_PASSWORD,
    OWNER_NAME: process.env.OWNER_NAME,
    NODE_ENV: blankToUndefined(process.env.NODE_ENV),
    COOKIE_SECURE: blankToUndefined(process.env.COOKIE_SECURE),
    SITE_TITLE: blankToUndefined(process.env.SITE_TITLE),
    SITE_DESCRIPTION: process.env.SITE_DESCRIPTION,
    UPLOAD_DIR: blankToUndefined(process.env.UPLOAD_DIR),
    BACKUP_DIR: blankToUndefined(process.env.BACKUP_DIR),
    BACKUP_RCLONE_REMOTE: process.env.BACKUP_RCLONE_REMOTE ?? "",
    BACKUP_GIT_REMOTE: process.env.BACKUP_GIT_REMOTE ?? "",
    BACKUP_GIT_BRANCH: blankToUndefined(process.env.BACKUP_GIT_BRANCH),
    LLM_BASE_URL: blankToUndefined(process.env.LLM_BASE_URL),
    LLM_API_KEY: process.env.LLM_API_KEY ?? "",
    CHAT_MODEL: blankToUndefined(process.env.CHAT_MODEL),
    EMBEDDING_MODEL: blankToUndefined(process.env.EMBEDDING_MODEL),
  };
}

const buildFallback: Env = {
  DATABASE_URL: "postgres://kb:kb@127.0.0.1:5432/kb",
  SESSION_SECRET: "build-time-placeholder-not-a-real-secret",
  OWNER_EMAIL: "owner@example.com",
  OWNER_PASSWORD: "build-time-placeholder",
  OWNER_NAME: "主人",
  NODE_ENV: "production",
  COOKIE_SECURE: "true",
  SITE_TITLE: "知园",
  SITE_DESCRIPTION: "把草稿留在自己这里，把想公开的写成文章。",
  UPLOAD_DIR: "./data/uploads",
  BACKUP_DIR: "./data/backups",
  BACKUP_RCLONE_REMOTE: "",
  BACKUP_GIT_REMOTE: "",
  BACKUP_GIT_BRANCH: "main",
  LLM_BASE_URL: "https://api.openai.com/v1",
  LLM_API_KEY: "",
  CHAT_MODEL: "gpt-4o-mini",
  EMBEDDING_MODEL: "text-embedding-3-small",
};

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(readRaw());
  if (!parsed.success) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      cached = buildFallback;
      return cached;
    }
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`环境变量无效: ${details}`);
  }
  cached = parsed.data;
  return cached;
}

export function cookieSecure(env: Env = getEnv()): boolean {
  if (env.COOKIE_SECURE === "true") return true;
  if (env.COOKIE_SECURE === "false") return false;
  return env.NODE_ENV === "production";
}
