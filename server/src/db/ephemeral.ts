import postgres from "postgres";

const SAFE_DB_NAME = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function assertSafeDbName(dbName: string): void {
  if (!SAFE_DB_NAME.test(dbName)) {
    throw new Error(`Invalid database name: ${dbName}`);
  }
}

function replaceDatabase(baseUrl: string, dbName: string): string {
  const parsed = new URL(baseUrl);
  parsed.pathname = `/${dbName}`;
  return parsed.toString();
}

/**
 * Creates (or recreates) an isolated PostgreSQL database on the server
 * pointed to by `baseUrl` and returns its connection URL.
 */
export async function createFreshDatabase(baseUrl: string, dbName: string): Promise<string> {
  assertSafeDbName(dbName);
  const admin = postgres(replaceDatabase(baseUrl, "postgres"), { max: 1 });
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin.unsafe(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }
  return replaceDatabase(baseUrl, dbName);
}

/** Drops an ephemeral PostgreSQL database created by `createFreshDatabase`. */
export async function dropDatabase(baseUrl: string, dbName: string): Promise<void> {
  assertSafeDbName(dbName);
  const admin = postgres(replaceDatabase(baseUrl, "postgres"), { max: 1 });
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}
