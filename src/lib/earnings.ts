import { and, eq } from "drizzle-orm";
import { botProducts, botSubscriptions, copyLeaders, copySubscriptions } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { ensurePlatformAccount, ensureUserAccount, postTransaction } from "@/lib/ledger";

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10); // UTC day
}

function daysBetween(start: Date, end: Date) {
  const a = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const b = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.max(0, Math.floor((b - a) / 86400000));
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Credits due earnings for active bot/copy subscriptions.
 * Idempotent per subscription per UTC day via ledger idempotency keys.
 * Runs on page load (no external cron) so active subscriptions show real profit.
 */
export async function settleActiveEarnings(db: Db, opts: { userId?: string; now?: Date; maxDaysPerSub?: number } = {}) {
  const now = opts.now ?? new Date();
  const todayKey = dayKey(now);
  const maxDays = clamp(opts.maxDaysPerSub ?? 365, 1, 730);
  let credited = 0;

  // --- Bot subscriptions only (kind=bot). Signal packages are not investment-yield products. ---
  const botRows = await db
    .select({ sub: botSubscriptions, product: botProducts })
    .from(botSubscriptions)
    .innerJoin(botProducts, eq(botProducts.id, botSubscriptions.productId))
    .where(opts.userId
      ? and(eq(botSubscriptions.status, "active"), eq(botSubscriptions.userId, opts.userId))
      : eq(botSubscriptions.status, "active"));

  for (const row of botRows) {
    const sub = row.sub;
    const product = row.product;
    if (product.kind !== "bot") continue;
    const start = sub.startedAt ?? now;
    const end = sub.endsAt && sub.endsAt < now ? sub.endsAt : now;
    const amountCents = Number(sub.amountCents ?? 0);
    const dailyPct = parseFloat(String(product.dailyProfitPct ?? "0")) || 0;

    // Credit daily profit while the subscription is/was active.
    if (amountCents > 0 && dailyPct > 0) {
      const totalDays = Math.min(daysBetween(start, end), maxDays);
      // credit for each day index from 1..totalDays (day after start)
      for (let i = 1; i <= totalDays; i++) {
        const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
        d.setUTCDate(d.getUTCDate() + i);
        const dk = dayKey(d);
        if (dk > todayKey) break;
        const profitCents = Math.max(0, Math.round(amountCents * (dailyPct / 100)));
        if (profitCents <= 0) continue;
        try {
          const cash = await ensureUserAccount(db as unknown as Executor, sub.userId, "cash");
          const clearing = await ensurePlatformAccount(db as unknown as Executor, "clearing");
          const res = await postTransaction(db as unknown as Executor, {
            type: "bot_profit",
            idempotencyKey: `bot:profit:${sub.id}:${dk}`,
            reference: `BOT-PROFIT-${sub.id.slice(0, 8).toUpperCase()}`,
            memo: `${product.name} daily profit (${dk})`,
            createdBy: "system",
            entries: [
              { accountId: clearing, direction: "debit", amountCents: profitCents },
              { accountId: cash, direction: "credit", amountCents: profitCents },
            ],
          });
          if (!res.duplicate) credited += profitCents;
        } catch {
          // ignore individual day failures (e.g. race) - idempotency protects
        }
      }
    }

    // When the term ends, return the locked principal to cash (idempotent) and mark expired.
    if (sub.endsAt && sub.endsAt <= now) {
      if (amountCents > 0) {
        try {
          const cash = await ensureUserAccount(db as unknown as Executor, sub.userId, "cash");
          const locked = await ensurePlatformAccount(db as unknown as Executor, "locked");
          await postTransaction(db as unknown as Executor, {
            type: "bot_principal_release",
            idempotencyKey: `bot:principal:${sub.id}`,
            reference: `BOT-RETURN-${sub.id.slice(0, 8).toUpperCase()}`,
            memo: `${product.name} subscription principal returned`,
            createdBy: "system",
            entries: [
              { accountId: locked, direction: "debit", amountCents },
              { accountId: cash, direction: "credit", amountCents },
            ],
          });
        } catch {
          // ignore - idempotency protects against double release
        }
      }
      await db
        .update(botSubscriptions)
        .set({ status: "expired" })
        .where(and(eq(botSubscriptions.id, sub.id), eq(botSubscriptions.status, "active")));
    }
  }

  // --- Copy trading subscriptions (derive daily pct from leader.performancePct / 30) ---
  const copyRows = await db
    .select({ sub: copySubscriptions, leader: copyLeaders })
    .from(copySubscriptions)
    .innerJoin(copyLeaders, eq(copyLeaders.id, copySubscriptions.leaderId))
    .where(opts.userId
      ? and(eq(copySubscriptions.status, "active"), eq(copySubscriptions.userId, opts.userId))
      : eq(copySubscriptions.status, "active"));

  for (const row of copyRows) {
    const sub = row.sub;
    const leader = row.leader;
    const start = sub.startedAt ?? now;
    const end = sub.stoppedAt && sub.stoppedAt < now ? sub.stoppedAt : now;
    const alloc = Number(sub.allocationCents ?? 0);
    const perf = parseFloat(String(leader.performancePct ?? "0")) || 0;
    // interpret performancePct as monthly %; daily = perf/30. Clamp to sane range.
    const dailyPct = clamp(perf / 30, 0, 5);
    if (alloc <= 0 || dailyPct <= 0) continue;

    const totalDays = Math.min(daysBetween(start, end), maxDays);
    for (let i = 1; i <= totalDays; i++) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
      d.setUTCDate(d.getUTCDate() + i);
      const dk = dayKey(d);
      if (dk > todayKey) break;
      const profitCents = Math.max(0, Math.round(alloc * (dailyPct / 100)));
      if (profitCents <= 0) continue;
      try {
        const cash = await ensureUserAccount(db as unknown as Executor, sub.userId, "cash");
        const clearing = await ensurePlatformAccount(db as unknown as Executor, "clearing");
        const res = await postTransaction(db as unknown as Executor, {
          type: "copy_profit",
          idempotencyKey: `copy:profit:${sub.id}:${dk}`,
          reference: `COPY-PROFIT-${sub.id.slice(0, 8).toUpperCase()}`,
          memo: `${leader.name} copy trading profit (${dk})`,
          createdBy: "system",
          entries: [
            { accountId: clearing, direction: "debit", amountCents: profitCents },
            { accountId: cash, direction: "credit", amountCents: profitCents },
          ],
        });
        if (!res.duplicate) credited += profitCents;
      } catch {
        // ignore
      }
    }
  }

  return { creditedCents: credited, asOf: todayKey };
}
