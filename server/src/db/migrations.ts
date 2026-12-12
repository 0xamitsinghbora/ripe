/**
 * Schema migrations, applied in order at startup and tracked in `_migrations`.
 *
 * Append only: never edit a migration that has shipped. Keep these in step
 * with schema.ts.
 */
export const MIGRATIONS: { name: string; statements: string[] }[] = [
  {
    name: "0001_init",
    statements: [
      `CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email text UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now(),
        sync_seq bigint NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE refresh_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash text NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX refresh_tokens_user_idx ON refresh_tokens(user_id)`,
      `CREATE TABLE email_codes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email text NOT NULL,
        code_hash text NOT NULL,
        attempts integer NOT NULL DEFAULT 0,
        expires_at timestamptz NOT NULL,
        consumed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX email_codes_email_idx ON email_codes(email, created_at)`,
      `CREATE TABLE records (
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        collection text NOT NULL,
        id text NOT NULL,
        data jsonb,
        deleted boolean NOT NULL DEFAULT false,
        updated_at bigint NOT NULL,
        seq bigint NOT NULL,
        PRIMARY KEY (user_id, collection, id)
      )`,
      `CREATE INDEX records_user_seq_idx ON records(user_id, seq)`,
      `CREATE TABLE lookup_cache (
        key text PRIMARY KEY,
        value jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE photos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content_type text NOT NULL,
        bytes integer NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX photos_user_idx ON photos(user_id)`,
    ],
  },
  {
    name: "0002_food_requests",
    statements: [
      `CREATE TABLE food_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        name text NOT NULL,
        note text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX food_requests_created_idx ON food_requests(created_at)`,
    ],
  },
  {
    name: "0003_subscriptions",
    statements: [
      `CREATE TABLE subscriptions (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        active boolean NOT NULL,
        expires_at timestamptz,
        period_type text,
        product_id text,
        will_renew boolean NOT NULL DEFAULT false,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE TABLE ai_usage (
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day text NOT NULL,
        kind text NOT NULL,
        count integer NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, day, kind)
      )`,
    ],
  },
  {
    name: "0004_identities",
    statements: [
      `CREATE TABLE identities (
        provider text NOT NULL,
        subject text NOT NULL,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        email text,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (provider, subject)
      )`,
      `CREATE INDEX identities_user_idx ON identities(user_id)`,
    ],
  },
  {
    // Photo bytes kept in the database (PHOTO_STORAGE=db), for hosts without
    // a persistent disk.
    name: "0005_photo_blobs",
    statements: [
      `CREATE TABLE photo_blobs (
        photo_id uuid PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,
        data bytea NOT NULL
      )`,
    ],
  },
  {
    // Feedback sent from the app's settings (Send feedback).
    name: "0006_feedback",
    statements: [
      `CREATE TABLE feedback (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        category text NOT NULL,
        message text NOT NULL,
        app_version text,
        update_id text,
        channel text,
        platform text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX feedback_created_idx ON feedback(created_at)`,
    ],
  },
  {
    // Meal corrections against what was recognized, to measure recognition
    // accuracy; and wrong food entries users report.
    name: "0007_corrections_and_food_reports",
    statements: [
      `CREATE TABLE meal_corrections (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        photo_id uuid,
        original jsonb NOT NULL,
        correction text NOT NULL,
        result jsonb NOT NULL,
        method text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX meal_corrections_created_idx ON meal_corrections(created_at)`,
      `CREATE TABLE food_reports (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        food_source text NOT NULL,
        food_id text NOT NULL,
        food_name text NOT NULL,
        issue text NOT NULL,
        note text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX food_reports_created_idx ON food_reports(created_at)`,
    ],
  },
  {
    name: "0008_food_vectors",
    statements: [
      `CREATE TABLE IF NOT EXISTS food_vectors (
        food_key text PRIMARY KEY,
        source text NOT NULL,
        name text NOT NULL,
        embedding jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS food_vectors_source_idx ON food_vectors(source)`,
    ],
  },
];
