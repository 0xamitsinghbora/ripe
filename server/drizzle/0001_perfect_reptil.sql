CREATE TABLE "ota_assets" (
	"platform" text NOT NULL,
	"sha256" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"file_extension" text DEFAULT '' NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ota_assets_platform_sha256_pk" PRIMARY KEY("platform","sha256")
);
--> statement-breakpoint
CREATE TABLE "ota_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"channel" text NOT NULL,
	"platform" text NOT NULL,
	"runtime_version" text NOT NULL,
	"launch_asset_sha256" text NOT NULL,
	"assets" jsonb NOT NULL,
	"metadata" jsonb,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ota_updates_lookup_idx" ON "ota_updates" USING btree ("channel","platform","runtime_version","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "ota_updates_one_active_uidx" ON "ota_updates" USING btree ("channel","platform","runtime_version") WHERE "ota_updates"."is_active" = true;