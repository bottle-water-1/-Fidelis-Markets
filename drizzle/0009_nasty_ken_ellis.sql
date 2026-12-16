ALTER TABLE "deposit_requests" DROP CONSTRAINT "deposit_requests_method_check";--> statement-breakpoint
ALTER TABLE "withdrawal_requests" DROP CONSTRAINT "withdrawal_requests_method_check";--> statement-breakpoint
ALTER TABLE "deposit_requests" ADD CONSTRAINT "deposit_requests_method_check" CHECK ("deposit_requests"."method" in ('usdt_trc20', 'usdt_erc20', 'bitcoin', 'ethereum'));--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_method_check" CHECK ("withdrawal_requests"."method" in ('crypto', 'usdt_trc20', 'usdt_erc20', 'bitcoin', 'ethereum'));