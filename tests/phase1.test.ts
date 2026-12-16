import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { hashPassword } from "@/lib/auth/password";
import { createUser } from "@/lib/users";
import { createStaff } from "@/lib/staff";
import { ensurePlatformAccount, ensureUserAccount, postTransaction, userCashBalanceCents } from "@/lib/ledger";
import { submitKycApplication, reviewKycApplication, getKycApplication, KycError } from "@/lib/kyc";
import { createDepositRequest, reviewDepositRequest, DepositError } from "@/lib/deposits";
import {
  createWithdrawalRequest,
  verifyWithdrawalCode,
  reviewWithdrawalRequest,
  cancelWithdrawalRequest,
  cancelWithdrawalByStaff,
  WithdrawalError,
} from "@/lib/withdrawals";
import { createInternalTransfer, TransferError } from "@/lib/transfers";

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
  const passwordHash = await hashPassword("Password123!");
  const user = await createUser(db, {
    firstName: "Test",
    lastName: "User",
    email,
    passwordHash,
    country: "Nigeria",
  });
  if (initialCents > 0) {
    const cash = await ensureUserAccount(db, user.id, "cash");
    const clearing = await ensurePlatformAccount(db, "clearing");
    await postTransaction(db, {
      type: "demo_credit",
      idempotencyKey: `test:credit:${user.id}`,
      reference: "TEST-CREDIT",
      memo: "Test funding",
      entries: [
        { accountId: clearing, direction: "debit", amountCents: initialCents },
        { accountId: cash, direction: "credit", amountCents: initialCents },
      ],
    });
  }
  return user;
}

async function seedStaffReviewer(db: TestDatabase["db"], email: string, role: "compliance" | "finance" | "super_admin" = "super_admin") {
  const passwordHash = await hashPassword("Admin123!Demo");
  return createStaff(db, { email, name: "Reviewer", role, passwordHash });
}

const baseData = {
  firstName: "Ada",
  lastName: "Okonkwo",
  email: "ada@example.com",
  phone: "+1555000000",
  dob: "1995-01-01",
  addressLine1: "1 Main St",
  addressLine2: null as string | null,
  city: "Lagos",
  state: "Lagos",
  country: "Nigeria",
  nationality: "Nigerian",
  documentType: "passport" as const,
  socialHandle: null as string | null,
};

// ----- KYC -----------------------------------------------------------------
test("KYC: submits, approves, and blocks duplicate submit while approved", async () => {
  const db = await fresh();
  const user = await seedClient(db, "kyc1@example.com");
  const app = await submitKycApplication(db, {
    userId: user.id,
    data: baseData,
    documents: [
      {
        kind: "passport",
        side: "single",
        storageKey: "kyc/x/doc.jpg",
        fileName: "doc.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1000,
      },
    ],
  });
  assert.equal(app.status, "submitted");

  const reviewer = await seedStaffReviewer(db, "staff-review@example.com", "compliance");
  const approved = await reviewKycApplication(db, {
    applicationId: app.id,
    decision: "approved",
    reviewerId: reviewer.id,
  });
  assert.equal(approved.status, "approved");

  await assert.rejects(
    submitKycApplication(db, {
      userId: user.id,
      data: baseData,
      documents: [
        {
          kind: "passport",
          side: "single",
          storageKey: "kyc/x/doc2.jpg",
          fileName: "doc2.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 1000,
        },
      ],
    }),
    (err: unknown) => err instanceof KycError && err.code === "already_approved",
  );
});

test("KYC: rejects then allows resubmission on same application", async () => {
  const db = await fresh();
  const user = await seedClient(db, "kyc2@example.com");
  const reviewer = await seedStaffReviewer(db, "staff-review2@example.com", "compliance");
  const app = await submitKycApplication(db, {
    userId: user.id,
    data: baseData,
    documents: [
      {
        kind: "passport",
        side: "single",
        storageKey: "kyc/x/a.jpg",
        fileName: "a.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1000,
      },
    ],
  });
  const rejected = await reviewKycApplication(db, {
    applicationId: app.id,
    decision: "rejected",
    reason: "Unclear",
    reviewerId: reviewer.id,
  });
  assert.equal(rejected.status, "rejected");

  const resub = await submitKycApplication(db, {
    userId: user.id,
    data: { ...baseData, city: "Abuja" },
    documents: [
      {
        kind: "passport",
        side: "single",
        storageKey: "kyc/x/b.jpg",
        fileName: "b.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1000,
      },
    ],
  });
  assert.equal(resub.id, app.id);
  assert.equal(resub.status, "submitted");
  assert.ok(resub.resubmissionCount >= 1);
  assert.equal((await getKycApplication(db, app.id))?.city, "Abuja");
});

test("KYC: rejection requires a reason", async () => {
  const db = await fresh();
  const user = await seedClient(db, "kyc3@example.com");
  const reviewer = await seedStaffReviewer(db, "staff-review3@example.com", "compliance");
  const app = await submitKycApplication(db, {
    userId: user.id,
    data: baseData,
    documents: [
      {
        kind: "passport",
        side: "single",
        storageKey: "kyc/x/c.jpg",
        fileName: "c.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1000,
      },
    ],
  });
  await assert.rejects(
    reviewKycApplication(db, { applicationId: app.id, decision: "rejected", reviewerId: reviewer.id }),
    KycError,
  );
});

// ----- Deposits ------------------------------------------------------------
test("Deposit: credits only on approval and cannot be double-reviewed", async () => {
  const db = await fresh();
  const user = await seedClient(db, "dep1@example.com");
  const reviewer = await seedStaffReviewer(db, "fin1@example.com", "finance");
  const req = await createDepositRequest(db, { userId: user.id, method: "usdt_trc20", amountCents: 50_000 });
  assert.equal(await userCashBalanceCents(db, user.id), 0);

  const approved = await reviewDepositRequest(db, { requestId: req.id, reviewerId: reviewer.id, decision: "approved" });
  assert.equal(approved.status, "approved");
  assert.equal(await userCashBalanceCents(db, user.id), 50_000);

  await assert.rejects(
    reviewDepositRequest(db, { requestId: req.id, reviewerId: reviewer.id, decision: "approved" }),
    DepositError,
  );
  assert.equal(await userCashBalanceCents(db, user.id), 50_000);
});

test("Deposit: rejection does not credit balance", async () => {
  const db = await fresh();
  const user = await seedClient(db, "dep2@example.com");
  const reviewer = await seedStaffReviewer(db, "fin2@example.com", "finance");
  const req = await createDepositRequest(db, { userId: user.id, method: "usdt_trc20", amountCents: 25_000 });
  const rejected = await reviewDepositRequest(db, {
    requestId: req.id,
    reviewerId: reviewer.id,
    decision: "rejected",
    reason: "No proof",
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(await userCashBalanceCents(db, user.id), 0);
});

// ----- Withdrawals ---------------------------------------------------------
test("Withdrawal: hold, verify, approve settles payout", async () => {
  const db = await fresh();
  const user = await seedClient(db, "w1@example.com", 100_000);
  const reviewer = await seedStaffReviewer(db, "finw1@example.com", "finance");
  const { request, verificationCode } = await createWithdrawalRequest(db, {
    userId: user.id,
    method: "usdt_trc20",
    amountCents: 40_000,
    destination: "USDT TRC20 TTestWithdraw111111",
  });
  assert.equal(request.status, "awaiting_code");
  assert.equal(await userCashBalanceCents(db, user.id), 60_000); // held

  const verified = await verifyWithdrawalCode(db, { requestId: request.id, userId: user.id, code: verificationCode });
  assert.equal(verified.status, "pending");

  const approved = await reviewWithdrawalRequest(db, { requestId: request.id, reviewerId: reviewer.id, decision: "approved" });
  assert.equal(approved.status, "approved");
  assert.equal(await userCashBalanceCents(db, user.id), 60_000);
});

test("Withdrawal: rejection after verification refunds hold", async () => {
  const db = await fresh();
  const user = await seedClient(db, "w2@example.com", 80_000);
  const reviewer = await seedStaffReviewer(db, "finw2@example.com", "finance");
  const { request, verificationCode } = await createWithdrawalRequest(db, {
    userId: user.id,
    method: "usdt_trc20",
    amountCents: 30_000,
    destination: "0xabc123wallet",
  });
  await verifyWithdrawalCode(db, { requestId: request.id, userId: user.id, code: verificationCode });
  const rejected = await reviewWithdrawalRequest(db, {
    requestId: request.id,
    reviewerId: reviewer.id,
    decision: "rejected",
    reason: "Bad destination",
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(await userCashBalanceCents(db, user.id), 80_000);
});

test("Withdrawal: client cancel while awaiting code refunds hold", async () => {
  const db = await fresh();
  const user = await seedClient(db, "w3@example.com", 70_000);
  const { request } = await createWithdrawalRequest(db, {
    userId: user.id,
    method: "usdt_trc20",
    amountCents: 20_000,
    destination: "USDT TRC20 TTestCancel222222",
  });
  assert.equal(await userCashBalanceCents(db, user.id), 50_000);
  const cancelled = await cancelWithdrawalRequest(db, request.id, user.id);
  assert.equal(cancelled.status, "cancelled");
  assert.equal(await userCashBalanceCents(db, user.id), 70_000);
});

test("Withdrawal: client cancel after verification refunds hold", async () => {
  const db = await fresh();
  const user = await seedClient(db, "w3b@example.com", 70_000);
  const { request, verificationCode } = await createWithdrawalRequest(db, {
    userId: user.id,
    method: "usdt_trc20",
    amountCents: 20_000,
    destination: "USDT TRC20 TTestCancel333333",
  });
  await verifyWithdrawalCode(db, { requestId: request.id, userId: user.id, code: verificationCode });
  const cancelled = await cancelWithdrawalRequest(db, request.id, user.id);
  assert.equal(cancelled.status, "cancelled");
  assert.equal(await userCashBalanceCents(db, user.id), 70_000);
});

test("Withdrawal: staff cancel before code issuance refunds hold", async () => {
  const db = await fresh();
  const user = await seedClient(db, "w3c@example.com", 70_000);
  const reviewer = await seedStaffReviewer(db, "finw3c@example.com", "finance");
  const { request } = await createWithdrawalRequest(db, {
    userId: user.id,
    method: "bitcoin",
    amountCents: 25_000,
    destination: "bc1qexampledestination",
  });
  assert.equal(await userCashBalanceCents(db, user.id), 45_000);
  const cancelled = await cancelWithdrawalByStaff(db, {
    requestId: request.id,
    reviewerId: reviewer.id,
    reason: "Requested by client support",
  });
  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.decisionReason, "Requested by client support");
  assert.equal(await userCashBalanceCents(db, user.id), 70_000);
});

test("Withdrawal: insufficient funds is rejected", async () => {
  const db = await fresh();
  const user = await seedClient(db, "w4@example.com", 10_000);
  await assert.rejects(
    createWithdrawalRequest(db, { userId: user.id, method: "usdt_trc20", amountCents: 50_000, destination: "USDT TRC20 TTestInsufficient" }),
    WithdrawalError,
  );
});

// ----- Transfers -----------------------------------------------------------
test("Transfer: settles immediately between users", async () => {
  const db = await fresh();
  const a = await seedClient(db, "ta@example.com", 100_000);
  const b = await seedClient(db, "tb@example.com", 10_000);
  const tr = await createInternalTransfer(db, { fromUserId: a.id, recipient: "tb@example.com", amountCents: 30_000, note: "hi" });
  assert.equal(tr.status, "completed");
  assert.equal(await userCashBalanceCents(db, a.id), 70_000);
  assert.equal(await userCashBalanceCents(db, b.id), 40_000);
});

test("Transfer: rejects self transfer and insufficient funds", async () => {
  const db = await fresh();
  const a = await seedClient(db, "tc@example.com", 10_000);
  await assert.rejects(
    createInternalTransfer(db, { fromUserId: a.id, recipient: "tc@example.com", amountCents: 5_000 }),
    TransferError,
  );
  await seedClient(db, "td@example.com", 0);
  await assert.rejects(
    createInternalTransfer(db, { fromUserId: a.id, recipient: "td@example.com", amountCents: 50_000 }),
    TransferError,
  );
});
