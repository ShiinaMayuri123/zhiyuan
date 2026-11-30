import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { getEnv } from "../env";

export async function runMigrations(): Promise<void> {
  const client = postgres(getEnv().DATABASE_URL, { max: 1 });
  try {
    await client`CREATE EXTENSION IF NOT EXISTS vector`;
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  } finally {
    await client.end();
  }
}
