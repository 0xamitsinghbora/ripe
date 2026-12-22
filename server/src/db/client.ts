import { existsSync, readFileSync } from "node:fs";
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

function readLatestJournalTimestamp(migrationsDir: string): number | null {
  const journalPath = path.join(migrationsDir, "meta", "_journal.json");
  if (!existsSync(journalPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(journalPath, "utf8")) as {
      entries?: { when?: number }[];
    };
    const entries = raw.entries ?? [];
    if (entries.length === 0) return 0;
    return entries.reduce((max, e) => (typeof e.when === "number" && e.when > max ? e.when : max), 0);
  } catch {
    return null;
  }
}

async function hasPendingMigrations(
  client: postgres.Sql,
  migrationsDir: string,
): Promise<boolean> {
  const latestJournalWhen = readLatestJournalTimestamp(migrationsDir);
  if (latestJournalWhen === 0) return false;
  if (latestJournalWhen === null) return true;

  try {
    const rows = await client<{ latest: string | number | null }[]>`
      SELECT MAX(created_at) AS latest FROM drizzle.__drizzle_migrations
    `;
    const applied = rows.at(0)?.latest;
    if (applied === null || applied === undefined) return true;
    return Number(applied) < latestJournalWhen;
  } catch {
    // Table/schema does not exist yet on a fresh database.
    return true;
  }
}

async function applyPendingMigrations(
  databaseUrl: string,
  migrationsDir: string,
  prepare: boolean,
): Promise<void> {
  const migrationClient = postgres(databaseUrl, {
    max: 1,
    prepare,
    idle_timeout: 5,
    connect_timeout: 10,
    // Drizzle's migrator runs `CREATE SCHEMA/TABLE IF NOT EXISTS` on every run;
    // keep Postgres's session message level at warning for the DDL connection only.
    connection: { client_min_messages: "warning" },
  });
  try {
    if (!(await hasPendingMigrations(migrationClient, migrationsDir))) {
      return;
    }
    const migrationDb = drizzle(migrationClient, { schema });
    await migrate(migrationDb, { migrationsFolder: migrationsDir });
  } finally {
    await migrationClient.end();
  }
}

/**
 * Opens a PostgreSQL connection pool. Only applies pending migrations when
 * `runMigrations` is true (default false so production multi-instance boots
 * never race on DDL; run `npm run db:migrate` / `node dist/db/migrate.js` first).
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
  const prepare = options.prepare ?? true;
  if (options.runMigrations) {
    await applyPendingMigrations(databaseUrl, MIGRATIONS_DIR, prepare);
  }
  const client = postgres(databaseUrl, {
    max: options.max ?? 10,
    prepare,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle(client, { schema });
  return { db: db as unknown as Db, close: () => client.end() };
}

/** Applies pending Drizzle SQL migrations and closes the connection. */
export async function runMigrations(databaseUrl: string): Promise<void> {
  await applyPendingMigrations(databaseUrl, MIGRATIONS_DIR, true);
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
