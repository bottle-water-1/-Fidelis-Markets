import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { hashPassword } from "@/lib/auth/password";
import { createUser } from "@/lib/users";
import { createStaff } from "@/lib/staff";
import { ensureUserAccount, ledgerStats, userCashBalanceCents, accountBalanceCents } from "@/lib/ledger";
import {
  createLoanApplication,
  disburseLoan,
  listLoanQueue,
  listLoanRepayments,
  listUserLoans,
  loanPortfolioStats,
  payLoanRepayment,
  reviewLoan,
} from "@/lib/loans";
import {
  accrueReferralCommission,
  attributeReferral,
  findReferrerByCode,
  getReferralSummary,
  referralTier,
} from "@/lib/referrals";
import {
  addTicketMessage,
  createSupportTicket,
  deleteTicket,
  deleteTicketMessage,
  getTicketWithMessages,
  listUserTickets,
  markTicketRead,
} from "@/lib/support";
import { getCmsPage, listPublishedFaqs, upsertCmsPage, upsertFaq } from "@/lib/cms";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

async function seedClient(db: TestDatabase["db"], email: string) {
  return createUser(db, {
    firstName: "Phase",
    lastName: "Three",
    email,
    passwordHash: await hashPassword("Password123!"),
  });
}

async function seedReviewer(db: TestDatabase["db"], email: string) {
  return createStaff(db, {
    email,
    name: "Loan Reviewer",
    role: "finance",
    passwordHash: await hashPassword("Admin123!Demo"),
  });
}

test("loan workflow approves, disburses, schedules and records repayments", async () => {
  const db = await fresh();
  const user = await seedClient(db, "loan-flow@example.com");
  const reviewer = await seedReviewer(db, "loan-reviewer@example.com");

  const loanId = await createLoanApplication(db, {
    userId: user.id,
    amountCents: 1_200_000,
    durationMonths: 12,
    facilityType: "personal",
    monthlyIncomeCents: 500_000,
    purpose: "Consolidating existing demo obligations and testing the lending workflow.",
  });
  assert.equal((await listUserLoans(db, user.id))[0].status, "pending");
  assert.equal((await listLoanQueue(db, "pending")).length, 1);

  await reviewLoan(db, { id: loanId, reviewerId: reviewer.id, decision: "approved" });
  await disburseLoan(db, { id: loanId, actorId: reviewer.id, interestRatePct: 12 });

  assert.equal(await userCashBalanceCents(db, user.id), 1_200_000);
  const schedule = await listLoanRepayments(db, loanId);
  assert.equal(schedule.length, 12);
  assert.ok(schedule.every((row) => row.amountCents > 0));
  assert.equal((await loanPortfolioStats(db)).disbursedLoans, 1);

  await payLoanRepayment(db, { repaymentId: schedule[0].id, userId: user.id });
  const afterPayment = await payLoanRepayment(db, { repaymentId: schedule[0].id, userId: user.id }).catch(() => null);
  assert.equal(afterPayment, null);
  assert.equal((await listLoanRepayments(db, loanId)).filter((row) => row.status === "paid").length, 1);
  assert.equal((await ledgerStats(db)).imbalanceCents, 0);
});

test("loan rejection requires a reason and cannot be repeated", async () => {
  const db = await fresh();
  const user = await seedClient(db, "loan-reject@example.com");
  const reviewer = await seedReviewer(db, "loan-reject-reviewer@example.com");
  const loanId = await createLoanApplication(db, {
    userId: user.id,
    amountCents: 500_000,
    durationMonths: 6,
    facilityType: "business",
    monthlyIncomeCents: 300_000,
    purpose: "Demo business expansion for the phase three test suite.",
  });

  await assert.rejects(reviewLoan(db, { id: loanId, reviewerId: reviewer.id, decision: "rejected" }));
  await reviewLoan(db, { id: loanId, reviewerId: reviewer.id, decision: "rejected", reason: "Insufficient documented income" });
  await assert.rejects(reviewLoan(db, { id: loanId, reviewerId: reviewer.id, decision: "approved" }));
});

test("referral attribution pays an idempotent tier commission into bonus", async () => {
  const db = await fresh();
  const referrer = await seedClient(db, "referrer@example.com");
  const referee = await seedClient(db, "referee@example.com");
  assert.equal(referralTier(0).name, "Starter");
  assert.equal(referralTier(100).rate, 15);

  const referralId = await attributeReferral(db, referrer.id, referee.id);
  assert.ok(referralId);
  assert.equal(await attributeReferral(db, referrer.id, referee.id), referralId);
  assert.equal(await attributeReferral(db, referee.id, referee.id), null);
  assert.equal(await findReferrerByCode(db, "unknown-code"), null);

  const commission = await accrueReferralCommission(db, {
    refereeId: referee.id,
    eventType: "plan_subscription",
    qualifyingCents: 10_000,
    reference: "sub-123",
  });
  assert.deepEqual(commission, { amountCents: 500, tier: "Starter", rate: 5 });

  await accrueReferralCommission(db, {
    refereeId: referee.id,
    eventType: "plan_subscription",
    qualifyingCents: 10_000,
    reference: "sub-123",
  });
  const bonus = await ensureUserAccount(db, referrer.id, "bonus");
  assert.equal(await accountBalanceCents(db, bonus), 500);

  const summary = await getReferralSummary(db, referrer.id);
  assert.equal(summary.totalReferrals, 1);
  assert.equal(summary.totalEarningsCents, 500);
  assert.equal(summary.tier, "Starter");
  assert.equal((await ledgerStats(db)).imbalanceCents, 0);
});

test("support tickets keep threaded messages scoped to the ticket", async () => {
  const db = await fresh();
  const user = await seedClient(db, "support@example.com");
  const ticketId = await createSupportTicket(db, {
    userId: user.id,
    name: "Test User",
    email: user.email,
    subject: "Deposit question",
    message: "Where can I see my demo deposit reference?",
  });

  assert.equal((await listUserTickets(db, user.id)).length, 1);
  await addTicketMessage(db, {
    ticketId,
    authorType: "staff",
    authorId: "staff-1",
    body: "It appears on the deposit page after you create a request.",
    status: "pending",
  });
  const detail = await getTicketWithMessages(db, ticketId);
  assert.equal(detail?.messages.length, 2);
  assert.equal(detail?.messages[1].authorType, "staff");
});

test("support tickets can be read, pruned and deleted", async () => {
  const db = await fresh();
  const user = await seedClient(db, "support-actions@example.com");
  const ticketId = await createSupportTicket(db, {
    userId: user.id,
    name: "Test User",
    email: user.email,
    subject: "Account question",
    message: "I need help with my account.",
  });

  const readAt = await markTicketRead(db, ticketId);
  assert.ok(readAt);
  assert.equal((await getTicketWithMessages(db, ticketId))?.ticket.readAt?.toISOString(), readAt.toISOString());
  assert.equal(await markTicketRead(db, ticketId, false), null);

  await addTicketMessage(db, {
    ticketId,
    authorType: "staff",
    authorId: "staff-1",
    body: "Internal note",
    internal: true,
  });
  const detail = await getTicketWithMessages(db, ticketId);
  const note = detail?.messages.find((item) => item.internal);
  assert.ok(note);
  assert.equal(note?.authorType, "staff");
  assert.equal(await deleteTicketMessage(db, ticketId, note!.id), note!.id);
  assert.equal((await getTicketWithMessages(db, ticketId))?.messages.length, 1);

  assert.ok(await deleteTicket(db, ticketId));
  assert.equal(await getTicketWithMessages(db, ticketId), null);
});

test("CMS pages and FAQs publish only flagged content", async () => {
  const db = await fresh();
  await upsertCmsPage(db, {
    slug: "about",
    title: "About Fidelis Markets",
    content: "A simulated trading and investment sandbox.",
    published: true,
  });
  await upsertFaq(db, {
    id: "faq-1",
    question: "Is this real money?",
    answer: "No. All balances are simulated.",
    category: "safety",
    sortOrder: 1,
    published: true,
  });
  await upsertFaq(db, {
    id: "faq-2",
    question: "Draft question",
    answer: "Draft answer",
    category: "safety",
    sortOrder: 2,
    published: false,
  });

  assert.equal((await getCmsPage(db, "about"))?.title, "About Fidelis Markets");
  const published = await listPublishedFaqs(db);
  assert.equal(published.length, 1);
  assert.equal(published[0].id, "faq-1");
});
