/**
 * The whole schema in one file, as Drizzle tables. Change it, then
 * `npm run db:generate` writes a migration into `drizzle/` applied by
 * `npm run db:migrate` (or in dev on boot when RUN_MIGRATIONS_ON_BOOT=true).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// --- Better Auth core tables -------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  region: text("region").notNull().default("IN"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// --- Subscriptions, Sync & AI Quotas ----------------------------------------

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    source: text("source").notNull(), // "revenuecat" | "stripe" | "razorpay" | "promo"
    externalId: text("external_id"),
    productId: text("product_id").notNull(),
    status: text("status").notNull(), // "trialing" | "active" | "grace" | "expired" | "canceled"
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    rawPayload: jsonb("raw_payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("subscriptions_user_source_uidx").on(t.userId, t.source),
    index("subscriptions_status_expires_idx").on(t.status, t.expiresAt),
  ],
);

export const userSyncState = pgTable("user_sync_state", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  profile: jsonb("profile"),
  mealLogs: jsonb("meal_logs"),
  workoutLogs: jsonb("workout_logs"),
  bodyweightLogs: jsonb("bodyweight_logs"),
  mealPlan: jsonb("meal_plan"),
  workoutPlan: jsonb("workout_plan"),
  settings: jsonb("settings"),
  dailyInputs: jsonb("daily_inputs"),
  healthMarkers: jsonb("health_markers"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiUsageLedger = pgTable(
  "ai_usage_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    endpoint: text("endpoint").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    thinkingTokens: integer("thinking_tokens").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_usage_user_created_idx").on(t.userId, t.createdAt)],
);

export const quotaUsage = pgTable(
  "quota_usage",
  {
    key: text("key").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("quota_usage_user_idx").on(t.userId)],
);

/**
 * Preserves free-tier usage counts across account deletion + re-registration
 * using an HMAC-SHA256 email digest (no plaintext email stored after deletion).
 */
export const quotaTombstones = pgTable("quota_tombstones", {
  emailHash: text("email_hash").primaryKey(),
  lifetimeUsed: integer("lifetime_used").notNull().default(0),
  tier3DayKey: text("tier3_day_key"),
  tier3DayUsed: integer("tier3_day_used").notNull().default(0),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// --- Shared Food & Photo Tables ---------------------------------------------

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
  (t) => [index("food_requests_created_idx").on(t.createdAt)],
);

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    storageKey: text("storage_key"),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("photos_user_idx").on(t.userId)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (value) => Buffer.from(value),
});

/** Photo bytes, when PHOTO_STORAGE=db (otherwise they live on disk or S3/R2). */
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
  (t) => [index("meal_corrections_created_idx").on(t.createdAt)],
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
  (t) => [index("food_reports_created_idx").on(t.createdAt)],
);

// --- Family --------------------------------------------------------------------

/** A family of linked accounts (shared/family.ts). Each member keeps their own plan. */
export const families = pgTable("families", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Joins with it; the head can replace it. */
  inviteCode: text("invite_code").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per member; a user is in at most one family. `status` is the
 * member's day (percentages only); `prep` their planned meals for the next
 * days, for the cook's combined list.
 */
export const familyMembers = pgTable(
  "family_members",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    familyId: uuid("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    displayName: text("display_name").notNull(),
    isCook: boolean("is_cook").notNull().default(false),
    shareStatus: boolean("share_status").notNull().default(true),
    status: jsonb("status"),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }),
    prep: jsonb("prep"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("family_members_family_idx").on(t.familyId)],
);

// --- Self-Hosted OTA Updates (expo-updates Protocol v1) -----------------------

/** Content-addressed JS bundles and static assets for self-hosted OTA updates. */
export const otaAssets = pgTable(
  "ota_assets",
  {
    platform: text("platform").notNull(), // "ios" | "android"
    sha256: text("sha256").notNull(), // lowercase 64-char hex digest
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    fileExtension: text("file_extension").notNull().default(""),
    bytes: integer("bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.platform, t.sha256] })],
);

/** Published OTA update manifests, scoped by (channel, platform, runtimeVersion). */
export const otaUpdates = pgTable(
  "ota_updates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    channel: text("channel").notNull(), // "development" | "preview" | "production"
    platform: text("platform").notNull(), // "ios" | "android"
    runtimeVersion: text("runtime_version").notNull(),
    launchAssetSha256: text("launch_asset_sha256").notNull(),
    assets: jsonb("assets").notNull(), // OtaAssetInput[]
    metadata: jsonb("metadata"), // { message?, gitCommit?, expoClient? }
    isActive: boolean("is_active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ota_updates_lookup_idx").on(t.channel, t.platform, t.runtimeVersion, t.isActive),
    uniqueIndex("ota_updates_one_active_uidx")
      .on(t.channel, t.platform, t.runtimeVersion)
      .where(sql`${t.isActive} = true`),
  ],
);

// --- Skin Sense & Persistent Progress Photos (no 7-day expiry!) --------------

/** User-scoped progress photos (skin check-ins & body progress), kept in `S3_PROGRESS_BUCKET`. */
export const progressPhotos = pgTable(
  "progress_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "skin" | "body"
    storageKey: text("storage_key"), // null when stored on local disk or bytea fallback
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    data: customType<{ data: Buffer; driverData: Buffer }>({
      dataType() {
        return "bytea";
      },
    })("data"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("progress_photos_user_kind_idx").on(t.userId, t.kind, t.createdAt)],
);

/** Non-diagnostic skin photo check-in observations linked to persistent `progress_photos`. */
export const skinCheckIns = pgTable(
  "skin_check_ins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    progressPhotoId: uuid("progress_photo_id").references(() => progressPhotos.id, {
      onDelete: "set null",
    }),
    zone: text("zone").notNull().default("full_face"),
    observations: jsonb("observations").notNull(),
    suggestedConcerns: jsonb("suggested_concerns").notNull(),
    redFlags: jsonb("red_flags").notNull(),
    escalateToDerm: boolean("escalate_to_derm").notNull().default(false),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("skin_check_ins_user_created_idx").on(t.userId, t.createdAt)],
);

// --- MCP Plugin (OAuth 2.1 + Conflict-Safe Inbox) ----------------------------

/** Registered OAuth 2.1 clients allowed to connect to `/mcp`. */
export const mcpOauthClients = pgTable("mcp_oauth_clients", {
  clientId: text("client_id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: jsonb("redirect_uris").$type<string[]>().notNull(),
  allowedScopes: jsonb("allowed_scopes").$type<string[]>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Hashed opaque OAuth 2.1 access & refresh tokens bound to a Ripe user. */
export const mcpOauthTokens = pgTable(
  "mcp_oauth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientId: text("client_id")
      .notNull()
      .references(() => mcpOauthClients.clientId, { onDelete: "cascade" }),
    accessTokenHash: text("access_token_hash").notNull().unique(),
    refreshTokenHash: text("refresh_token_hash").notNull().unique(),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mcp_oauth_tokens_user_idx").on(t.userId)],
);

/**
 * Append-only inbox for mutations written by ChatGPT/Gemini/Claude via `/mcp`.
 * Mobile merges pending rows into MMKV before pushing `PUT /v1/sync/state`,
 * preventing offline full-blob sync pushes from erasing external logs.
 */
export const mcpInboxItems = pgTable(
  "mcp_inbox_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "meal_log" | "workout_log"
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").notNull(),
    sourceHost: text("source_host"), // "chatgpt" | "gemini" | "claude" | "other"
    status: text("status").notNull().default("pending"), // "pending" | "applied"
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("mcp_inbox_user_idem_uidx").on(t.userId, t.idempotencyKey),
    index("mcp_inbox_user_status_created_idx").on(t.userId, t.status, t.createdAt),
  ],
);
