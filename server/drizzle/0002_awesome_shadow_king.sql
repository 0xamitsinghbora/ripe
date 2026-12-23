CREATE TABLE "progress_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text,
	"content_type" text NOT NULL,
	"bytes" integer NOT NULL,
	"data" "bytea",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skin_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"progress_photo_id" uuid,
	"zone" text DEFAULT 'full_face' NOT NULL,
	"observations" jsonb NOT NULL,
	"suggested_concerns" jsonb NOT NULL,
	"red_flags" jsonb NOT NULL,
	"escalate_to_derm" boolean DEFAULT false NOT NULL,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "progress_photos" ADD CONSTRAINT "progress_photos_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skin_check_ins" ADD CONSTRAINT "skin_check_ins_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skin_check_ins" ADD CONSTRAINT "skin_check_ins_progress_photo_id_progress_photos_id_fk" FOREIGN KEY ("progress_photo_id") REFERENCES "public"."progress_photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "progress_photos_user_kind_idx" ON "progress_photos" USING btree ("user_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "skin_check_ins_user_created_idx" ON "skin_check_ins" USING btree ("user_id","created_at");