import { mkdirSync } from "node:fs";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { MIGRATIONS } from "./migrations";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DbHandle = { db: Db; close: () => Promise<void> };

/**
 * Opens the database and applies pending migrations.
 *
 * - `databaseUrl` set: Postgres (production).
 * - otherwise: embedded PGlite persisted under `pgliteDir`, or in memory when
 *   `pgliteDir` is "memory://" (tests). Same SQL dialect as production.
 */
export async function openDb(options: {
  databaseUrl?: string;
  pgliteDir: string;
}): Promise<DbHandle> {
  if (options.databaseUrl) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(options.databaseUrl, { max: 10 });
    const db = drizzle(client, { schema }) as unknown as Db;
    await migrate(db);
    return { db, close: () => client.end() };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  if (!options.pgliteDir.startsWith("memory://")) {
    mkdirSync(options.pgliteDir, { recursive: true });
  }
  const client = new PGlite(options.pgliteDir);
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(db);
  return { db, close: () => client.close() };
}

async function migrate(db: Db): Promise<void> {
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`
  );
  const applied = rowsOf<{ name: string }>(await db.execute(sql`SELECT name FROM _migrations`));
  const done = new Set(applied.map((row) => row.name));

  for (const migration of MIGRATIONS) {
    if (done.has(migration.name)) continue;
    await db.transaction(async (tx) => {
      for (const statement of migration.statements) {
        await tx.execute(sql.raw(statement));
      }
      await tx.execute(sql`INSERT INTO _migrations (name) VALUES (${migration.name})`);
    });
  }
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

/** PGlite returns `{ rows }`; postgres-js returns the row array itself. */
export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return (result as { rows?: T[] }).rows ?? [];
}
