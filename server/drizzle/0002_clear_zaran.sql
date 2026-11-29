CREATE TABLE "saved_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"query" jsonb NOT NULL,
	"sort" text DEFAULT 'date_desc' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "saved_views_name_idx" ON "saved_views" USING btree ("name");--> statement-breakpoint
CREATE INDEX "postings_tags_idx" ON "postings" USING gin ("tags" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "transactions_comment_trgm_idx" ON "transactions" USING gin ("comment" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "transactions_tags_idx" ON "transactions" USING gin ("tags" jsonb_path_ops);