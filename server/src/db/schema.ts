import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import {
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** Shared lookups (barcodes, food estimates, text decompositions) so every device benefits. */
export const lookupCache = pgTable("lookup_cache", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Foods people looked for and couldn't find.
 */
export const foodRequests = pgTable(
  "food_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("food_requests_created_idx").on(t.createdAt)]
);

export const photos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  contentType: text("content_type").notNull(),
  bytes: integer("bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (value) => Buffer.from(value),
});

/** Photo bytes, when PHOTO_STORAGE=db (otherwise they live on disk). */
export const photoBlobs = pgTable("photo_blobs", {
  photoId: uuid("photo_id")
    .primaryKey()
    .references(() => photos.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});

/**
 * A meal correction next to what was recognized before it, kept to measure
 * recognition accuracy. `original` and `result` are `{ name, grams }` lists;
 * `method` is "rules" or "model".
 */
export const mealCorrections = pgTable(
  "meal_corrections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    photoId: uuid("photo_id"),
    original: jsonb("original").notNull(),
    correction: text("correction").notNull(),
    result: jsonb("result").notNull(),
    method: text("method").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("meal_corrections_created_idx").on(t.createdAt)]
);

/** A food entry a user says is wrong (Food details > Report a problem). */
export const foodReports = pgTable(
  "food_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    foodSource: text("food_source").notNull(),
    foodId: text("food_id").notNull(),
    foodName: text("food_name").notNull(),
    issue: text("issue").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("food_reports_created_idx").on(t.createdAt)]
);

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS lookup_cache (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS photos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    content_type text NOT NULL,
    bytes integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS photo_blobs (
    photo_id uuid PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,
    data bytea NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS food_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    note text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS food_requests_created_idx ON food_requests(created_at)`,
  `CREATE TABLE IF NOT EXISTS meal_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    photo_id uuid,
    original jsonb NOT NULL,
    correction text NOT NULL,
    result jsonb NOT NULL,
    method text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS meal_corrections_created_idx ON meal_corrections(created_at)`,
  `CREATE TABLE IF NOT EXISTS food_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    food_source text NOT NULL,
    food_id text NOT NULL,
    food_name text NOT NULL,
    issue text NOT NULL,
    note text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS food_reports_created_idx ON food_reports(created_at)`,
];

export async function ensureSchema(db: PgDatabase<PgQueryResultHKT, Record<string, unknown>>): Promise<void> {
  for (const statement of SCHEMA_STATEMENTS) {
    await db.execute(sql.raw(statement));
  }
}
