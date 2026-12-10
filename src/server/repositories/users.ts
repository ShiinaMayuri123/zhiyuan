import "server-only";
import { eq } from "drizzle-orm";
import { getEnv } from "../env";
import { getDb } from "../db";
import { users, type UserRole, type UserStatus } from "../db/schema";

export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  applyReason: string | null;
  dailyAiQuota: number;
};

function asRole(value: string): UserRole {
  return value === "owner" ? "owner" : "member";
}

function asStatus(value: string): UserStatus {
  if (value === "active" || value === "disabled" || value === "pending") return value;
  return "pending";
}

function mapUser(row: typeof users.$inferSelect): UserRecord {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.passwordHash,
    name: row.name,
    role: asRole(row.role),
    status: asStatus(row.status),
    applyReason: row.applyReason,
    dailyAiQuota: row.dailyAiQuota,
  };
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1);
  const row = rows[0];
  return row ? mapUser(row) : null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  const rows = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  const row = rows[0];
  return row ? mapUser(row) : null;
}

export async function createOwner(input: {
  email: string;
  name: string;
  passwordHash: string;
}): Promise<UserRecord> {
  const rows = await getDb()
    .insert(users)
    .values({
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      role: "owner",
      status: "active",
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error("创建主人账号失败");
  return mapUser(row);
}

export async function requireActiveOwner(): Promise<UserRecord> {
  const user = await findUserByEmail(getEnv().OWNER_EMAIL);
  if (!user || user.role !== "owner" || user.status !== "active") throw new Error("主人账号不可用");
  return user;
}

export async function promoteOwner(userId: string): Promise<void> {
  await getDb()
    .update(users)
    .set({ role: "owner", status: "active", updatedAt: new Date() })
    .where(eq(users.id, userId));
}
