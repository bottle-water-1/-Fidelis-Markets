import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { hashPassword } from "@/lib/auth/password";
import { placeAdminDemoTrade } from "@/lib/demo-trading";
import {
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";
import { createStaff } from "@/lib/staff";
import { createUser } from "@/lib/users";
import {
  UserControlGateError,
  assertTradingAllowed,
  assertWithdrawalAllowed,
  assertWithdrawalCodeAllowed,
  assertWithdrawalTradesAllowed,
  completedDemoTradeCount,
  getUserControls,
  updateUserControls,
  verifyWithdrawalCode,
} from "@/lib/user-controls";
import { userControlsUpdateSchema } from "@/lib/validation-extended";

let conn: TestDatabase | null = null;

afterEach(async () => {
  await conn?.close();
  conn = null;
});

async function seedActors() {
  conn = await freshDatabase();
  const staff = await createStaff(conn.db, {
    email: "controls-admin@fidelismarkets.demo",
    name: "Controls Admin",
    role: "super_admin",
    passwordHash: await hashPassword("Admin123!Demo"),
  });
  const user = await createUser(conn.db, {
    firstName: "Control",
    lastName: "Subject",
    email: "controls-subject@fidelismarkets.demo",
    passwordHash: await hashPassword("Password123!"),
  });
  const cash = await ensureUserAccount(conn.db, user.id, "cash");
  const clearing = await ensurePlatformAccount(conn.db, "clearing");
  await postTransaction(conn.db, {
    type: "test_credit",
    idempotencyKey: `user-controls:${user.id}`,
    entries: [
      { accountId: clearing, direction: "debit", amountCents: 1_000_000 },
      { accountId: cash, direction: "credit", amountCents: 1_000_000 },
    ],
  });
  return { db: conn.db, staff, user };
}

function gateCode(error: unknown): string | null {
  return error instanceof UserControlGateError ? error.code : null;
}

test("user controls default safely and never expose the withdrawal code hash", async () => {
  const { db, staff, user } = await seedActors();

  const defaults = await getUserControls(db, user.id);
  assert.deepEqual(defaults, {
    userId: user.id,
    upgradeSignal: false,
    upgradePlan: false,
    signalStrength: 0,
    tradesRequiredForWithdrawal: 0,
    withdrawalCodeRequired: false,
    withdrawalCodeIssuedAt: null,
    updatedAt: null,
    updatedBy: null,
  });

  const updated = await updateUserControls(
    db,
    user.id,
    {
      upgradeSignal: true,
      upgradePlan: true,
      signalStrength: 65,
      tradesRequiredForWithdrawal: 2,
      withdrawalCode: "123456",
    },
    staff.id,
  );

  assert.equal(updated.upgradeSignal, true);
  assert.equal(updated.upgradePlan, true);
  assert.equal(updated.signalStrength, 65);
  assert.equal(updated.tradesRequiredForWithdrawal, 2);
  assert.equal(updated.withdrawalCodeRequired, true);
  assert.equal(typeof updated.withdrawalCodeIssuedAt, "string");
  assert.equal(updated.updatedBy, staff.id);
  assert.equal("withdrawalCodeHash" in updated, false);
  assert.equal(JSON.stringify(updated).includes("123456"), false);

  const reloaded = await getUserControls(db, user.id);
  assert.deepEqual(reloaded, updated);
});

test("demo gates, trade counting and admin codes behave as documented", async () => {
  const { db, staff, user } = await seedActors();
  const controls = await updateUserControls(
    db,
    user.id,
    {
      upgradeSignal: true,
      upgradePlan: true,
      tradesRequiredForWithdrawal: 1,
      withdrawalCode: "654321",
    },
    staff.id,
  );

  assert.throws(() => assertTradingAllowed(controls), (error) => gateCode(error) === "upgrade_signal_required");
  assert.throws(() => assertWithdrawalAllowed(controls), (error) => gateCode(error) === "upgrade_plan_required");
  assert.throws(
    () => assertWithdrawalTradesAllowed(controls, 0),
    (error) => gateCode(error) === "withdrawal_trades_required",
  );
  assert.doesNotThrow(() => assertWithdrawalTradesAllowed(controls, 1));

  await assert.rejects(
    () => assertWithdrawalCodeAllowed(db, controls, undefined),
    (error) => gateCode(error) === "withdrawal_code_required",
  );
  await assert.rejects(
    () => assertWithdrawalCodeAllowed(db, controls, "000000"),
    (error) => gateCode(error) === "withdrawal_code_invalid",
  );
  await assert.doesNotThrow(() => assertWithdrawalCodeAllowed(db, controls, "654321"));
  assert.equal(await verifyWithdrawalCode(db, user.id, "654321"), true);
  assert.equal(await verifyWithdrawalCode(db, user.id, "654322"), false);

  const balanceBefore = await userCashBalanceCents(db, user.id);
  const trade = await placeAdminDemoTrade(db, {
    userId: user.id,
    symbol: "BTC",
    direction: "buy",
    amountCents: 10_000,
    leverage: 1,
    durationSeconds: 60,
    outcome: "win",
  });
  assert.equal(trade.status, "won");
  assert.equal(trade.profitCents, 8_500);
  assert.equal(await userCashBalanceCents(db, user.id), balanceBefore + 8_500);
  assert.equal(await completedDemoTradeCount(db, user.id), 1);

  const cleared = await updateUserControls(db, user.id, { withdrawalCode: "" }, staff.id);
  assert.equal(cleared.withdrawalCodeRequired, false);
  assert.equal(await verifyWithdrawalCode(db, user.id, "654321"), false);
  await assert.doesNotThrow(() => assertWithdrawalCodeAllowed(db, cleared, undefined));
});

test("control input schemas enforce ranges and six-digit codes", () => {
  assert.equal(userControlsUpdateSchema.safeParse({ signalStrength: 100 }).success, true);
  assert.equal(userControlsUpdateSchema.safeParse({ signalStrength: 101 }).success, false);
  assert.equal(userControlsUpdateSchema.safeParse({ tradesRequiredForWithdrawal: 1000 }).success, true);
  assert.equal(userControlsUpdateSchema.safeParse({ tradesRequiredForWithdrawal: 1001 }).success, false);
  assert.equal(userControlsUpdateSchema.safeParse({ withdrawalCode: "123456" }).success, true);
  assert.equal(userControlsUpdateSchema.safeParse({ withdrawalCode: "12a456" }).success, false);
  assert.equal(userControlsUpdateSchema.safeParse({ withdrawalCode: "" }).success, true);
});
