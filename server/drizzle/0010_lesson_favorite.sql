ALTER TABLE "lessons" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "favorited_at" timestamp with time zone;