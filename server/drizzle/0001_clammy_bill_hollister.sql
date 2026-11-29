CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "file_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "files" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "transaction_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "posting_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "account_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "last_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "last_success_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "last_error_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "last_error_file" text;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "last_error_line" integer;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "last_error_column" integer;--> statement-breakpoint
ALTER TABLE "journal_state" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "credit" text;--> statement-breakpoint
ALTER TABLE "postings" ADD COLUMN "debit" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "ordinal" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "tags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "search" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', coalesce("search_text", ''))) STORED;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "enriched_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "accounts_parent_idx" ON "accounts" USING btree ("parent");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_fingerprint_ordinal_idx" ON "transactions" USING btree ("fingerprint","ordinal");--> statement-breakpoint
CREATE INDEX "transactions_description_trgm_idx" ON "transactions" USING gin ("description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "transactions_payee_trgm_idx" ON "transactions" USING gin ("payee" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "transactions_search_idx" ON "transactions" USING gin ("search");