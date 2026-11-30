/**
 * Prints the latest feedback sent from the app (Settings > Send feedback).
 *
 *   npm run feedback                 # last 50, local database
 *   npm run feedback -- 200          # last 200
 *   DATABASE_URL=postgres://... npm run feedback   # the hosted database
 *
 * The hosted URL is Render > ripe-db > Connections > External Database URL.
 */
import { desc } from "drizzle-orm";
import { openDb } from "../src/db/client";
import { feedback } from "../src/db/schema";
import { loadEnv } from "../src/env";

const env = loadEnv();
const limit = Number(process.argv[2] ?? 50) || 50;
const { db, close } = await openDb({ databaseUrl: env.DATABASE_URL, pgliteDir: env.paths.pglite });

try {
  const rows = await db.select().from(feedback).orderBy(desc(feedback.createdAt)).limit(limit);
  if (rows.length === 0) console.log("No feedback yet.");
  for (const row of rows.reverse()) {
    const build = [row.platform, row.appVersion, row.channel, row.updateId ? `update ${row.updateId.slice(0, 8)}` : "embedded"]
      .filter(Boolean)
      .join(" · ");
    console.log(`\n[${row.createdAt.toISOString().slice(0, 16).replace("T", " ")}] ${row.category.toUpperCase()}  (${build})`);
    console.log(`user ${row.userId ?? "deleted"}`);
    console.log(row.message);
  }
} finally {
  await close();
}
