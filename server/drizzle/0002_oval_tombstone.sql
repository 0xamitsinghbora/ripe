CREATE TABLE "quota_tombstones" (
	"email_hash" text PRIMARY KEY NOT NULL,
	"lifetime_used" integer DEFAULT 0 NOT NULL,
	"tier3_day_key" text,
	"tier3_day_used" integer DEFAULT 0 NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
