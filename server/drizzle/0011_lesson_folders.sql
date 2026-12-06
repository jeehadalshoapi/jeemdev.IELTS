CREATE TABLE "lesson_folder_items" (
	"folder_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_folder_items_folder_id_lesson_id_pk" PRIMARY KEY("folder_id","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lesson_folder_items" ADD CONSTRAINT "lesson_folder_items_folder_id_lesson_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."lesson_folders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_folder_items" ADD CONSTRAINT "lesson_folder_items_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_folder_items_lesson_idx" ON "lesson_folder_items" USING btree ("lesson_id");