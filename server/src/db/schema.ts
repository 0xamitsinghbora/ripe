import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Null for guest accounts. */
  email: text("email").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /**
   * Last sync sequence number handed out to this user's records. Incremented
   * under the row lock, so pushes from one user's devices serialize and the
   * pull cursor can never skip a commit.
   */
  syncSeq: bigint("sync_seq", { mode: "number" }).notNull().default(0),
});

export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refresh_tokens_user_idx").on(t.userId)]
);

/** Apple / Google accounts that sign in to a user. One user can have several. */
export const identities = pgTable(
  "identities",
  {
    /** "apple" | "google" */
    provider: text("provider").notNull(),
    /** The provider's stable user id (the ID token's `sub`). */
    subject: text("subject").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The email the provider reported, for support; may be an Apple relay address. */
    email: text("email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.subject] }), index("identities_user_idx").on(t.userId)]
);

export const emailCodes = pgTable(
  "email_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("email_codes_email_idx").on(t.email, t.createdAt)]
);

/**
 * Every synced user record: meals, meal items, profile, plans, workout logs…
 *
 * Stored generically so the app can add a collection without a migration. The
 * shape of `data` is owned by the app's domain types (shared/domain.ts).
 */
export const records = pgTable(
  "records",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    collection: text("collection").notNull(),
    id: text("id").notNull(),
    data: jsonb("data"),
    deleted: boolean("deleted").notNull().default(false),
    /** Client clock (epoch ms) of the write; decides last-write-wins. */
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.collection, t.id] }),
    index("records_user_seq_idx").on(t.userId, t.seq),
  ]
);

/** Shared lookups (barcodes, food estimates) so every device benefits. */
export const lookupCache = pgTable("lookup_cache", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Foods people looked for and couldn't find. Kept when the account is
 * deleted (without the link to it): it's a to-do list for the catalog.
 */
export const foodRequests = pgTable(
  "food_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("food_requests_created_idx").on(t.createdAt)]
);

/**
 * Feedback sent from the app (Settings > Send feedback), with the build it
 * came from so a report can be matched to an OTA update. Kept when the
 * account is deleted (without the link to it). Read with `npm run feedback`.
 */
export const feedback = pgTable(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    category: text("category").notNull(),
    message: text("message").notNull(),
    appVersion: text("app_version"),
    updateId: text("update_id"),
    channel: text("channel"),
    platform: text("platform"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("feedback_created_idx").on(t.createdAt)]
);

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("photos_user_idx").on(t.userId)]
);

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
 * The user's Pro entitlement as RevenueCat last reported it. Written only by
 * the subscription service (webhook or refresh), never by the app, so a
 * modified client can't grant itself Pro.
 */
export const subscriptions = pgTable("subscriptions", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** RevenueCat listed the entitlement at all (it may still have expired). */
  active: boolean("active").notNull(),
  /** Null with `active` means it never expires (a lifetime purchase). */
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  /** "trial", "intro" or "normal". */
  periodType: text("period_type"),
  productId: text("product_id"),
  willRenew: boolean("will_renew").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Free-tier usage of model-backed features, counted per UTC day. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** UTC date, "YYYY-MM-DD". */
    day: text("day").notNull(),
    /** "photo" or "plan". */
    kind: text("kind").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.kind] })]
);
