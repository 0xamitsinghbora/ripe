/**
 * The whole schema in one file, as Drizzle tables. Change it, then
 * `npm run db:generate` writes a migration into `drizzle/` that the server
 * applies on boot (src/db/client.ts) - new or changed tables can only be
 * created that way.
 */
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

