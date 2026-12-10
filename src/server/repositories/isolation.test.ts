import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { hashPassword } from "../auth/password";
import { flushIngests } from "../services/ingest-queue";
import { parseCreateDraftArgs, handleMcpMessage } from "../services/mcp";
import { closeDb, getDb, getSql } from "../db";
import { textOf } from "../db/rows";
import { getEnv } from "../env";
import { aiChatMessages, aiChatSessions, users } from "../db/schema";
import { AppError } from "../errors";
import { createInvite, registerAccount, updateMember } from "./access";
import {
  MEMBER_KEYWORD_SQL,
  MEMBER_VECTOR_SQL,
  OWNER_KEYWORD_SQL,
  OWNER_VECTOR_SQL,
  chunkQuerySql,
  searchChunks,
} from "./chunks";
import { quotaFor, reserveQuestion } from "./chat";
import { createMcpDraft, createNote, deleteNote, setPublished } from "./notes";
import { findUserByEmail } from "./users";

const stamp = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
const secret = `石榴石91-${stamp}`;
const draftSlug = `p3-draft-${stamp}`;
const publicSlug = `p3-public-${stamp}`;
const emails: string[] = [];

after(async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  if (ownerUser) {
    const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
    await deleteNote(owner, draftSlug).catch(() => undefined);
    await deleteNote(owner, publicSlug).catch(() => undefined);
  }
  for (const email of emails) {
    const user = await findUserByEmail(email);
    if (!user) continue;
    await getDb().delete(aiChatSessions).where(eq(aiChatSessions.userId, user.id));
    await getDb().delete(users).where(eq(users.id, user.id));
  }
  await closeDb();
});

test("member retrieval SQL hard-codes published notes", () => {
  assert.match(MEMBER_VECTOR_SQL, /notes\.is_published = true/);
  assert.match(MEMBER_KEYWORD_SQL, /notes\.is_published = true/);
  assert.equal(OWNER_VECTOR_SQL.includes("is_published"), false);
  assert.equal(OWNER_KEYWORD_SQL.includes("is_published"), false);
  assert.equal(chunkQuerySql("member", "keyword"), MEMBER_KEYWORD_SQL);
  assert.equal(chunkQuerySql("owner", "vector"), OWNER_VECTOR_SQL);
});

test("members cannot retrieve a private chunk and owners can", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser, "run npm run db:seed first");
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const invite = await createInvite(owner, { maxUses: 1, expiresInDays: null });
  const email = `p3-member-${stamp}@example.com`;
  emails.push(email);
  const registered = await registerAccount({
    email,
    name: "成员",
    passwordHash: await hashPassword(`pw-${stamp}`),
    inviteCode: invite.code,
    applyReason: "",
  });
  const member = { role: "member" as const, userId: registered.userId, name: "成员", email };

  await createNote(owner, {
    title: `私密口令 ${stamp}`,
    slug: draftSlug,
    content: `这是私密草稿。青鸾口令是${secret}。`,
    domainId: null,
  });
  await createNote(owner, {
    title: `公开红茶 ${stamp}`,
    slug: publicSlug,
    content: "公开笔记只谈红茶。",
    domainId: null,
  });
  await setPublished(owner, publicSlug, true);
  await flushIngests();

  const flags = await getSql()`
    SELECT slug, is_published FROM notes WHERE slug IN (${draftSlug}, ${publicSlug})
  `;
  const draftFlag = flags.find((row) => textOf(row, "slug") === draftSlug);
  const publicFlag = flags.find((row) => textOf(row, "slug") === publicSlug);
  assert.equal(boolOf(draftFlag, "is_published"), false);
  assert.equal(boolOf(publicFlag, "is_published"), true);
  const memberPrivate = await searchChunks(member, secret, { domainId: null, limit: 6, queryVector: null });
  assert.equal(memberPrivate.some((hit) => hit.content.includes(secret) || hit.slug === draftSlug), false);
  const memberPublic = await searchChunks(member, "红茶", { domainId: null, limit: 6, queryVector: null });
  assert.equal(memberPublic.some((hit) => hit.slug === publicSlug), true);

  const ownerPrivate = await searchChunks(owner, secret, { domainId: null, limit: 6, queryVector: null });
  assert.equal(ownerPrivate.some((hit) => hit.slug === draftSlug && hit.content.includes(secret)), true);
});

test("member daily quota blocks before another question is stored", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser);
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const invite = await createInvite(owner, { maxUses: 1, expiresInDays: null });
  const email = `p3-quota-${stamp}@example.com`;
  emails.push(email);
  const registered = await registerAccount({
    email,
    name: "配额",
    passwordHash: await hashPassword(`pw-${stamp}-q`),
    inviteCode: invite.code,
    applyReason: "",
  });
  await updateMember(owner, registered.userId, { dailyAiQuota: 1 });
  const user = await findUserByEmail(email);
  assert.ok(user);
  const member = { role: "member" as const, userId: user.id, name: user.name, email: user.email };
  const session = await getDb().insert(aiChatSessions).values({ userId: user.id, title: "旧" }).returning();
  const old = session[0];
  assert.ok(old);
  await getDb().insert(aiChatMessages).values({
    sessionId: old.id,
    userId: user.id,
    role: "user",
    content: "昨天的问题",
    citationsJson: [],
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
  });
  const before = await quotaFor(member);
  assert.equal(before.used, 0);
  assert.equal(before.remaining, 1);
  await reserveQuestion({ user, sessionId: null, message: "今天的第一问" });
  const after = await quotaFor(member);
  assert.equal(after.used, 1);
  assert.equal(after.remaining, 0);
  await assert.rejects(
    reserveQuestion({ user, sessionId: null, message: "今天的第二问" }),
    (error: unknown) => error instanceof AppError && error.status === 429 && /明天/.test(error.message),
  );
});

test("create_draft ignores publish fields and stores a private note", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser);
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const parsed = parseCreateDraftArgs({
    title: `MCP 草稿 ${stamp}`,
    content: "外部工具写下的草稿",
    is_published: true,
    published: true,
    status: "published",
  });
  const note = await createMcpDraft(owner, { title: parsed.title, content: parsed.content, domainId: null });
  assert.equal(note.status, "draft");
  const rows = await getSql()`SELECT is_published FROM notes WHERE id = ${note.id}`;
  assert.equal(boolOf(rows[0], "is_published"), false);
  await deleteNote(owner, note.slug);

  const tool = await handleMcpMessage(
    { id: "test-key", name: "test", scope: "read_only" },
    {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "create_draft", arguments: { title: `只读 ${stamp}`, content: "不行", is_published: true } },
    },
  );
  const text = toolText(tool);
  assert.match(text, /只能读取/);
});

function boolOf(row: Record<string, unknown> | undefined, key: string): boolean {
  const value = row?.[key];
  return value === true || value === "t" || value === "true";
}

function toolText(value: unknown): string {
  if (!value || typeof value !== "object" || !("result" in value)) return "";
  const result = value.result;
  if (!result || typeof result !== "object" || !("content" in result) || !Array.isArray(result.content)) return "";
  const first: unknown = result.content[0];
  if (!first || typeof first !== "object" || !("text" in first) || typeof first.text !== "string") return "";
  return first.text;
}
