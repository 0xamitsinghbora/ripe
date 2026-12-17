import { fileURLToPath } from "node:url";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DbHandle = { db: Db; close: () => Promise<void> };

/** The migrations drizzle-kit writes into `drizzle/`, applied on boot. */
export const MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url));

/**
 * Opens a PostgreSQL connection pool and applies pending migrations (`drizzle/`).
 * Fails immediately if `databaseUrl` is missing.
 */
export async function openDb(databaseUrl: string): Promise<DbHandle> {
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is required (start Docker Postgres with `docker compose up -d` and set DATABASE_URL)",
    );
  }
  const client = postgres(databaseUrl, { max: 10 });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return { db: db as unknown as Db, close: () => client.end() };
}

/** The first row, or undefined when the query matched nothing. */
export function first<T>(rows: T[]): T | undefined {
  return rows.at(0);
}

/** The single row a write `.returning()` always produces. */
export function one<T>(rows: T[]): T {
  const row = rows.at(0);
  if (row === undefined) throw new Error("Expected a row, got none");
  return row;
}
