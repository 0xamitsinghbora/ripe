import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

type DbHandle = { db: Db; close: () => Promise<void> };

/**
 * Opens the database and ensures tables exist directly from `schema.ts`.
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
    await schema.ensureSchema(db);
    return { db, close: () => client.end() };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  if (!options.pgliteDir.startsWith("memory://")) {
    mkdirSync(options.pgliteDir, { recursive: true });
  }
  const client = new PGlite(options.pgliteDir);
  const db = drizzle(client, { schema }) as unknown as Db;
  await schema.ensureSchema(db);
  return { db, close: () => client.close() };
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
