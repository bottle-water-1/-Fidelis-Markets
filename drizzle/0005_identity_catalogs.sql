ALTER TABLE "sessions" ADD COLUMN "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "locale" text DEFAULT 'en' NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_secret" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'pending_verification';
--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_status_check";
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_status_check" CHECK ("users"."status" in ('pending_verification','active','restricted','suspended','closed'));
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD COLUMN "interest_rate_pct" text DEFAULT '0' NOT NULL;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD COLUMN "underwriting_notes" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD COLUMN "terms_json" jsonb;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD COLUMN "disbursed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD COLUMN "ledger_transaction_id" text;
--> statement-breakpoint
ALTER TABLE "loan_applications" DROP CONSTRAINT "loan_apps_status_check";
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_apps_status_check" CHECK ("loan_applications"."status" in ('pending','approved','rejected','cancelled','disbursed','repaid','defaulted'));
--> statement-breakpoint
CREATE TABLE "auth_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_tokens_type_check" CHECK ("auth_tokens"."type" in ('email_verification','password_reset'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "auth_tokens_hash_key" ON "auth_tokens" USING btree ("token_hash");
--> statement-breakpoint
CREATE INDEX "auth_tokens_user_idx" ON "auth_tokens" USING btree ("user_id","type");
--> statement-breakpoint
CREATE TABLE "cms_sections" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "cms_sections_key_locale" ON "cms_sections" USING btree ("key","locale");
--> statement-breakpoint
CREATE TABLE "legal_documents" (
	"slug" text PRIMARY KEY NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"title" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"version" text DEFAULT '1.0' NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_documents_slug_locale" ON "legal_documents" USING btree ("slug","locale");
--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_applications_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE set null ON UPDATE no action;
