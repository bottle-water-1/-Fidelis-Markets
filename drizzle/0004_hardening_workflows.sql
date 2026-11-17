ALTER TABLE "users" ADD COLUMN "admin_notes" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "staff_users" ADD COLUMN "last_step_up_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "bonus_cents" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "bot_products" ADD COLUMN "tier" text DEFAULT 'Pro' NOT NULL;
--> statement-breakpoint
ALTER TABLE "bot_products" ADD COLUMN "features" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "copy_subscriptions" ADD COLUMN "max_allocation_cents" bigint;
--> statement-breakpoint
ALTER TABLE "copy_subscriptions" ADD COLUMN "stop_loss_pct" integer;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "priority" text DEFAULT 'normal' NOT NULL;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "assignee_id" text;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "sla_due_at" timestamp with time zone;
--> statement-breakpoint
CREATE INDEX "support_tickets_assignee_idx" ON "support_tickets" USING btree ("assignee_id");
--> statement-breakpoint
CREATE TABLE "approval_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"maker_id" text NOT NULL,
	"checker_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"decision_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "approval_requests_status_check" CHECK ("approval_requests"."status" in ('pending','approved','rejected','cancelled')),
	CONSTRAINT "approval_requests_maker_checker" CHECK ("approval_requests"."checker_id" is null or "approval_requests"."checker_id" <> "approval_requests"."maker_id")
);
--> statement-breakpoint
CREATE INDEX "approval_requests_status_idx" ON "approval_requests" USING btree ("status","created_at");
--> statement-breakpoint
CREATE INDEX "approval_requests_target_idx" ON "approval_requests" USING btree ("target_type","target_id");
--> statement-breakpoint
CREATE TABLE "step_up_events" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"method" text NOT NULL,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "step_up_events_method_check" CHECK ("step_up_events"."method" in ('totp','password'))
);
--> statement-breakpoint
CREATE INDEX "step_up_events_staff_idx" ON "step_up_events" USING btree ("staff_id","created_at");
--> statement-breakpoint
CREATE TABLE "impersonation_events" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"user_id" text NOT NULL,
	"reason" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "impersonation_staff_idx" ON "impersonation_events" USING btree ("staff_id","started_at");
--> statement-breakpoint
CREATE TABLE "signal_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"symbol" text NOT NULL,
	"direction" text NOT NULL,
	"entry_price" text NOT NULL,
	"target_price" text,
	"stop_price" text,
	"confidence_pct" integer DEFAULT 0 NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signal_posts_direction_check" CHECK ("signal_posts"."direction" in ('buy','sell'))
);
--> statement-breakpoint
CREATE INDEX "signal_posts_product_idx" ON "signal_posts" USING btree ("product_id","created_at");
--> statement-breakpoint
CREATE TABLE "support_canned_replies" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loan_repayments" (
	"id" text PRIMARY KEY NOT NULL,
	"loan_id" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"amount_cents" bigint NOT NULL,
	"principal_cents" bigint DEFAULT 0 NOT NULL,
	"interest_cents" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"paid_at" timestamp with time zone,
	"ledger_transaction_id" text,
	CONSTRAINT "loan_repayments_status_check" CHECK ("loan_repayments"."status" in ('scheduled','paid','overdue','cancelled')),
	CONSTRAINT "loan_repayments_amount_check" CHECK ("loan_repayments"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX "loan_repayments_loan_idx" ON "loan_repayments" USING btree ("loan_id","due_at");
--> statement-breakpoint
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_maker_id_staff_users_id_fk" FOREIGN KEY ("maker_id") REFERENCES "public"."staff_users"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_checker_id_staff_users_id_fk" FOREIGN KEY ("checker_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "step_up_events" ADD CONSTRAINT "step_up_events_staff_id_staff_users_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff_users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "impersonation_events" ADD CONSTRAINT "impersonation_events_staff_id_staff_users_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff_users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "impersonation_events" ADD CONSTRAINT "impersonation_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "signal_posts" ADD CONSTRAINT "signal_posts_product_id_bot_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."bot_products"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assignee_id_staff_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "loan_repayments" ADD CONSTRAINT "loan_repayments_loan_id_loan_applications_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loan_applications"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "loan_repayments" ADD CONSTRAINT "loan_repayments_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE set null ON UPDATE no action;
