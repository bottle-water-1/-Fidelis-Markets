import crypto from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { loanApplications, loanRepayments, users, userProfiles } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";
import { ensurePlatformAccount, ensureUserAccount, postTransaction } from "@/lib/ledger";

export type LoanApp = {
  id: string;
  userId: string;
  amountCents: number;
  durationMonths: number;
  facilityType: string;
  monthlyIncomeCents: number;
  purpose: string;
  status: string;
  decisionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  userEmail?: string;
  displayName?: string;
};

function mapLoan(row: typeof loanApplications.$inferSelect): LoanApp {
  return {
    id: row.id,
    userId: row.userId,
    amountCents: Number(row.amountCents),
    durationMonths: row.durationMonths,
    facilityType: row.facilityType,
    monthlyIncomeCents: Number(row.monthlyIncomeCents),
    purpose: row.purpose,
    status: row.status,
    decisionReason: row.decisionReason,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

export async function createLoanApplication(db: Db, input: {
  userId: string; amountCents: number; durationMonths: number; facilityType: string; monthlyIncomeCents: number; purpose: string;
}) {
  const id = crypto.randomUUID();
  await db.insert(loanApplications).values({
    id,
    userId: input.userId,
    amountCents: input.amountCents,
    durationMonths: input.durationMonths,
    facilityType: input.facilityType,
    monthlyIncomeCents: input.monthlyIncomeCents,
    purpose: input.purpose,
    status: "pending",
  });
  return id;
}

export async function listUserLoans(exec: Executor, userId: string): Promise<LoanApp[]> {
  const rows = await exec.select().from(loanApplications).where(eq(loanApplications.userId, userId)).orderBy(desc(loanApplications.createdAt));
  return rows.map(mapLoan);
}

export async function listLoanQueue(exec: Executor, status?: string): Promise<LoanApp[]> {
  let q = exec
    .select({ loan: loanApplications, email: users.email, displayName: userProfiles.displayName })
    .from(loanApplications)
    .leftJoin(users, eq(users.id, loanApplications.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, loanApplications.userId))
    .$dynamic();
  if (status && status !== "all") q = q.where(eq(loanApplications.status, status));
  const rows = await q.orderBy(desc(loanApplications.createdAt)).limit(100);
  return rows.map((r) => ({ ...mapLoan(r.loan), userEmail: r.email ?? undefined, displayName: r.displayName ?? r.email ?? undefined }));
}

/** Disburses an approved loan into the client's cash account and builds a repayment schedule. */
export async function disburseLoan(
  db: Db,
  input: { id: string; actorId: string; interestRatePct?: number; notes?: string },
) {
  const [row] = await db.select().from(loanApplications).where(eq(loanApplications.id, input.id)).limit(1);
  if (!row) throw new Error("Loan application not found.");
  if (row.status !== "approved") throw new Error("Only approved loans can be disbursed.");
  const principal = Number(row.amountCents);
  const rate = input.interestRatePct ?? (Number(row.interestRatePct) || 12);
  const totalInterest = Math.round(principal * (rate / 100) * (row.durationMonths / 12));
  const total = principal + totalInterest;
  const monthly = Math.floor(total / row.durationMonths);
  const remainder = total - monthly * row.durationMonths;
  const principalMonthly = Math.floor(principal / row.durationMonths);

  await db.transaction(async (tx) => {
    const cash = await ensureUserAccount(tx as unknown as Executor, row.userId, "cash");
    const clearing = await ensurePlatformAccount(tx as unknown as Executor, "clearing");
    const posting = await postTransaction(tx as unknown as Executor, {
      type: "loan_disbursement",
      idempotencyKey: `loan:disburse:${row.id}`,
      reference: `LOAN-${row.id.slice(0, 8).toUpperCase()}`,
      memo: "Demo loan disbursement",
      createdBy: input.actorId,
      entries: [
        { accountId: clearing, direction: "debit", amountCents: principal },
        { accountId: cash, direction: "credit", amountCents: principal },
      ],
    });
    const now = new Date();
    for (let i = 1; i <= row.durationMonths; i += 1) {
      const due = new Date(now);
      due.setMonth(due.getMonth() + i);
      await tx.insert(loanRepayments).values({
        id: crypto.randomUUID(),
        loanId: row.id,
        dueAt: due,
        amountCents: monthly + (i === row.durationMonths ? remainder : 0),
        principalCents: principalMonthly,
        interestCents: monthly - principalMonthly,
        status: "scheduled",
      });
    }
    await tx
      .update(loanApplications)
      .set({
        status: "disbursed",
        disbursedAt: now,
        ledgerTransactionId: posting.id,
        interestRatePct: String(rate),
        underwritingNotes: input.notes ?? row.underwritingNotes ?? "",
      })
      .where(eq(loanApplications.id, row.id));
  });
  return { ok: true };
}

export async function listLoanRepayments(exec: Executor, loanId: string) {
  const rows = await exec
    .select()
    .from(loanRepayments)
    .where(eq(loanRepayments.loanId, loanId))
    .orderBy(loanRepayments.dueAt);
  return rows.map((r) => ({
    id: r.id,
    loanId: r.loanId,
    dueAt: r.dueAt.toISOString(),
    amountCents: Number(r.amountCents),
    principalCents: Number(r.principalCents),
    interestCents: Number(r.interestCents),
    status: r.status,
    paidAt: r.paidAt?.toISOString() ?? null,
  }));
}

export async function payLoanRepayment(db: Db, input: { repaymentId: string; userId: string }) {
  const [row] = await db
    .select({ repayment: loanRepayments, loan: loanApplications })
    .from(loanRepayments)
    .innerJoin(loanApplications, eq(loanApplications.id, loanRepayments.loanId))
    .where(eq(loanRepayments.id, input.repaymentId))
    .limit(1);
  if (!row || row.loan.userId !== input.userId) throw new Error("Repayment not found.");
  if (row.repayment.status !== "scheduled" && row.repayment.status !== "overdue") {
    throw new Error("This repayment has already been settled.");
  }

  await db.transaction(async (tx) => {
    const cash = await ensureUserAccount(tx as unknown as Executor, input.userId, "cash");
    const clearing = await ensurePlatformAccount(tx as unknown as Executor, "clearing");
    const amount = Number(row.repayment.amountCents);
    const posting = await postTransaction(tx as unknown as Executor, {
      type: "loan_repayment",
      idempotencyKey: `loan:repay:${row.repayment.id}`,
      reference: `LOAN-REPAY-${row.repayment.id.slice(0, 8).toUpperCase()}`,
      memo: "Demo loan repayment",
      createdBy: input.userId,
      entries: [
        { accountId: cash, direction: "debit", amountCents: amount },
        { accountId: clearing, direction: "credit", amountCents: amount },
      ],
    });
    await tx
      .update(loanRepayments)
      .set({ status: "paid", paidAt: new Date(), ledgerTransactionId: posting.id })
      .where(eq(loanRepayments.id, row.repayment.id));
    const [remaining] = await queryRows<{ count: number }>(
      tx as unknown as Executor,
      sql`select count(*)::int as count from loan_repayments where loan_id = ${row.loan.id} and status <> 'paid'`,
    );
    if (Number(remaining?.count ?? 0) === 0) {
      await tx
        .update(loanApplications)
        .set({ status: "repaid" })
        .where(eq(loanApplications.id, row.loan.id));
    }
  });
  return { ok: true };
}

export async function loanPortfolioStats(exec: Executor) {
  const rows = await queryRows<{
    disbursed: number;
    principal: string | number;
    outstanding: string | number;
  }>(exec, sql`
    select
      count(*) filter (where status in ('disbursed','repaid'))::int as disbursed,
      coalesce(sum(amount_cents) filter (where status in ('disbursed','repaid')), 0) as principal,
      coalesce((select sum(amount_cents) from loan_repayments where status <> 'paid'), 0) as outstanding
    from loan_applications
  `);
  const row = rows[0];
  return {
    disbursedLoans: Number(row?.disbursed ?? 0),
    principalCents: Number(row?.principal ?? 0),
    outstandingCents: Number(row?.outstanding ?? 0),
  };
}

export async function reviewLoan(db: Db, input: { id: string; reviewerId: string; decision: "approved" | "rejected"; reason?: string | null }) {
  const [row] = await db.select().from(loanApplications).where(eq(loanApplications.id, input.id)).limit(1);
  if (!row) throw new Error("Loan application not found.");
  if (row.status !== "pending") throw new Error("Loan application has already been reviewed.");
  if (input.decision === "rejected" && !input.reason?.trim()) throw new Error("A reason is required to reject.");
  await db.update(loanApplications).set({
    status: input.decision,
    decisionReason: input.reason?.trim() || null,
    reviewedBy: input.reviewerId,
    reviewedAt: new Date(),
  }).where(eq(loanApplications.id, input.id));
}
