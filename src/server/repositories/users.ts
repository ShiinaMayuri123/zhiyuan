import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { users } from "../db/schema";

export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
};

function mapUser(row: typeof users.$inferSelect): UserRecord {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.passwordHash,
    name: row.name,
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
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error("创建主人账号失败");
  return mapUser(row);
}
