CREATE TABLE "demo_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"balance_cents" bigint DEFAULT 10000000 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_accounts_balance_check" CHECK ("demo_accounts"."balance_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "demo_trades" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"symbol" text NOT NULL,
	"asset_name" text NOT NULL,
	"direction" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"leverage" integer DEFAULT 1 NOT NULL,
	"duration_seconds" integer NOT NULL,
	"entry_price" text NOT NULL,
	"exit_price" text,
	"status" text DEFAULT 'open' NOT NULL,
	"payout_cents" bigint DEFAULT 0 NOT NULL,
	"profit_cents" bigint DEFAULT 0 NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "demo_trades_direction_check" CHECK ("demo_trades"."direction" in ('buy', 'sell')),
	CONSTRAINT "demo_trades_status_check" CHECK ("demo_trades"."status" in ('open', 'won', 'lost', 'closed')),
	CONSTRAINT "demo_trades_amount_check" CHECK ("demo_trades"."amount_cents" > 0),
	CONSTRAINT "demo_trades_leverage_check" CHECK ("demo_trades"."leverage" >= 1 and "demo_trades"."leverage" <= 100),
	CONSTRAINT "demo_trades_duration_check" CHECK ("demo_trades"."duration_seconds" > 0)
);
--> statement-breakpoint
ALTER TABLE "demo_accounts" ADD CONSTRAINT "demo_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "demo_trades" ADD CONSTRAINT "demo_trades_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "demo_trades_user_idx" ON "demo_trades" USING btree ("user_id","opened_at");
--> statement-breakpoint
CREATE INDEX "demo_trades_status_idx" ON "demo_trades" USING btree ("status","expires_at");
