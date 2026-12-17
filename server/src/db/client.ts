import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DbHandle = { db: Db; close: () => Promise<void> };

function resolveMigrationsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../../drizzle"),
    path.resolve(here, "../drizzle"),
    path.resolve(process.cwd(), "drizzle"),
  ];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0];
}

/** The migrations drizzle-kit writes into `drizzle/`. */
export const MIGRATIONS_DIR = resolveMigrationsDir();

/**
 * Opens a PostgreSQL connection pool. Only applies pending migrations when
 * `runMigrations` is true (default false so production multi-instance boots
 * never race on DDL; run `npm run db:migrate` / `node dist/migrate.js` first).
 */
export async function openDb(
  databaseUrl: string,
  options: { runMigrations?: boolean; max?: number; prepare?: boolean } = {},
): Promise<DbHandle> {
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is required (start Docker Postgres with `docker compose up -d` and set DATABASE_URL)",
    );
  }
  const client = postgres(databaseUrl, {
    max: options.max ?? 10,
    prepare: options.prepare ?? true,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle(client, { schema });
  if (options.runMigrations) {
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  }
  return { db: db as unknown as Db, close: () => client.end() };
}

/** Applies pending Drizzle SQL migrations and closes the connection. */
export async function runMigrations(databaseUrl: string): Promise<void> {
  const handle = await openDb(databaseUrl, { runMigrations: true, max: 1 });
  await handle.close();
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
