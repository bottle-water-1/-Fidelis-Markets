import { sql } from "drizzle-orm";
import { getDb, queryRows } from "@/lib/db";
import type { Executor } from "@/db/client";

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterMs: number;
};

/**
 * Fixed-window limiter backed by Postgres.
 *
 * The upsert is a single atomic statement, so concurrent requests from
 * different serverless instances share one counter and cannot both slip past
 * the limit. When the window has elapsed the counter resets in place.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  exec?: Executor,
): Promise<RateLimitResult> {
  const db = exec ?? (await getDb());
  const rows = await queryRows<{ count: number; reset_at: Date | string }>(
    db,
    sql`
      insert into rate_limits (key, count, reset_at)
      values (${key}, 1, now() + make_interval(secs => ${windowMs / 1000}))
      on conflict (key) do update
        set count = case
              when rate_limits.reset_at <= now() then 1
              else rate_limits.count + 1
            end,
            reset_at = case
              when rate_limits.reset_at <= now()
                then now() + make_interval(secs => ${windowMs / 1000})
              else rate_limits.reset_at
            end
      returning count, reset_at
    `,
  );

  const row = rows[0];
  const count = Number(row?.count ?? 1);
  const resetAt = row?.reset_at ? new Date(row.reset_at).getTime() : Date.now() + windowMs;

  if (count > limit) {
    return { ok: false, remaining: 0, retryAfterMs: Math.max(resetAt - Date.now(), 0) };
  }
  return { ok: true, remaining: Math.max(limit - count, 0), retryAfterMs: 0 };
}

/** Clears all windows — used by tests and by the reset script. */
export async function resetRateLimits(exec?: Executor) {
  const db = exec ?? (await getDb());
  await db.execute(sql`delete from rate_limits`);
}

export function clientIp(request: Request): string {
  const h = request.headers;
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "127.0.0.1"
  );
}
