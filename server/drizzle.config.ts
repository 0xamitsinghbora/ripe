import { defineConfig } from "drizzle-kit";

/**
 * How drizzle-kit turns `src/db/schema.ts` into the SQL migrations in
 * `drizzle/`. `npm run db:generate` after changing the schema; the server
 * applies them on startup (src/db/client.ts).
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  strict: true,
});
