CREATE TABLE "instruments" (
	"symbol" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"asset_class" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"base_price" text DEFAULT '0' NOT NULL,
	"decimals" integer DEFAULT 2 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instruments_class_check" CHECK ("instruments"."asset_class" in ('crypto','stocks','forex','commodities','bonds','indices'))
);
--> statement-breakpoint
CREATE INDEX "instruments_class_idx" ON "instruments" USING btree ("asset_class");
--> statement-breakpoint
CREATE TABLE "copy_leaders" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"bio" text,
	"strategy" text,
	"risk_level" text DEFAULT 'medium' NOT NULL,
	"min_allocation_cents" bigint DEFAULT 10000 NOT NULL,
	"performance_pct" text DEFAULT '0' NOT NULL,
	"win_rate_pct" integer DEFAULT 0 NOT NULL,
	"followers" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'approved' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "copy_leaders_risk_check" CHECK ("copy_leaders"."risk_level" in ('low','medium','high')),
	CONSTRAINT "copy_leaders_status_check" CHECK ("copy_leaders"."status" in ('pending','approved','suspended'))
);
--> statement-breakpoint
CREATE TABLE "copy_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"leader_id" text NOT NULL,
	"allocation_cents" bigint NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"stopped_at" timestamp with time zone,
	CONSTRAINT "copy_subs_status_check" CHECK ("copy_subscriptions"."status" in ('active','stopped')),
	CONSTRAINT "copy_subs_alloc_check" CHECK ("copy_subscriptions"."allocation_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX "copy_subs_user_idx" ON "copy_subscriptions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "copy_subs_leader_idx" ON "copy_subscriptions" USING btree ("leader_id");
--> statement-breakpoint
CREATE TABLE "bot_products" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'crypto' NOT NULL,
	"description" text,
	"success_rate_pct" integer DEFAULT 0 NOT NULL,
	"daily_profit_pct" text DEFAULT '0' NOT NULL,
	"duration_days" integer DEFAULT 30 NOT NULL,
	"min_investment_cents" bigint DEFAULT 10000 NOT NULL,
	"max_investment_cents" bigint DEFAULT 10000000 NOT NULL,
	"price_monthly_cents" bigint DEFAULT 0 NOT NULL,
	"pairs" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_products_kind_check" CHECK ("bot_products"."kind" in ('bot','signal'))
);
--> statement-breakpoint
CREATE TABLE "bot_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"product_id" text NOT NULL,
	"amount_cents" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	CONSTRAINT "bot_subs_status_check" CHECK ("bot_subscriptions"."status" in ('active','cancelled','expired'))
);
--> statement-breakpoint
CREATE INDEX "bot_subs_user_idx" ON "bot_subscriptions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "bot_subs_product_idx" ON "bot_subscriptions" USING btree ("product_id");
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"min_amount_cents" bigint NOT NULL,
	"max_amount_cents" bigint NOT NULL,
	"duration_days" integer NOT NULL,
	"roi_pct" text NOT NULL,
	"payout_cadence" text DEFAULT 'end' NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_category_check" CHECK ("plans"."category" in ('crypto','stock','real_estate','other')),
	CONSTRAINT "plans_amounts_check" CHECK ("plans"."min_amount_cents" > 0 and "plans"."max_amount_cents" >= "plans"."min_amount_cents")
);
--> statement-breakpoint
CREATE TABLE "plan_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"principal_cents" bigint NOT NULL,
	"expected_return_cents" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"matures_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"ledger_transaction_id" text,
	CONSTRAINT "plan_subs_status_check" CHECK ("plan_subscriptions"."status" in ('active','matured','cancelled')),
	CONSTRAINT "plan_subs_principal_check" CHECK ("plan_subscriptions"."principal_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX "plan_subs_user_idx" ON "plan_subscriptions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "plan_subs_plan_idx" ON "plan_subscriptions" USING btree ("plan_id");
--> statement-breakpoint
CREATE TABLE "plan_payouts" (
	"id" text PRIMARY KEY NOT NULL,
	"subscription_id" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"ledger_transaction_id" text,
	CONSTRAINT "plan_payouts_status_check" CHECK ("plan_payouts"."status" in ('scheduled','paid','cancelled'))
);
--> statement-breakpoint
CREATE INDEX "plan_payouts_sub_idx" ON "plan_payouts" USING btree ("subscription_id");
--> statement-breakpoint
CREATE TABLE "loan_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"duration_months" integer NOT NULL,
	"facility_type" text NOT NULL,
	"monthly_income_cents" bigint DEFAULT 0 NOT NULL,
	"purpose" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decision_reason" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loan_apps_status_check" CHECK ("loan_applications"."status" in ('pending','approved','rejected','cancelled')),
	CONSTRAINT "loan_apps_amount_check" CHECK ("loan_applications"."amount_cents" >= 100000)
);
--> statement-breakpoint
CREATE INDEX "loan_apps_user_idx" ON "loan_applications" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "loan_apps_status_idx" ON "loan_applications" USING btree ("status");
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" text PRIMARY KEY NOT NULL,
	"referrer_id" text NOT NULL,
	"referee_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "referrals_referee_key" ON "referrals" USING btree ("referee_id");
--> statement-breakpoint
CREATE INDEX "referrals_referrer_idx" ON "referrals" USING btree ("referrer_id");
--> statement-breakpoint
CREATE TABLE "referral_events" (
	"id" text PRIMARY KEY NOT NULL,
	"referral_id" text NOT NULL,
	"type" text NOT NULL,
	"amount_cents" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'accrued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "referral_events_ref_idx" ON "referral_events" USING btree ("referral_id");
--> statement-breakpoint
CREATE TABLE "support_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"subject" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_tickets_status_check" CHECK ("support_tickets"."status" in ('open','pending','resolved','closed'))
);
--> statement-breakpoint
CREATE INDEX "support_tickets_user_idx" ON "support_tickets" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "support_tickets_status_idx" ON "support_tickets" USING btree ("status");
--> statement-breakpoint
CREATE TABLE "support_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"ticket_id" text NOT NULL,
	"author_type" text NOT NULL,
	"author_id" text,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_messages_author_check" CHECK ("support_messages"."author_type" in ('user','staff','system'))
);
--> statement-breakpoint
CREATE INDEX "support_messages_ticket_idx" ON "support_messages" USING btree ("ticket_id");
--> statement-breakpoint
CREATE TABLE "cms_pages" (
	"slug" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faqs" (
	"id" text PRIMARY KEY NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"category" text DEFAULT 'general' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");
--> statement-breakpoint
ALTER TABLE "copy_subscriptions" ADD CONSTRAINT "copy_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "copy_subscriptions" ADD CONSTRAINT "copy_subscriptions_leader_id_copy_leaders_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."copy_leaders"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "bot_subscriptions" ADD CONSTRAINT "bot_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "bot_subscriptions" ADD CONSTRAINT "bot_subscriptions_product_id_bot_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."bot_products"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_subscriptions" ADD CONSTRAINT "plan_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_subscriptions" ADD CONSTRAINT "plan_subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_subscriptions" ADD CONSTRAINT "plan_subscriptions_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_payouts" ADD CONSTRAINT "plan_payouts_subscription_id_plan_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."plan_subscriptions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_payouts" ADD CONSTRAINT "plan_payouts_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_applications_reviewed_by_staff_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_users_id_fk" FOREIGN KEY ("referrer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referee_id_users_id_fk" FOREIGN KEY ("referee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "referral_events" ADD CONSTRAINT "referral_events_referral_id_referrals_id_fk" FOREIGN KEY ("referral_id") REFERENCES "public"."referrals"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
