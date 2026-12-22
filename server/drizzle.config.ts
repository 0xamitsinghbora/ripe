import { defineConfig } from "drizzle-kit";

/**
 * How drizzle-kit turns `src/db/schema.ts` into the SQL migrations in
 * `drizzle/`. `npm run db:generate` after changing the schema; apply them
 * with `npm run db:migrate` (`RUN_MIGRATIONS_ON_BOOT=true` also runs them on boot).
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  strict: true,
});
