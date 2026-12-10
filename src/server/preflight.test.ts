import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Env } from "./env";
import { assertProductionSecrets } from "./preflight";

function base(overrides: Partial<Env> = {}): Env {
  return {
    DATABASE_URL: "postgres://kb:strong-db-pass-9f3a@127.0.0.1:5432/kb",
    SESSION_SECRET: "abcdefghijklmnopqrstuvwxyz012345",
    OWNER_EMAIL: "owner@zhiyuan.local",
    OWNER_PASSWORD: "delivery-ready-pass",
    OWNER_NAME: "主人",
    NODE_ENV: "production",
    COOKIE_SECURE: "true",
    SITE_TITLE: "知园",
    SITE_DESCRIPTION: "desc",
    UPLOAD_DIR: "./data/uploads",
    BACKUP_DIR: "./data/backups",
    BACKUP_RCLONE_REMOTE: "",
    BACKUP_GIT_REMOTE: "",
    BACKUP_GIT_BRANCH: "main",
    LLM_BASE_URL: "https://api.openai.com/v1",
    LLM_API_KEY: "",
    CHAT_MODEL: "gpt-4o-mini",
    EMBEDDING_MODEL: "text-embedding-3-small",
    ...overrides,
  };
}

describe("assertProductionSecrets", () => {
  it("allows a hardened production env", () => {
    assert.doesNotThrow(() => assertProductionSecrets(base()));
  });

  it("skips checks outside production", () => {
    assert.doesNotThrow(() =>
      assertProductionSecrets(
        base({
          NODE_ENV: "development",
          SESSION_SECRET: "replace-with-a-random-string-at-least-32-characters",
          OWNER_PASSWORD: "change-me-too",
          OWNER_EMAIL: "owner@example.com",
        }),
      ),
    );
  });

  it("rejects example placeholders in production", () => {
    assert.throws(
      () =>
        assertProductionSecrets(
          base({
            SESSION_SECRET: "replace-with-a-random-string-at-least-32-characters",
            OWNER_PASSWORD: "change-me-too",
            OWNER_EMAIL: "owner@example.com",
            DATABASE_URL: "postgres://kb:change-me@127.0.0.1:5432/kb",
          }),
        ),
      /生产环境预检失败/,
    );
  });
});
