import crypto from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { demoTrades, userControls } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

/**
 * Per-client demo controls. These values deliberately describe notices and
 * gates inside the demonstration portal only; they are not payment, execution,
 * custody or entitlement records.
 */
export type UserControls = {
  userId: string;
  upgradeSignal: boolean;
  upgradePlan: boolean;
  signalStrength: number;
  tradesRequiredForWithdrawal: number;
  withdrawalCodeRequired: boolean;
  withdrawalCodeIssuedAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type UserControlsUpdate = {
  upgradeSignal?: boolean;
  upgradePlan?: boolean;
  signalStrength?: number;
  tradesRequiredForWithdrawal?: number;
  /** A 6-digit code replaces the stored code; "" clears the requirement. */
  withdrawalCode?: string | null;
};

export type UserControlGateCode =
  | "upgrade_signal_required"
  | "upgrade_plan_required"
  | "withdrawal_trades_required"
  | "withdrawal_code_required"
  | "withdrawal_code_invalid";

export class UserControlGateError extends Error {
  code: UserControlGateCode;
  constructor(code: UserControlGateCode, message: string) {
    super(message);
    this.name = "UserControlGateError";
    this.code = code;
  }
}

const iso = (value: Date | null | undefined) => (value ? new Date(value).toISOString() : null);

function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code.trim()).digest("hex");
}

function defaults(userId: string): UserControls {
  return {
    userId,
    upgradeSignal: false,
    upgradePlan: false,
    signalStrength: 0,
    tradesRequiredForWithdrawal: 0,
    withdrawalCodeRequired: false,
    withdrawalCodeIssuedAt: null,
    updatedAt: null,
    updatedBy: null,
  };
}

function map(row: {
  userId: string;
  upgradeSignal: boolean;
  upgradePlan: boolean;
  signalStrength: number;
  tradesRequiredForWithdrawal: number;
  withdrawalCodeHash: string | null;
  withdrawalCodeIssuedAt: Date | null;
  updatedAt: Date;
  updatedBy: string | null;
}): UserControls {
  return {
    userId: row.userId,
    upgradeSignal: Boolean(row.upgradeSignal),
    upgradePlan: Boolean(row.upgradePlan),
    signalStrength: Number(row.signalStrength),
    tradesRequiredForWithdrawal: Number(row.tradesRequiredForWithdrawal),
    withdrawalCodeRequired: Boolean(row.withdrawalCodeHash),
    withdrawalCodeIssuedAt: iso(row.withdrawalCodeIssuedAt),
    updatedAt: iso(row.updatedAt),
    updatedBy: row.updatedBy,
  };
}

/** Safe read: the withdrawal code hash is never part of the returned shape. */
export async function getUserControls(exec: Executor, userId: string): Promise<UserControls> {
  const rows = await exec.select().from(userControls).where(eq(userControls.userId, userId)).limit(1);
  return rows[0] ? map(rows[0]) : defaults(userId);
}

export async function updateUserControls(
  db: Db,
  userId: string,
  input: UserControlsUpdate,
  staffId: string,
): Promise<UserControls> {
  const rows = await db
    .select()
    .from(userControls)
    .where(eq(userControls.userId, userId))
    .limit(1);
  const current = rows[0];

  const codeProvided = input.withdrawalCode !== undefined;
  const code = input.withdrawalCode?.trim() ?? "";
  const now = new Date();
  const values = {
    userId,
    upgradeSignal: input.upgradeSignal ?? current?.upgradeSignal ?? false,
    upgradePlan: input.upgradePlan ?? current?.upgradePlan ?? false,
    signalStrength: input.signalStrength ?? current?.signalStrength ?? 0,
    tradesRequiredForWithdrawal:
      input.tradesRequiredForWithdrawal ?? current?.tradesRequiredForWithdrawal ?? 0,
    withdrawalCodeHash: codeProvided
      ? code
        ? hashCode(code)
        : null
      : (current?.withdrawalCodeHash ?? null),
    withdrawalCodeIssuedAt: codeProvided
      ? code
        ? now
        : null
      : (current?.withdrawalCodeIssuedAt ?? null),
    updatedAt: now,
    updatedBy: staffId,
  };

  await db
    .insert(userControls)
    .values(values)
    .onConflictDoUpdate({
      target: userControls.userId,
      set: {
        upgradeSignal: values.upgradeSignal,
        upgradePlan: values.upgradePlan,
        signalStrength: values.signalStrength,
        tradesRequiredForWithdrawal: values.tradesRequiredForWithdrawal,
        withdrawalCodeHash: values.withdrawalCodeHash,
        withdrawalCodeIssuedAt: values.withdrawalCodeIssuedAt,
        updatedAt: values.updatedAt,
        updatedBy: values.updatedBy,
      },
    });

  return getUserControls(db, userId);
}

export async function verifyWithdrawalCode(
  exec: Executor,
  userId: string,
  code: string,
): Promise<boolean> {
  const rows = await exec
    .select({ hash: userControls.withdrawalCodeHash })
    .from(userControls)
    .where(eq(userControls.userId, userId))
    .limit(1);
  const stored = rows[0]?.hash;
  if (!stored) return false;
  const expected = Buffer.from(stored, "hex");
  const actual = Buffer.from(hashCode(code), "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export async function completedDemoTradeCount(exec: Executor, userId: string): Promise<number> {
  const rows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(demoTrades)
    .where(and(eq(demoTrades.userId, userId), ne(demoTrades.status, "open")));
  return Number(rows[0]?.count ?? 0);
}

export function assertTradingAllowed(controls: UserControls) {
  if (controls.upgradeSignal) {
    throw new UserControlGateError(
      "upgrade_signal_required",
      "Demo control active: upgrade signal required. Trading is paused in this demonstration.",
    );
  }
}

export function assertWithdrawalAllowed(controls: UserControls) {
  if (controls.upgradePlan) {
    throw new UserControlGateError(
      "upgrade_plan_required",
      "Demo control active: upgrade plan required. Withdrawals are paused in this demonstration.",
    );
  }
}

export function assertWithdrawalTradesAllowed(controls: UserControls, completed: number) {
  const required = controls.tradesRequiredForWithdrawal;
  if (required > 0 && completed < required) {
    throw new UserControlGateError(
      "withdrawal_trades_required",
      `Complete ${required} demo trades before requesting a withdrawal (${completed} completed).`,
    );
  }
}

export async function assertWithdrawalCodeAllowed(
  exec: Executor,
  controls: UserControls,
  code: string | undefined,
) {
  if (!controls.withdrawalCodeRequired) return;
  if (!code) {
    throw new UserControlGateError(
      "withdrawal_code_required",
      "Enter the demo withdrawal code issued by your administrator.",
    );
  }
  if (!(await verifyWithdrawalCode(exec, controls.userId, code))) {
    throw new UserControlGateError(
      "withdrawal_code_invalid",
      "That demo withdrawal code is not valid.",
    );
  }
}
