CREATE TABLE "accounts" (
	"name" text PRIMARY KEY NOT NULL,
	"parent" text,
	"depth" integer NOT NULL,
	"type" text,
	"declared" boolean DEFAULT false NOT NULL,
	"first_seen" date,
	"last_seen" date
);
--> statement-breakpoint
CREATE TABLE "journal_state" (
	"path" text PRIMARY KEY NOT NULL,
	"mtime" timestamp with time zone,
	"size" bigint,
	"hash" text,
	"generation" bigint DEFAULT 0 NOT NULL,
	"enriched_at" timestamp with time zone,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "postings" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"txn_id" text NOT NULL,
	"posting_index" integer NOT NULL,
	"account" text NOT NULL,
	"quantity" text NOT NULL,
	"quantity_num" numeric,
	"commodity" text NOT NULL,
	"status" text,
	"comment" text,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"fingerprint" text NOT NULL,
	"previous_id" text,
	"txn_index" integer,
	"date" date NOT NULL,
	"date2" date,
	"status" text,
	"code" text,
	"description" text NOT NULL,
	"comment" text,
	"payee" text,
	"source_file" text,
	"source_start" integer,
	"source_end" integer,
	"import_batch_id" uuid,
	"search_text" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "postings" ADD CONSTRAINT "postings_txn_id_transactions_id_fk" FOREIGN KEY ("txn_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "postings_txn_idx" ON "postings" USING btree ("txn_id");--> statement-breakpoint
CREATE INDEX "postings_account_idx" ON "postings" USING btree ("account");--> statement-breakpoint
CREATE INDEX "transactions_date_idx" ON "transactions" USING btree ("date","id");--> statement-breakpoint
CREATE INDEX "transactions_fingerprint_idx" ON "transactions" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "transactions_import_batch_idx" ON "transactions" USING btree ("import_batch_id");