import { closeDb } from "../src/server/db";
import { getEnv } from "../src/server/env";
import { hashPassword } from "../src/server/auth/password";
import { createOwner, findUserByEmail } from "../src/server/repositories/users";

async function main(): Promise<void> {
  const env = getEnv();
  const existing = await findUserByEmail(env.OWNER_EMAIL);
  if (existing) {
    console.log(`owner ready: ${existing.email}`);
  } else {
    await createOwner({
      email: env.OWNER_EMAIL,
      name: env.OWNER_NAME,
      passwordHash: await hashPassword(env.OWNER_PASSWORD),
    });
    console.log(`owner created: ${env.OWNER_EMAIL}`);
  }
  await closeDb();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
