import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";
import { hashPassword } from "../auth/password";
import { closeDb, getDb } from "../db";
import { getEnv } from "../env";
import { users } from "../db/schema";
import { eq } from "drizzle-orm";
import { AppError } from "../errors";
import { createInvite, registerAccount, revokeInvite } from "./access";
import { findUserByEmail } from "./users";

const stamp = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
const emails: string[] = [];

after(async () => {
  if (emails.length > 0) {
    for (const email of emails) {
      await getDb().delete(users).where(eq(users.email, email));
    }
  }
  await closeDb();
});

test("one invite cannot be redeemed more times than max_uses", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser, "run npm run db:seed first");
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const invite = await createInvite(owner, { maxUses: 1, expiresInDays: null });
  const passwordHash = await hashPassword(`pw-${stamp}-ok`);
  const attempts = await Promise.all(
    Array.from({ length: 8 }, (_, index) => {
      const email = `p3-race-${stamp}-${index}@example.com`;
      emails.push(email);
      return registerAccount({
        email,
        name: `并发${index}`,
        passwordHash,
        inviteCode: invite.code,
        applyReason: "",
      }).then(
        () => "ok" as const,
        (error: unknown) => {
          assert.ok(error instanceof AppError);
          assert.equal(error.status, 400);
          return "rejected" as const;
        },
      );
    }),
  );
  assert.equal(attempts.filter((item) => item === "ok").length, 1);
  const again = `p3-race-${stamp}-late@example.com`;
  emails.push(again);
  await assert.rejects(
    registerAccount({ email: again, name: "晚到", passwordHash, inviteCode: invite.code, applyReason: "" }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );
});

test("revoked invites and applications without a code stay pending", async () => {
  const ownerUser = await findUserByEmail(getEnv().OWNER_EMAIL);
  assert.ok(ownerUser);
  const owner = { role: "owner" as const, userId: ownerUser.id, name: ownerUser.name, email: ownerUser.email };
  const invite = await createInvite(owner, { maxUses: 2, expiresInDays: 1 });
  await revokeInvite(owner, invite.id);
  const passwordHash = await hashPassword(`pw-${stamp}-pending`);
  const blocked = `p3-revoked-${stamp}@example.com`;
  emails.push(blocked);
  await assert.rejects(
    registerAccount({ email: blocked, name: "作废", passwordHash, inviteCode: invite.code, applyReason: "" }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );
  const pendingEmail = `p3-pending-${stamp}@example.com`;
  emails.push(pendingEmail);
  const pending = await registerAccount({
    email: pendingEmail,
    name: "申请",
    passwordHash,
    inviteCode: "",
    applyReason: "想读公开笔记的问答",
  });
  assert.equal(pending.status, "pending");
  const row = await findUserByEmail(pendingEmail);
  assert.equal(row?.status, "pending");
  assert.equal(row?.role, "member");
});
