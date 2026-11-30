import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "../env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  kbDb?: Database;
  kbClient?: ReturnType<typeof postgres>;
};

export function getDb(): Database {
  if (!globalForDb.kbDb) {
    const client = postgres(getEnv().DATABASE_URL, { max: 10 });
    globalForDb.kbClient = client;
    globalForDb.kbDb = drizzle(client, { schema });
  }
  return globalForDb.kbDb;
}

export async function closeDb(): Promise<void> {
  if (globalForDb.kbClient) await globalForDb.kbClient.end();
  globalForDb.kbDb = undefined;
  globalForDb.kbClient = undefined;
}
