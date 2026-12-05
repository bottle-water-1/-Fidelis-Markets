import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { plans, planSubscriptions, planPayouts, users } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";
import { ensurePlatformAccount, ensureUserAccount, postTransaction, userCashBalanceCents } from "@/lib/ledger";
import { updateUserControls } from "@/lib/user-controls";

export type Plan = {
  id: string;
  category: string;
  name: string;
  minAmountCents: number;
  maxAmountCents: number;
  durationDays: number;
  roiPct: string;
  payoutCadence: string;
  bonusCents: number;
  description: string | null;
  active: boolean;
};

export type PlanSubscription = {
  id: string;
  userId: string;
  planId: string;
  planName?: string;
  category?: string;
  principalCents: number;
  expectedReturnCents: number;
  status: string;
  startedAt: string;
  maturesAt: string;
  closedAt: string | null;
};

export class PlanError extends Error {
  code: "not_found" | "invalid_amount" | "insufficient_funds" | "inactive";
  constructor(code: PlanError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

function mapPlan(row: typeof plans.$inferSelect): Plan {
  return {
    id: row.id,
    category: row.category,
    name: row.name,
    minAmountCents: Number(row.minAmountCents),
    maxAmountCents: Number(row.maxAmountCents),
    durationDays: row.durationDays,
    roiPct: row.roiPct,
    payoutCadence: row.payoutCadence,
    bonusCents: Number(row.bonusCents ?? 0),
    description: row.description,
    active: row.active,
  };
}

export async function listPlans(exec: Executor, opts: { category?: string; activeOnly?: boolean } = {}): Promise<Plan[]> {
  let q = exec.select().from(plans).$dynamic();
  const conds = [] as any[];
  if (opts.category) conds.push(eq(plans.category, opts.category));
  if (opts.activeOnly !== false) conds.push(eq(plans.active, true));
  if (conds.length) q = q.where(conds.length === 1 ? conds[0] : and(...conds));
  const rows = await q.orderBy(plans.category, plans.minAmountCents);
  return rows.map(mapPlan);
}

export async function getPlan(exec: Executor, id: string): Promise<Plan | null> {
  const rows = await exec.select().from(plans).where(eq(plans.id, id)).limit(1);
  return rows[0] ? mapPlan(rows[0]) : null;
}

export async function subscribeToPlan(
  db: Db,
  input: { userId: string; planId: string; amountCents: number; clearUpgradePlan?: boolean },
) {
  const plan = await getPlan(db, input.planId);
  if (!plan) throw new PlanError("not_found", "Plan not found.");
  if (!plan.active) throw new PlanError("inactive", "This plan is not currently available.");
  if (input.amountCents < plan.minAmountCents || input.amountCents > plan.maxAmountCents) {
    throw new PlanError("invalid_amount", `Amount must be between $${(plan.minAmountCents/100).toFixed(2)} and $${(plan.maxAmountCents/100).toFixed(2)}.`);
  }
  const balance = await userCashBalanceCents(db, input.userId);
  if (balance < input.amountCents) throw new PlanError("insufficient_funds", "Insufficient available balance.");

  const id = crypto.randomUUID();
  const now = new Date();
  const maturesAt = new Date(now.getTime() + plan.durationDays * 86400_000);
  const roi = parseFloat(plan.roiPct) || 0;
  const expectedReturnCents = Math.round(input.amountCents * (roi / 100));

  await db.transaction(async (tx) => {
    const cash = await ensureUserAccount(tx as unknown as Executor, input.userId, "cash");
    const locked = await ensureUserAccount(tx as unknown as Executor, input.userId, "locked");
    const posting = await postTransaction(tx as unknown as Executor, {
      type: "plan_investment",
      idempotencyKey: `plan:subscribe:${id}`,
      reference: `PLAN-${id.slice(0,8).toUpperCase()}`,
      memo: `Invested in ${plan.name}`,
      createdBy: input.userId,
      entries: [
        { accountId: cash, direction: "debit", amountCents: input.amountCents },
        { accountId: locked, direction: "credit", amountCents: input.amountCents },
      ],
      createdAt: now,
    });
    await tx.insert(planSubscriptions).values({
      id,
      userId: input.userId,
      planId: plan.id,
      principalCents: input.amountCents,
      expectedReturnCents,
      status: "active",
      startedAt: now,
      maturesAt,
      ledgerTransactionId: posting.id,
    });
    // Schedule a single maturity payout. Admin/system can process.
    await tx.insert(planPayouts).values({
      id: crypto.randomUUID(),
      subscriptionId: id,
      amountCents: expectedReturnCents,
      status: "scheduled",
      scheduledAt: maturesAt,
    });
    if (input.clearUpgradePlan) {
      await updateUserControls(tx as unknown as Db, input.userId, { upgradePlan: false });
    }
  });

  return id;
}

export async function listUserPlanSubscriptions(exec: Executor, userId: string): Promise<PlanSubscription[]> {
  const rows = await exec
    .select({
      sub: planSubscriptions,
      planName: plans.name,
      category: plans.category,
    })
    .from(planSubscriptions)
    .leftJoin(plans, eq(plans.id, planSubscriptions.planId))
    .where(eq(planSubscriptions.userId, userId))
    .orderBy(desc(planSubscriptions.startedAt));
  return rows.map((r) => ({
    id: r.sub.id,
    userId: r.sub.userId,
    planId: r.sub.planId,
    planName: r.planName ?? undefined,
    category: r.category ?? undefined,
    principalCents: Number(r.sub.principalCents),
    expectedReturnCents: Number(r.sub.expectedReturnCents),
    status: r.sub.status,
    startedAt: r.sub.startedAt.toISOString(),
    maturesAt: r.sub.maturesAt.toISOString(),
    closedAt: r.sub.closedAt ? r.sub.closedAt.toISOString() : null,
  }));
}

export async function processMaturedPlanPayouts(db: Db, limit = 50) {
  const now = new Date();
  const due = await db
    .select({ payout: planPayouts, sub: planSubscriptions })
    .from(planPayouts)
    .innerJoin(planSubscriptions, eq(planSubscriptions.id, planPayouts.subscriptionId))
    .where(and(eq(planPayouts.status, "scheduled"), sql`${planPayouts.scheduledAt} <= ${now}`, eq(planSubscriptions.status, "active")))
    .limit(limit);

  let processed = 0;
  for (const row of due) {
    await db.transaction(async (tx) => {
      const [fresh] = await tx.select().from(planPayouts).where(eq(planPayouts.id, row.payout.id)).limit(1);
      if (!fresh || fresh.status !== "scheduled") return;
      const userId = row.sub.userId;
      const amount = Number(fresh.amountCents);
      if (amount > 0) {
        const cash = await ensureUserAccount(tx as unknown as Executor, userId, "cash");
        const clearing = await ensurePlatformAccount(tx as unknown as Executor, "clearing");
        const posting = await postTransaction(tx as unknown as Executor, {
          type: "plan_payout",
          idempotencyKey: `plan:payout:${fresh.id}`,
          reference: `PLN-PAY-${fresh.id.slice(0,8).toUpperCase()}`,
          memo: "Plan maturity payout",
          createdBy: "system",
          entries: [
            { accountId: clearing, direction: "debit", amountCents: amount },
            { accountId: cash, direction: "credit", amountCents: amount },
          ],
          createdAt: now,
        });
        await tx.update(planPayouts).set({ status: "paid", paidAt: now, ledgerTransactionId: posting.id }).where(eq(planPayouts.id, fresh.id));
      } else {
        await tx.update(planPayouts).set({ status: "paid", paidAt: now }).where(eq(planPayouts.id, fresh.id));
      }
      // Release the locked principal back to available cash on maturity.
      const principal = Number(row.sub.principalCents);
      const locked = await ensureUserAccount(tx as unknown as Executor, userId, "locked");
      const cash = await ensureUserAccount(tx as unknown as Executor, userId, "cash");
      await postTransaction(tx as unknown as Executor, {
        type: "plan_principal_release",
        idempotencyKey: `plan:principal:${row.sub.id}`,
        reference: `PLN-PRIN-${row.sub.id.slice(0, 8).toUpperCase()}`,
        memo: `Released principal for matured plan subscription`,
        createdBy: "system",
        entries: [
          { accountId: locked, direction: "debit", amountCents: principal },
          { accountId: cash, direction: "credit", amountCents: principal },
        ],
        createdAt: now,
      });
      await tx.update(planSubscriptions).set({ status: "matured", closedAt: now }).where(eq(planSubscriptions.id, row.sub.id));
    });
    processed++;
  }
  return processed;
}

export async function listAllPlansAdmin(exec: Executor) {
  const rows = await exec.select().from(plans).orderBy(plans.category, plans.createdAt);
  return rows.map(mapPlan);
}

/** Admin-triggered payout for a single scheduled plan payout. */
export async function processPlanPayout(db: Db, payoutId: string, actorId = "system") {
  const [row] = await db
    .select({ payout: planPayouts, sub: planSubscriptions })
    .from(planPayouts)
    .innerJoin(planSubscriptions, eq(planSubscriptions.id, planPayouts.subscriptionId))
    .where(eq(planPayouts.id, payoutId))
    .limit(1);
  if (!row) throw new PlanError("not_found", "Payout not found.");
  if (row.payout.status !== "scheduled") {
    throw new PlanError("invalid_amount", "This payout has already been processed.");
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    const [fresh] = await tx.select().from(planPayouts).where(eq(planPayouts.id, payoutId)).limit(1);
    if (!fresh || fresh.status !== "scheduled") return;
    const userId = row.sub.userId;
    const amount = Number(fresh.amountCents);
    if (amount > 0) {
      const cash = await ensureUserAccount(tx as unknown as Executor, userId, "cash");
      const clearing = await ensurePlatformAccount(tx as unknown as Executor, "clearing");
      const posting = await postTransaction(tx as unknown as Executor, {
        type: "plan_payout",
        idempotencyKey: `plan:payout:${fresh.id}`,
        reference: `PLN-PAY-${fresh.id.slice(0, 8).toUpperCase()}`,
        memo: "Plan return payout",
        createdBy: actorId,
        entries: [
          { accountId: clearing, direction: "debit", amountCents: amount },
          { accountId: cash, direction: "credit", amountCents: amount },
        ],
        createdAt: now,
      });
      await tx.update(planPayouts).set({ status: "paid", paidAt: now, ledgerTransactionId: posting.id }).where(eq(planPayouts.id, fresh.id));
    } else {
      await tx.update(planPayouts).set({ status: "paid", paidAt: now }).where(eq(planPayouts.id, fresh.id));
    }
    const principal = Number(row.sub.principalCents);
    const locked = await ensureUserAccount(tx as unknown as Executor, userId, "locked");
    const cash = await ensureUserAccount(tx as unknown as Executor, userId, "cash");
    await postTransaction(tx as unknown as Executor, {
      type: "plan_principal_release",
      idempotencyKey: `plan:principal:${row.sub.id}`,
      reference: `PLN-PRIN-${row.sub.id.slice(0, 8).toUpperCase()}`,
      memo: "Released principal for matured plan subscription",
      createdBy: actorId,
      entries: [
        { accountId: locked, direction: "debit", amountCents: principal },
        { accountId: cash, direction: "credit", amountCents: principal },
      ],
      createdAt: now,
    });
    await tx.update(planSubscriptions).set({ status: "matured", closedAt: now }).where(eq(planSubscriptions.id, row.sub.id));
  });
  return { ok: true };
}

export async function listPlanPayoutsAdmin(
  exec: Executor,
  status?: string,
): Promise<Array<{ id: string; subscriptionId: string; userId: string; planName: string | null; email: string | null; amountCents: number; status: string; scheduledAt: string; paidAt: string | null }>> {
  let q = exec
    .select({
      payout: planPayouts,
      sub: planSubscriptions,
      planName: plans.name,
      email: users.email,
    })
    .from(planPayouts)
    .innerJoin(planSubscriptions, eq(planSubscriptions.id, planPayouts.subscriptionId))
    .leftJoin(plans, eq(plans.id, planSubscriptions.planId))
    .leftJoin(users, eq(users.id, planSubscriptions.userId))
    .$dynamic();
  if (status && status !== "all") q = q.where(eq(planPayouts.status, status));
  const rows = await q.orderBy(desc(planPayouts.scheduledAt)).limit(200);
  return rows.map((r) => ({
    id: r.payout.id,
    subscriptionId: r.payout.subscriptionId,
    userId: r.sub.userId,
    planName: r.planName,
    email: r.email,
    amountCents: Number(r.payout.amountCents),
    status: r.payout.status,
    scheduledAt: r.payout.scheduledAt.toISOString(),
    paidAt: r.payout.paidAt?.toISOString() ?? null,
  }));
}

export async function planPortfolioStats(exec: Executor) {
  const rows = await queryRows<{
    active: number;
    matured: number;
    principal: string | number;
    returns: string | number;
  }>(exec, sql`
    select
      count(*) filter (where status = 'active')::int as active,
      count(*) filter (where status = 'matured')::int as matured,
      coalesce(sum(principal_cents) filter (where status = 'active'), 0) as principal,
      coalesce(sum(expected_return_cents), 0) as returns
    from plan_subscriptions
  `);
  const row = rows[0];
  return {
    active: Number(row?.active ?? 0),
    matured: Number(row?.matured ?? 0),
    lockedPrincipalCents: Number(row?.principal ?? 0),
    expectedReturnCents: Number(row?.returns ?? 0),
  };
}

export async function upsertPlan(db: Db, input: Omit<Plan, "id"> & { id?: string }) {
  const id = input.id || crypto.randomUUID();
  await db.insert(plans).values({
    id,
    category: input.category,
    name: input.name,
    minAmountCents: input.minAmountCents,
    maxAmountCents: input.maxAmountCents,
    durationDays: input.durationDays,
    roiPct: input.roiPct,
    payoutCadence: input.payoutCadence,
    bonusCents: input.bonusCents ?? 0,
    description: input.description ?? null,
    active: input.active ?? true,
  }).onConflictDoUpdate({ target: plans.id, set: {
    category: input.category,
    name: input.name,
    minAmountCents: input.minAmountCents,
    maxAmountCents: input.maxAmountCents,
    durationDays: input.durationDays,
    roiPct: input.roiPct,
    payoutCadence: input.payoutCadence,
    bonusCents: input.bonusCents ?? 0,
    description: input.description ?? null,
    active: input.active ?? true,
  }});
  return id;
}
