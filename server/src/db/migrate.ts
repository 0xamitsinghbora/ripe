import { runMigrations } from "./client";
import { loadEnv } from "../env";

const env = loadEnv();
const databaseUrl = env.DATABASE_URL ?? "";

console.log("[migrate] applying pending Drizzle migrations...");
await runMigrations(databaseUrl);
console.log("[migrate] database schema is up to date.");
