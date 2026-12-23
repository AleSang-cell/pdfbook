ALTER TABLE "books" ADD COLUMN "last_page" integer;--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "last_position" double precision;--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "last_read_at" timestamp with time zone;