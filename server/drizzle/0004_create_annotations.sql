CREATE TABLE "annotations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"page" integer NOT NULL,
	"type" text NOT NULL,
	"color" text,
	"text" text,
	"rects" jsonb,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "annotations_required_fields_check" CHECK (("annotations"."type" <> 'highlight' or ("annotations"."color" is not null and "annotations"."text" is not null and "annotations"."rects" is not null)) and ("annotations"."type" <> 'page_note' or "annotations"."note" is not null))
);
--> statement-breakpoint
ALTER TABLE "annotations" ADD CONSTRAINT "annotations_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "annotations_book_id_page_index" ON "annotations" USING btree ("book_id","page");--> statement-breakpoint
CREATE UNIQUE INDEX "annotations_bookmark_unique" ON "annotations" USING btree ("book_id","page") WHERE "annotations"."type" = 'bookmark';