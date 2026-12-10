import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { ChatCitation, ChatMessageView, ChatSessionSummary, QuotaSnapshot } from "@/lib/ai-types";
import type { Viewer } from "../auth/viewer";
import { requireAccount } from "../auth/viewer";
import { getDb, type Database } from "../db";
import { intOf, rowsOf } from "../db/rows";
import { aiChatMessages, aiChatSessions } from "../db/schema";
import { AppError } from "../errors";
import { findUserById, type UserRecord } from "./users";

const citationSchema = z.array(
  z.object({
    noteId: z.string(),
    title: z.string(),
    slug: z.string(),
  }),
);

type Executor = Pick<Database, "execute">;

function citationsOf(value: unknown): ChatCitation[] {
  const parsed = citationSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

function asRole(value: string): "user" | "assistant" {
  return value === "assistant" ? "assistant" : "user";
}

async function countToday(tx: Executor, userId: string): Promise<number> {
  const result = await tx.execute(sql`
    SELECT count(*)::int AS count
    FROM ai_chat_messages
    WHERE user_id = ${userId}
      AND role = 'user'
      AND (created_at AT TIME ZONE 'Asia/Shanghai')::date = (NOW() AT TIME ZONE 'Asia/Shanghai')::date
  `);
  return intOf(rowsOf(result)[0] ?? {}, "count");
}

export async function quotaFor(viewer: Viewer): Promise<QuotaSnapshot> {
  requireAccount(viewer);
  const user = await findUserById(viewer.userId);
  if (!user || user.status !== "active") throw new AppError(401, "请先登录");
  if (user.role === "owner") return { limit: null, used: 0, remaining: null };
  const used = await countToday(getDb(), user.id);
  return { limit: user.dailyAiQuota, used, remaining: Math.max(0, user.dailyAiQuota - used) };
}

export async function listSessions(viewer: Viewer): Promise<ChatSessionSummary[]> {
  requireAccount(viewer);
  const rows = await getDb()
    .select({ id: aiChatSessions.id, title: aiChatSessions.title, updatedAt: aiChatSessions.updatedAt })
    .from(aiChatSessions)
    .where(eq(aiChatSessions.userId, viewer.userId))
    .orderBy(desc(aiChatSessions.updatedAt))
    .limit(40);
  return rows.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updatedAt.toISOString() }));
}

export async function listSessionMessages(viewer: Viewer, sessionId: string): Promise<ChatMessageView[] | null> {
  requireAccount(viewer);
  const sessions = await getDb()
    .select({ id: aiChatSessions.id })
    .from(aiChatSessions)
    .where(and(eq(aiChatSessions.id, sessionId), eq(aiChatSessions.userId, viewer.userId)))
    .limit(1);
  if (!sessions[0]) return null;
  const rows = await getDb()
    .select()
    .from(aiChatMessages)
    .where(eq(aiChatMessages.sessionId, sessionId))
    .orderBy(asc(aiChatMessages.createdAt));
  return rows.map((row) => ({
    id: row.id,
    role: asRole(row.role),
    content: row.content,
    citations: citationsOf(row.citationsJson),
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function reserveQuestion(input: {
  user: UserRecord;
  sessionId: string | null;
  message: string;
}): Promise<{ sessionId: string; messageId: string; remaining: number | null }> {
  if (input.user.status !== "active") throw new AppError(401, "请先登录");
  return getDb().transaction(async (tx) => {
    if (input.user.role === "member") {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.user.id})::bigint)`);
      const used = await countToday(tx, input.user.id);
      if (used >= input.user.dailyAiQuota) throw new AppError(429, "今日提问次数已用完，请明天再试");
    }
    let sessionId = input.sessionId;
    if (sessionId) {
      const found = await tx
        .select({ id: aiChatSessions.id })
        .from(aiChatSessions)
        .where(and(eq(aiChatSessions.id, sessionId), eq(aiChatSessions.userId, input.user.id)))
        .limit(1);
      if (!found[0]) throw new AppError(404, "没有找到这则对话");
    } else {
      const created = await tx
        .insert(aiChatSessions)
        .values({
          userId: input.user.id,
          title: input.message.trim().slice(0, 40) || "新对话",
        })
        .returning({ id: aiChatSessions.id });
      const row = created[0];
      if (!row) throw new AppError(500, "服务器出错了");
      sessionId = row.id;
    }
    const messages = await tx
      .insert(aiChatMessages)
      .values({
        sessionId,
        userId: input.user.id,
        role: "user",
        content: input.message,
        citationsJson: [],
      })
      .returning({ id: aiChatMessages.id });
    const message = messages[0];
    if (!message) throw new AppError(500, "服务器出错了");
    await tx.update(aiChatSessions).set({ updatedAt: new Date() }).where(eq(aiChatSessions.id, sessionId));
    if (input.user.role !== "member") return { sessionId, messageId: message.id, remaining: null };
    const used = await countToday(tx, input.user.id);
    return { sessionId, messageId: message.id, remaining: Math.max(0, input.user.dailyAiQuota - used) };
  });
}

export async function saveAssistantMessage(input: {
  userId: string;
  sessionId: string;
  content: string;
  citations: ChatCitation[];
}): Promise<void> {
  await getDb().insert(aiChatMessages).values({
    sessionId: input.sessionId,
    userId: input.userId,
    role: "assistant",
    content: input.content.slice(0, 20_000),
    citationsJson: input.citations,
  });
  await getDb().update(aiChatSessions).set({ updatedAt: new Date() }).where(eq(aiChatSessions.id, input.sessionId));
}

/** Drop a reserved user turn so a failed model call does not consume daily quota. */
export async function releaseQuestion(messageId: string): Promise<void> {
  await getDb()
    .delete(aiChatMessages)
    .where(and(eq(aiChatMessages.id, messageId), eq(aiChatMessages.role, "user")));
}

export async function priorMessages(userId: string, sessionId: string, exceptMessageId: string): Promise<LlmTurn[]> {
  const rows = await getDb()
    .select({ id: aiChatMessages.id, role: aiChatMessages.role, content: aiChatMessages.content })
    .from(aiChatMessages)
    .where(and(eq(aiChatMessages.sessionId, sessionId), eq(aiChatMessages.userId, userId)))
    .orderBy(asc(aiChatMessages.createdAt));
  return rows
    .filter((row) => row.id !== exceptMessageId && (row.role === "user" || row.role === "assistant"))
    .slice(-8)
    .map((row) => ({ role: asRole(row.role), content: row.content }));
}

type LlmTurn = { role: "user" | "assistant"; content: string };
