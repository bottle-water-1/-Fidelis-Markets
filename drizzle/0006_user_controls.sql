CREATE TABLE "user_controls" (
	"user_id" text PRIMARY KEY NOT NULL,
	"upgrade_signal" boolean DEFAULT false NOT NULL,
	"upgrade_plan" boolean DEFAULT false NOT NULL,
	"signal_strength" integer DEFAULT 0 NOT NULL,
	"trades_required_for_withdrawal" integer DEFAULT 0 NOT NULL,
	"withdrawal_code_hash" text,
	"withdrawal_code_issued_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "user_controls_signal_strength_check" CHECK ("user_controls"."signal_strength" >= 0 and "user_controls"."signal_strength" <= 100),
	CONSTRAINT "user_controls_trades_required_check" CHECK ("user_controls"."trades_required_for_withdrawal" >= 0 and "user_controls"."trades_required_for_withdrawal" <= 1000)
);
--> statement-breakpoint
ALTER TABLE "user_controls" ADD CONSTRAINT "user_controls_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_controls" ADD CONSTRAINT "user_controls_updated_by_staff_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;
