import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { hashPassword } from "@/lib/auth/password";
import { createUser } from "@/lib/users";
import {
  ensurePlatformAccount,
  ensureUserAccount,
  ledgerStats,
  postTransaction,
  userCashBalanceCents,
  accountBalanceCents,
} from "@/lib/ledger";
import {
  DemoTradeError,
  listDemoTrades,
  placeDemoTrade,
} from "@/lib/demo-trading";
import {
  PlanError,
  listPlanPayoutsAdmin,
  listUserPlanSubscriptions,
  planPortfolioStats,
  processPlanPayout,
  subscribeToPlan,
  upsertPlan,
} from "@/lib/plans";
import { INSTRUMENTS, candlesFor, getQuote } from "@/lib/market";
import { getUserControls, updateUserControls } from "@/lib/user-controls";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

async function seedClient(db: TestDatabase["db"], email: string, initialCents = 0) {
  const user = await createUser(db, {
    firstName: "Phase",
    lastName: "Two",
    email,
    passwordHash: await hashPassword("Password123!"),
  });
  if (initialCents > 0) {
    const cash = await ensureUserAccount(db, user.id, "cash");
    const clearing = await ensurePlatformAccount(db, "clearing");
    await postTransaction(db, {
      type: "demo_credit",
      idempotencyKey: `phase2:credit:${user.id}`,
      entries: [
        { accountId: clearing, direction: "debit", amountCents: initialCents },
        { accountId: cash, direction: "credit", amountCents: initialCents },
      ],
    });
  }
  return user;
}

test("trading stakes against the main cash ledger", async () => {
  const db = await fresh();
  const user = await seedClient(db, "trading-ledger@example.com", 1_000_000);
  const before = await userCashBalanceCents(db, user.id);

  const trade = await placeDemoTrade(db, {
    userId: user.id,
    symbol: INSTRUMENTS[0].symbol,
    direction: "buy",
    amountCents: 25_000,
    leverage: 1,
    durationSeconds: 60,
  });
  assert.equal(trade.status, "open");
  assert.equal(await userCashBalanceCents(db, user.id), before - 25_000);
  assert.equal((await listDemoTrades(db, user.id))[0].id, trade.id);

  const ledger = await ledgerStats(db);
  assert.equal(ledger.imbalanceCents, 0);
});

test("demo trading validates inputs and rejects overspending", async () => {
  const db = await fresh();
  const user = await seedClient(db, "demo-invalid@example.com");

  await assert.rejects(
    placeDemoTrade(db, {
      userId: user.id,
      symbol: "NOT/REAL",
      direction: "buy",
      amountCents: 10_000,
      leverage: 1,
      durationSeconds: 60,
    }),
    (error: unknown) => error instanceof DemoTradeError && error.code === "invalid",
  );
  await assert.rejects(
    placeDemoTrade(db, {
      userId: user.id,
      symbol: INSTRUMENTS[0].symbol,
      direction: "buy",
      amountCents: 10_000,
      leverage: 1,
      durationSeconds: 17,
    }),
    (error: unknown) => error instanceof DemoTradeError && error.code === "invalid",
  );

  await assert.rejects(
    placeDemoTrade(db, {
      userId: user.id,
      symbol: INSTRUMENTS[0].symbol,
      direction: "buy",
      amountCents: 10_000,
      leverage: 1,
      durationSeconds: 60,
    }),
    (error: unknown) => error instanceof DemoTradeError && error.code === "insufficient_funds",
  );
});

test("plan subscription locks principal and payout releases it with the return", async () => {
  const db = await fresh();
  const user = await seedClient(db, "plan-payout@example.com", 100_000);
  const plan = await upsertPlan(db, {
    category: "crypto",
    name: "Test Growth Plan",
    minAmountCents: 10_000,
    maxAmountCents: 500_000,
    durationDays: 1,
    roiPct: "10",
    payoutCadence: "end",
    bonusCents: 0,
    description: "Phase two test plan",
    active: true,
  });

  const subscriptionId = await subscribeToPlan(db, {
    userId: user.id,
    planId: plan,
    amountCents: 50_000,
  });
  assert.equal(await userCashBalanceCents(db, user.id), 50_000);
  const locked = await ensureUserAccount(db, user.id, "locked");
  assert.equal(await accountBalanceCents(db, locked), 50_000);
  assert.equal((await listUserPlanSubscriptions(db, user.id))[0].id, subscriptionId);

  const payouts = await listPlanPayoutsAdmin(db, "scheduled");
  assert.equal(payouts.length, 1);
  assert.equal(payouts[0].amountCents, 5_000);

  await processPlanPayout(db, payouts[0].id, "staff-1");
  assert.equal(await userCashBalanceCents(db, user.id), 105_000);
  assert.equal(await accountBalanceCents(db, locked), 0);
  assert.equal((await planPortfolioStats(db)).matured, 1);
  assert.equal((await ledgerStats(db)).imbalanceCents, 0);
});

test("plan subscription clears the upgrade plan gate when requested", async () => {
  const db = await fresh();
  const user = await seedClient(db, "plan-upgrade-gate@example.com", 100_000);
  const plan = await upsertPlan(db, {
    category: "crypto",
    name: "Upgrade Clear Plan",
    minAmountCents: 10_000,
    maxAmountCents: 500_000,
    durationDays: 1,
    roiPct: "5",
    payoutCadence: "end",
    bonusCents: 0,
    description: "Upgrade gate test plan",
    active: true,
  });

  await updateUserControls(db, user.id, { upgradePlan: true });
  assert.equal((await getUserControls(db, user.id)).upgradePlan, true);

  await subscribeToPlan(db, {
    userId: user.id,
    planId: plan,
    amountCents: 20_000,
    clearUpgradePlan: true,
  });

  assert.equal((await getUserControls(db, user.id)).upgradePlan, false);
});

test("plan validation blocks invalid amounts and inactive products", async () => {
  const db = await fresh();
  const user = await seedClient(db, "plan-invalid@example.com", 100_000);
  const plan = await upsertPlan(db, {
    category: "stock",
    name: "Inactive Plan",
    minAmountCents: 10_000,
    maxAmountCents: 100_000,
    durationDays: 30,
    roiPct: "5",
    payoutCadence: "end",
    bonusCents: 0,
    description: "",
    active: false,
  });

  await assert.rejects(
    subscribeToPlan(db, { userId: user.id, planId: plan, amountCents: 20_000 }),
    (error: unknown) => error instanceof PlanError && error.code === "inactive",
  );
  await assert.rejects(
    subscribeToPlan(db, { userId: user.id, planId: "missing-plan", amountCents: 20_000 }),
    (error: unknown) => error instanceof PlanError && error.code === "not_found",
  );
});

test("market catalog is broad, unique and produces deterministic quotes", async () => {
  await fresh();
  assert.ok(INSTRUMENTS.length >= 130, `expected a broad catalog, got ${INSTRUMENTS.length}`);
  assert.equal(new Set(INSTRUMENTS.map((item) => item.symbol)).size, INSTRUMENTS.length);

  const symbol = INSTRUMENTS[0].symbol;
  const first = getQuote(symbol, 1_700_000_000_000);
  const second = getQuote(symbol, 1_700_000_000_000);
  assert.ok(first);
  assert.ok(first.price > 0);
  assert.deepEqual(first, second);
  assert.equal(candlesFor(symbol, 12).length, 12);
});
