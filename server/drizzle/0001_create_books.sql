CREATE TABLE "books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"author" text,
	"file_path" text NOT NULL,
	"cover_path" text NOT NULL,
	"file_size" integer NOT NULL,
	"page_count" integer NOT NULL,
	"file_hash" text NOT NULL,
	"has_text" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "books_user_id_file_hash_unique" UNIQUE("user_id","file_hash")
);
--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;