import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import type { AccessApiKey, AccessInvite, AccessOverview, AccessUser } from "@/lib/access-types";
import { apiKeyMatches, generateApiKey, generateInviteCode, hashApiKey } from "../auth/api-key";
import type { Viewer } from "../auth/viewer";
import { requireOwner } from "../auth/viewer";
import { getDb } from "../db";
import { rowsOf } from "../db/rows";
import { apiKeys, inviteCodes, users, type ApiKeyScope } from "../db/schema";
import { AppError, isUniqueViolation } from "../errors";
import { findUserById, type UserRecord } from "./users";

export type ApiKeyAuth = {
  id: string;
  name: string;
  scope: ApiKeyScope;
};

function asScope(value: string): ApiKeyScope {
  return value === "read_only" ? "read_only" : "read_write_draft";
}

function asRole(value: string): AccessUser["role"] {
  return value === "owner" ? "owner" : "member";
}

function asStatus(value: string): AccessUser["status"] {
  if (value === "active" || value === "disabled" || value === "pending") return value;
  return "pending";
}

function inviteUsable(row: { usedCount: number; maxUses: number; expiresAt: Date | null }, now: Date): boolean {
  if (row.usedCount >= row.maxUses) return false;
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return false;
  return true;
}

export async function listAccess(viewer: Viewer): Promise<AccessOverview> {
  requireOwner(viewer);
  const now = new Date();
  const [inviteRows, userRows, keyRows] = await Promise.all([
    getDb().select().from(inviteCodes).orderBy(desc(inviteCodes.createdAt)).limit(50),
    getDb().select().from(users).orderBy(desc(users.createdAt)).limit(100),
    getDb().select().from(apiKeys).orderBy(desc(apiKeys.createdAt)).limit(50),
  ]);
  const invites: AccessInvite[] = inviteRows.map((row) => ({
    id: row.id,
    code: row.code,
    maxUses: row.maxUses,
    usedCount: row.usedCount,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    usable: inviteUsable(row, now),
  }));
  const people: AccessUser[] = userRows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: asRole(row.role),
    status: asStatus(row.status),
    applyReason: row.applyReason,
    dailyAiQuota: row.dailyAiQuota,
    createdAt: row.createdAt.toISOString(),
  }));
  const keys: AccessApiKey[] = keyRows.map((row) => ({
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    scope: asScope(row.scope),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
  return { invites, users: people, apiKeys: keys };
}

export async function createInvite(
  viewer: Viewer,
  input: { maxUses: number; expiresInDays: number | null },
): Promise<{ id: string; code: string }> {
  requireOwner(viewer);
  const expiresAt =
    input.expiresInDays === null ? null : new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
  const rows = await getDb()
    .insert(inviteCodes)
    .values({
      code: generateInviteCode(),
      maxUses: input.maxUses,
      createdBy: viewer.userId,
      expiresAt,
    })
    .returning({ id: inviteCodes.id, code: inviteCodes.code });
  const row = rows[0];
  if (!row) throw new AppError(500, "服务器出错了");
  return row;
}

export async function revokeInvite(viewer: Viewer, inviteId: string): Promise<void> {
  requireOwner(viewer);
  const rows = await getDb()
    .update(inviteCodes)
    .set({ expiresAt: new Date() })
    .where(eq(inviteCodes.id, inviteId))
    .returning({ id: inviteCodes.id });
  if (!rows[0]) throw new AppError(404, "没有找到这个邀请码");
}

export async function registerAccount(input: {
  email: string;
  name: string;
  passwordHash: string;
  inviteCode: string;
  applyReason: string;
}): Promise<{ userId: string; status: "active" | "pending"; name: string }> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const code = input.inviteCode.trim().toLowerCase();
  if (!code) {
    try {
      const rows = await getDb()
        .insert(users)
        .values({
          email,
          name,
          passwordHash: input.passwordHash,
          role: "member",
          status: "pending",
          applyReason: input.applyReason.trim(),
          dailyAiQuota: 20,
        })
        .returning({ id: users.id, name: users.name });
      const row = rows[0];
      if (!row) throw new AppError(500, "服务器出错了");
      return { userId: row.id, status: "pending", name: row.name };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (isUniqueViolation(error)) throw new AppError(409, "这个邮箱已经注册");
      throw error;
    }
  }
  if (!/^[a-f0-9]{16,64}$/.test(code)) throw new AppError(400, "邀请码无效或已用完");
  try {
    return await getDb().transaction(async (tx) => {
      const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (existing[0]) throw new AppError(409, "这个邮箱已经注册");
      // Conditional update so concurrent redeems cannot pass used_count < max_uses.
      const updated = await tx.execute(sql`
        UPDATE invite_codes
        SET used_count = used_count + 1
        WHERE code = ${code}
          AND used_count < max_uses
          AND (expires_at IS NULL OR expires_at > NOW())
        RETURNING id
      `);
      const inviteId = rowsOf(updated)[0]?.id;
      if (typeof inviteId !== "string") throw new AppError(400, "邀请码无效或已用完");
      const rows = await tx
        .insert(users)
        .values({
          email,
          name,
          passwordHash: input.passwordHash,
          role: "member",
          status: "active",
          dailyAiQuota: 20,
        })
        .returning({ id: users.id, name: users.name });
      const row = rows[0];
      if (!row) throw new AppError(500, "服务器出错了");
      return { userId: row.id, status: "active" as const, name: row.name };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueViolation(error)) throw new AppError(409, "这个邮箱已经注册");
    throw error;
  }
}

export async function updateMember(
  viewer: Viewer,
  userId: string,
  patch: { status?: "active" | "disabled"; dailyAiQuota?: number },
): Promise<void> {
  requireOwner(viewer);
  if (patch.status === undefined && patch.dailyAiQuota === undefined) throw new AppError(400, "没有要修改的内容");
  const target = await findUserById(userId);
  if (!target) throw new AppError(404, "没有找到这个用户");
  if (target.role === "owner" && patch.status === "disabled") throw new AppError(400, "不能停用主人");
  const next: { status?: string; dailyAiQuota?: number; updatedAt: Date } = { updatedAt: new Date() };
  if (patch.status && target.role !== "owner") next.status = patch.status;
  if (patch.dailyAiQuota !== undefined && target.role !== "owner") next.dailyAiQuota = patch.dailyAiQuota;
  await getDb().update(users).set(next).where(eq(users.id, userId));
}

export async function createApiKey(
  viewer: Viewer,
  input: { name: string; scope: ApiKeyScope },
): Promise<{ id: string; name: string; keyPrefix: string; scope: ApiKeyScope; plaintext: string }> {
  requireOwner(viewer);
  const generated = generateApiKey();
  const rows = await getDb()
    .insert(apiKeys)
    .values({
      name: input.name,
      keyHash: generated.keyHash,
      keyPrefix: generated.keyPrefix,
      scope: input.scope,
    })
    .returning({ id: apiKeys.id });
  const row = rows[0];
  if (!row) throw new AppError(500, "服务器出错了");
  return {
    id: row.id,
    name: input.name,
    keyPrefix: generated.keyPrefix,
    scope: input.scope,
    plaintext: generated.plaintext,
  };
}

export async function revokeApiKey(viewer: Viewer, keyId: string): Promise<void> {
  requireOwner(viewer);
  const rows = await getDb()
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(eq(apiKeys.id, keyId))
    .returning({ id: apiKeys.id });
  if (!rows[0]) throw new AppError(404, "没有找到这把密钥");
}

export async function authenticateApiKey(header: string | null): Promise<ApiKeyAuth | null> {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  const token = match?.[1] ?? "";
  const lookup = token ? hashApiKey(token) : hashApiKey("missing");
  const rows = token ? await getDb().select().from(apiKeys).where(eq(apiKeys.keyHash, lookup)).limit(1) : [];
  const row = rows[0];
  const stored = row?.keyHash ?? "0".repeat(64);
  if (!apiKeyMatches(stored, token || "missing") || !row || row.revokedAt) return null;
  if (row.scope !== "read_only" && row.scope !== "read_write_draft") return null;
  await getDb().update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id));
  return { id: row.id, name: row.name, scope: row.scope };
}

export function ownerViewerOf(user: UserRecord): Extract<Viewer, { role: "owner" }> {
  return { role: "owner", userId: user.id, name: user.name, email: user.email };
}
