import "server-only";
import { hash, verify } from "@node-rs/argon2";

const options = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

let dummyHashPromise: Promise<string> | null = null;

function dummyHash(): Promise<string> {
  if (!dummyHashPromise) dummyHashPromise = hash("zhiyuan-timing-dummy", options);
  return dummyHashPromise;
}

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}

/** Always runs argon2 so missing users do not answer faster than bad passwords. */
export async function verifyPasswordAgainstMaybeMissing(
  passwordHash: string | null,
  password: string,
): Promise<boolean> {
  const hashToCheck = passwordHash ?? (await dummyHash());
  const ok = await verify(hashToCheck, password);
  return passwordHash !== null && ok;
}
