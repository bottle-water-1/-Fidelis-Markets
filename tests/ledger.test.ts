import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import {
  LedgerError,
  accountBalanceCents,
  assertSufficientFunds,
  ensurePlatformAccount,
  ensureUserAccount,
  ledgerStats,
  postTransaction,
  reverseTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

test("credits a user and debits the platform, netting to zero", async () => {
  const db = await fresh();
  const userId = "user-1";
  const cash = await ensureUserAccount(db, userId);
  const clearing = await ensurePlatformAccount(db, "clearing");

  const result = await postTransaction(db, {
    type: "demo_credit",
    entries: [
      { accountId: clearing, direction: "debit", amountCents: 250_000 },
      { accountId: cash, direction: "credit", amountCents: 250_000 },
    ],
  });

  assert.equal(result.duplicate, false);
  assert.equal(await userCashBalanceCents(db, userId), 250_000);
  assert.equal(await accountBalanceCents(db, clearing), -250_000);
  assert.equal((await ledgerStats(db)).imbalanceCents, 0);
});

test("rejects an unbalanced transaction", async () => {
  const db = await fresh();
  const cash = await ensureUserAccount(db, "user-2");
  const clearing = await ensurePlatformAccount(db);

  await assert.rejects(
    postTransaction(db, {
      type: "bad",
      entries: [
        { accountId: clearing, direction: "debit", amountCents: 100 },
        { accountId: cash, direction: "credit", amountCents: 90 },
      ],
    }),
    LedgerError,
  );
  assert.equal(await userCashBalanceCents(db, "user-2"), 0);
});

test("rejects non-positive and fractional amounts", async () => {
  const db = await fresh();
  const cash = await ensureUserAccount(db, "user-3");
  const clearing = await ensurePlatformAccount(db);

  for (const amount of [0, -5, 10.5]) {
    await assert.rejects(
      postTransaction(db, {
        type: "bad",
        entries: [
          { accountId: clearing, direction: "debit", amountCents: amount },
          { accountId: cash, direction: "credit", amountCents: amount },
        ],
      }),
      LedgerError,
    );
  }
});

test("is idempotent for a repeated idempotency key", async () => {
  const db = await fresh();
  const userId = "user-4";
  const cash = await ensureUserAccount(db, userId);
  const clearing = await ensurePlatformAccount(db);

  const first = await postTransaction(db, {
    type: "deposit",
    idempotencyKey: "dep-1",
    entries: [
      { accountId: clearing, direction: "debit", amountCents: 50_000 },
      { accountId: cash, direction: "credit", amountCents: 50_000 },
    ],
  });
  const second = await postTransaction(db, {
    type: "deposit",
    idempotencyKey: "dep-1",
    entries: [
      { accountId: clearing, direction: "debit", amountCents: 50_000 },
      { accountId: cash, direction: "credit", amountCents: 50_000 },
    ],
  });

  assert.equal(second.duplicate, true);
  assert.equal(second.id, first.id);
  assert.equal(await userCashBalanceCents(db, userId), 50_000);
  assert.equal((await ledgerStats(db)).transactions, 1);
});

test("concurrent posts with the same key only post once", async () => {
  const db = await fresh();
  const userId = "user-5";
  const cash = await ensureUserAccount(db, userId);
  const clearing = await ensurePlatformAccount(db);

  const post = () =>
    postTransaction(db, {
      type: "deposit",
      idempotencyKey: "race-key",
      entries: [
        { accountId: clearing, direction: "debit", amountCents: 10_000 },
        { accountId: cash, direction: "credit", amountCents: 10_000 },
      ],
    });

  const results = await Promise.all([post(), post(), post()]);
  const duplicates = results.filter((r) => r.duplicate).length;
  assert.equal(duplicates, 2);
  assert.equal(new Set(results.map((r) => r.id)).size, 1);
  assert.equal(await userCashBalanceCents(db, userId), 10_000);
  assert.equal((await ledgerStats(db)).transactions, 1);
});

test("enforces sufficient funds", () => {
  assert.throws(() => assertSufficientFunds(100, 150), LedgerError);
  assert.doesNotThrow(() => assertSufficientFunds(100, 100));
  assert.throws(() => assertSufficientFunds(100, 0), LedgerError);
});

test("reversal posts a compensating transaction and stays idempotent", async () => {
  const db = await fresh();
  const userId = "user-reverse";
  const cash = await ensureUserAccount(db, userId);
  const clearing = await ensurePlatformAccount(db);

  const original = await postTransaction(db, {
    type: "deposit",
    idempotencyKey: "reverse-source",
    entries: [
      { accountId: clearing, direction: "debit", amountCents: 75_000 },
      { accountId: cash, direction: "credit", amountCents: 75_000 },
    ],
  });
  assert.equal(await userCashBalanceCents(db, userId), 75_000);

  const reversal = await reverseTransaction(db, {
    transactionId: original.id,
    reason: "duplicate demo credit",
    actorId: "staff-1",
  });
  assert.equal(reversal.duplicate, false);
  assert.notEqual(reversal.id, original.id);
  // Balances return to zero, original history is untouched.
  assert.equal(await userCashBalanceCents(db, userId), 0);
  assert.equal((await ledgerStats(db)).imbalanceCents, 0);
  assert.equal((await ledgerStats(db)).transactions, 2);

  const again = await reverseTransaction(db, {
    transactionId: original.id,
    reason: "duplicate demo credit",
    actorId: "staff-1",
  });
  assert.equal(again.duplicate, true);
  assert.equal(again.id, reversal.id);
  assert.equal(await userCashBalanceCents(db, userId), 0);
  assert.equal((await ledgerStats(db)).transactions, 2);
});
