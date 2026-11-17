import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { accounts, approvalRequests } from "@/db/schema";
import type { Db } from "@/lib/db";
import { setSetting } from "@/lib/db";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { reviewDepositRequest } from "@/lib/deposits";
import { decideApproval, SecurityError } from "@/lib/hardening";
import { disburseLoan, reviewLoan } from "@/lib/loans";
import {
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  reverseTransaction,
  userCashBalanceCents,
  type LedgerEntryInput,
} from "@/lib/ledger";
import { notify } from "@/lib/notifications";
import { processPlanPayout } from "@/lib/plans";
import { can, type Permission } from "@/lib/rbac";
import { createStaff, findStaffByEmail } from "@/lib/staff";
import { setUserStatus } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { approvalDecisionSchema } from "@/lib/validation-extended";
import { reviewWithdrawalRequest } from "@/lib/withdrawals";

export const runtime = "nodejs";

const reviewPayloadSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(500).optional().default(""),
});

const loanPayloadSchema = z.object({
  decision: z.enum(["approved", "rejected"]).optional().default("approved"),
  reason: z.string().max(500).optional().default(""),
  mode: z.enum(["review", "disburse"]).optional().default("review"),
  interestRatePct: z.number().finite().min(0).max(100).optional(),
  notes: z.string().max(2000).optional(),
});

const ledgerPayloadSchema = z.object({
  userId: z.string().trim().min(1).optional(),
  direction: z.enum(["debit", "credit"]).optional(),
  amountCents: z.number().int().positive().optional(),
  reason: z.string().trim().min(1).max(500).optional().default(""),
  idempotencyKey: z.string().trim().min(6).max(120).optional(),
  reference: z.string().trim().max(120).optional(),
  mode: z.literal("reverse").optional(),
  transactionId: z.string().trim().min(1).optional(),
  entries: z
    .array(
      z.object({
        accountId: z.string().trim().min(1),
        direction: z.enum(["debit", "credit"]),
        amountCents: z.number().int().positive(),
        currency: z.string().trim().max(10).optional(),
      }),
    )
    .min(2)
    .max(20)
    .optional(),
});

const statusPayloadSchema = z.object({
  userId: z.string().trim().min(1),
  status: z.enum(["pending_verification", "active", "restricted", "suspended", "closed"]),
});

const staffPayloadSchema = z.object({
  mode: z.literal("create_staff"),
  email: z.string().trim().min(3).max(254),
  name: z.string().trim().min(2).max(80),
  role: z.enum([
    "super_admin",
    "compliance",
    "finance",
    "support",
    "marketing",
    "trading_risk",
    "auditor",
  ]),
  /** Pre-hashed by the maker; no plaintext password is ever stored. */
  passwordHash: z.string().min(20),
});

const settingPayloadSchema = z.object({
  mode: z.literal("platform_status"),
  status: z.enum(["operational", "degraded", "maintenance"]),
});

function checkerPermission(kind: string, targetType: string): Permission {
  switch (kind) {
    case "withdrawal.approve":
      return "withdrawals.review";
    case "deposit.approve":
      return "deposits.review";
    case "loan.disburse":
      return "loans.review";
    case "plan.payout":
      return "plans.manage";
    case "user.status":
      if (targetType === "staff") return "staff.manage";
      if (targetType === "setting") return "settings.manage";
      return "users.write";
    case "ledger.adjust":
    default:
      return "ledger.adjust";
  }
}

type Apply = (tx: Db) => Promise<void>;

function buildApply(
  request: typeof approvalRequests.$inferSelect,
  checkerId: string,
): Apply | undefined {
  const invalid = () => new SecurityError("invalid_state", "This approval request has invalid payload data.");

  switch (request.kind) {
    case "withdrawal.approve": {
      const payload = reviewPayloadSchema.safeParse(request.payload);
      if (!payload.success) throw invalid();
      return async (tx) => {
        await reviewWithdrawalRequest(tx, {
          requestId: request.targetId,
          reviewerId: checkerId,
          decision: payload.data.decision,
          reason: payload.data.reason || null,
        });
      };
    }
    case "deposit.approve": {
      const payload = reviewPayloadSchema.safeParse(request.payload);
      if (!payload.success) throw invalid();
      return async (tx) => {
        await reviewDepositRequest(tx, {
          requestId: request.targetId,
          reviewerId: checkerId,
          decision: payload.data.decision,
          reason: payload.data.reason || null,
        });
      };
    }
    case "loan.disburse": {
      const payload = loanPayloadSchema.safeParse(request.payload);
      if (!payload.success) throw invalid();
      return async (tx) => {
        if (payload.data.mode === "review") {
          await reviewLoan(tx, {
            id: request.targetId,
            reviewerId: checkerId,
            decision: payload.data.decision,
            reason: payload.data.reason || null,
          });
          return;
        }
        await disburseLoan(tx, {
          id: request.targetId,
          actorId: checkerId,
          interestRatePct: payload.data.interestRatePct,
          notes: payload.data.notes,
        });
      };
    }
    case "plan.payout":
      return async (tx) => {
        await processPlanPayout(tx, request.targetId, checkerId);
      };
    case "ledger.adjust": {
      const payload = ledgerPayloadSchema.safeParse(request.payload);
      if (!payload.success) throw invalid();
      const data = payload.data;
      if (data.mode === "reverse") {
        if (!data.transactionId) throw invalid();
        const transactionId = data.transactionId;
        return async (tx) => {
          await reverseTransaction(tx, {
            transactionId,
            reason: data.reason || "Approved ledger reversal",
            actorId: checkerId,
          });
        };
      }
      const { userId, direction, amountCents, entries: suppliedEntries } = data;
      if (!suppliedEntries && (!userId || !direction || !amountCents)) throw invalid();

      return async (tx) => {
        let entries: LedgerEntryInput[];
        if (suppliedEntries) {
          const ids = suppliedEntries.map((entry) => entry.accountId);
          const found = await tx
            .select({ id: accounts.id })
            .from(accounts)
            .where(inArray(accounts.id, ids));
          if (found.length !== new Set(ids).size) {
            throw new SecurityError("invalid_state", "Approval references an unknown ledger account.");
          }
          entries = suppliedEntries.map((entry) => ({
            accountId: entry.accountId,
            direction: entry.direction,
            amountCents: entry.amountCents,
            ...(entry.currency ? { currency: entry.currency } : {}),
          }));
        } else {
          const cash = await ensureUserAccount(tx, userId!, "cash");
          const clearing = await ensurePlatformAccount(tx, "clearing");
          entries =
            direction === "credit"
              ? [
                  { accountId: clearing, direction: "debit", amountCents: amountCents! },
                  { accountId: cash, direction: "credit", amountCents: amountCents! },
                ]
              : [
                  { accountId: cash, direction: "debit", amountCents: amountCents! },
                  { accountId: clearing, direction: "credit", amountCents: amountCents! },
                ];
        }

        const beforeCents = userId ? await userCashBalanceCents(tx, userId) : null;
        const result = await postTransaction(tx, {
          type: "admin_adjustment",
          idempotencyKey: data.idempotencyKey ?? `adj-approval:${request.id}`,
          reference: data.reference ?? `ADJ-${request.id.slice(0, 8).toUpperCase()}`,
          memo: data.reason || null,
          createdBy: checkerId,
          entries,
        });
        if (userId) {
          const afterCents = await userCashBalanceCents(tx, userId);
          await notify(tx, {
            userId,
            type: "security",
            title: "Account balance adjusted",
            body: "An administrator applied an approved ledger adjustment to your account.",
          });
          await recordAudit(tx, {
            actorType: "staff",
            actorId: checkerId,
            action: "admin.ledger_adjusted",
            targetType: "user",
            targetId: userId,
            before: { balanceCents: beforeCents },
            after: {
              balanceCents: afterCents,
              amountCents: amountCents ?? null,
              direction: direction ?? null,
              reference: data.reference ?? null,
              transactionId: result.id,
              duplicate: result.duplicate,
            },
          });
        }
      };
    }
    case "user.status": {
      if (request.targetType === "staff") {
        const payload = staffPayloadSchema.safeParse(request.payload);
        if (!payload.success) throw invalid();
        return async (tx) => {
          const existing = await findStaffByEmail(tx, payload.data.email);
          if (existing) throw new SecurityError("invalid_state", "A staff account with this email already exists.");
          await createStaff(tx, {
            email: payload.data.email,
            name: payload.data.name,
            role: payload.data.role,
            passwordHash: payload.data.passwordHash,
          });
        };
      }
      if (request.targetType === "setting") {
        const payload = settingPayloadSchema.safeParse(request.payload);
        if (!payload.success) throw invalid();
        return async (tx) => {
          await setSetting(tx, "platform_status", payload.data.status);
        };
      }
      const payload = statusPayloadSchema.safeParse(request.payload);
      if (!payload.success) throw invalid();
      return async (tx) => {
        await setUserStatus(tx, payload.data.userId, payload.data.status);
      };
    }
    default:
      // Informational approvals have no executable mutation; they can still be decided.
      return undefined;
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  // Any authenticated staff member may reach the route; the approval kind decides
  // which specific permission is required to act as checker.
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const { id } = await context.params;

  try {
    const rows = await db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.id, id))
      .limit(1);
    const approval = rows[0];
    if (!approval) throw new SecurityError("not_found", "Approval request not found.");
    if (approval.status !== "pending") {
      throw new SecurityError("not_found", "Approval request is no longer pending.");
    }

    const permission = checkerPermission(approval.kind, approval.targetType);
    if (!can(staff.role, permission)) {
      return NextResponse.json({ error: "You do not have permission to check this request." }, { status: 403 });
    }

    const stepUp = await enforceStepUp(db, staff.id);
    if (stepUp) return stepUp;

    const parsed = await parseJson(request, approvalDecisionSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const apply = buildApply(approval, staff.id);
    await decideApproval(db, {
      id,
      checkerId: staff.id,
      checkerRole: staff.role,
      permission,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
      apply: apply
        ? async (tx) => {
            try {
              await apply(tx);
            } catch (error) {
              await recordAudit(tx, {
                actorType: "staff",
                actorId: staff.id,
                actorEmail: staff.email,
                actorRole: staff.role,
                action: "approval.decision_failed",
                targetType: approval.targetType,
                targetId: approval.targetId,
                ip,
                after: {
                  kind: approval.kind,
                  error: error instanceof Error ? error.message : "Unknown error",
                },
              });
              throw error;
            }
          }
        : undefined,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: `approval.${parsed.data.decision}_checked`,
      targetType: approval.targetType,
      targetId: approval.targetId,
      ip,
      before: { status: "pending", makerId: approval.makerId },
      after: {
        status: parsed.data.decision,
        kind: approval.kind,
        reason: parsed.data.reason,
      },
    });

    return NextResponse.json({ ok: true, approvalId: id, decision: parsed.data.decision });
  } catch (error) {
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "approval.decision_failed",
      targetType: "approval_request",
      targetId: id,
      ip,
    });
    return apiError(error);
  }
}
