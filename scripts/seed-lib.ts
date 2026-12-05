import path from "node:path";
import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { runMigrations } from "@/db/migrate";
import {
  users,
  kycApplications,
  kycDocuments,
  depositRequests,
  withdrawalRequests,
  transfers,
  plans,
  planSubscriptions,
  planPayouts,
  copyLeaders,
  botProducts,
  faqs,
  cmsPages,
  instruments,
  signalPosts,
  supportCannedReplies,
  cmsSections,
  legalDocuments,
  notifications,
  demoAccounts,
  demoTrades,
} from "@/db/schema";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { queryRows } from "@/db/client";
import { getSetting, setSetting } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createStaff, findStaffByEmail, markStaffLogin } from "@/lib/staff";
import { createUser, findUserByEmail, markEmailVerified } from "@/lib/users";
import {
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";
import { recordAudit } from "@/lib/audit";
import { INSTRUMENTS, getQuote } from "@/lib/market";

export type SeedSummary = {
  adminEmail: string;
  adminPassword: string;
  userEmail: string;
  userPassword: string;
  usersCreated: number;
  staffCreated: number;
  transactions: number;
};

type ClientSeed = {
  firstName: string;
  lastName: string;
  country: string;
  creditCents: number;
  verified: boolean;
  status: "active" | "restricted" | "suspended";
  daysAgo: number;
};

const CLIENT_SEEDS: ClientSeed[] = [
  { firstName: "Ada", lastName: "Okonkwo", country: "Nigeria", creditCents: 1_850_000, verified: true, status: "active", daysAgo: 92 },
  { firstName: "Liam", lastName: "Chen", country: "Singapore", creditCents: 1_240_000, verified: true, status: "active", daysAgo: 88 },
  { firstName: "Sofia", lastName: "Marques", country: "Portugal", creditCents: 860_000, verified: true, status: "active", daysAgo: 84 },
  { firstName: "Noah", lastName: "Williams", country: "United States", creditCents: 2_400_000, verified: true, status: "active", daysAgo: 79 },
  { firstName: "Amara", lastName: "Nwosu", country: "Nigeria", creditCents: 420_000, verified: false, status: "active", daysAgo: 75 },
  { firstName: "Kenji", lastName: "Tanaka", country: "Japan", creditCents: 1_100_000, verified: true, status: "restricted", daysAgo: 71 },
  { firstName: "Elena", lastName: "Petrova", country: "Bulgaria", creditCents: 760_000, verified: true, status: "active", daysAgo: 66 },
  { firstName: "Marcus", lastName: "Reed", country: "United Kingdom", creditCents: 3_200_000, verified: true, status: "active", daysAgo: 61 },
  { firstName: "Fatima", lastName: "Al-Sayed", country: "United Arab Emirates", creditCents: 1_540_000, verified: true, status: "active", daysAgo: 57 },
  { firstName: "Diego", lastName: "Alvarez", country: "Mexico", creditCents: 250_000, verified: false, status: "active", daysAgo: 52 },
  { firstName: "Priya", lastName: "Sharma", country: "India", creditCents: 930_000, verified: true, status: "active", daysAgo: 48 },
  { firstName: "Tomas", lastName: "Novak", country: "Czechia", creditCents: 610_000, verified: true, status: "suspended", daysAgo: 44 },
  { firstName: "Grace", lastName: "Mwangi", country: "Kenya", creditCents: 180_000, verified: false, status: "active", daysAgo: 39 },
  { firstName: "Lucas", lastName: "Silva", country: "Brazil", creditCents: 1_320_000, verified: true, status: "active", daysAgo: 35 },
  { firstName: "Hannah", lastName: "Fischer", country: "Germany", creditCents: 2_050_000, verified: true, status: "active", daysAgo: 30 },
  { firstName: "Omar", lastName: "Haddad", country: "Jordan", creditCents: 340_000, verified: true, status: "active", daysAgo: 26 },
  { firstName: "Yuki", lastName: "Nakamura", country: "Japan", creditCents: 720_000, verified: true, status: "active", daysAgo: 22 },
  { firstName: "Chloe", lastName: "Dubois", country: "France", creditCents: 1_460_000, verified: true, status: "active", daysAgo: 18 },
  { firstName: "Samuel", lastName: "Okafor", country: "Nigeria", creditCents: 96_000, verified: false, status: "active", daysAgo: 14 },
  { firstName: "Isabella", lastName: "Rossi", country: "Italy", creditCents: 880_000, verified: true, status: "active", daysAgo: 11 },
  { firstName: "David", lastName: "Kim", country: "South Korea", creditCents: 2_780_000, verified: true, status: "active", daysAgo: 9 },
  { firstName: "Aisha", lastName: "Bello", country: "Ghana", creditCents: 430_000, verified: true, status: "restricted", daysAgo: 6 },
  { firstName: "Viktor", lastName: "Hansen", country: "Norway", creditCents: 1_050_000, verified: true, status: "active", daysAgo: 4 },
  { firstName: "Maya", lastName: "Patel", country: "India", creditCents: 275_000, verified: false, status: "active", daysAgo: 2 },
  { firstName: "Ethan", lastName: "Brooks", country: "Canada", creditCents: 1_900_000, verified: true, status: "active", daysAgo: 1 },
];

const STAFF_SEEDS = [
  { email: "admin@fidelismarkets.demo", name: "Fidelis Admin", role: "super_admin" as const },
];

function daysAgo(days: number, hourOffset = 9) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hourOffset, 0, 0, 0);
  return date;
}

function reference(prefix: string, id: string, suffix: string) {
  return `${prefix}-${id.slice(0, 6).toUpperCase()}-${suffix}`;
}

export async function seedDatabase(db: Db): Promise<SeedSummary> {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@fidelismarkets.demo").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin123!Demo";
  const userEmail = (process.env.SEED_USER_EMAIL ?? "godswill@fidelismarkets.demo").toLowerCase();
  const userPassword = process.env.SEED_USER_PASSWORD ?? "Password123!";

  await setSetting(db, "demo_mode", process.env.DEMO_MODE === "false" ? "false" : "true");
  await setSetting(db, "brand_name", "Fidelis Markets");
  if (!(await getSetting(db, "platform_status"))) {
    await setSetting(db, "platform_status", "operational");
  }
  // Feature policies, all editable from Admin → Settings.
  await setSetting(db, "dual_control_enabled", "false");
  await setSetting(db, "step_up_required", "false");
  await setSetting(db, "require_staff_totp", "false");
  await setSetting(db, "admin_ip_allowlist", "");
  await setSetting(db, "maintenance_mode", "false");
  for (const feature of ["withdrawals", "plans", "loans", "trading", "copy", "bots"]) {
    await setSetting(db, `kyc_required_for_${feature}`, "true");
  }
  await setSetting(db, "referral_tiers", JSON.stringify([
    { name: "Starter", min: 0, rate: 5 },
    { name: "Bronze", min: 10, rate: 7 },
    { name: "Silver", min: 25, rate: 10 },
    { name: "Gold", min: 50, rate: 12 },
    { name: "Elite", min: 100, rate: 15 },
  ]));

  // ----- Staff -------------------------------------------------------------
  let staffCreated = 0;
  const adminPasswordHash = await hashPassword(adminPassword);
  let superAdminId: string | null = null;

  for (const [index, seed] of STAFF_SEEDS.entries()) {
    const existing = await findStaffByEmail(db, seed.email);
    let staffId = existing?.id;
    if (!existing) {
      const created = await createStaff(db, {
        email: seed.email,
        name: seed.name,
        role: seed.role,
        passwordHash: adminPasswordHash,
      });
      staffId = created.id;
      staffCreated += 1;
    }
    if (staffId) {
      superAdminId = staffId;
      await markStaffLogin(db, staffId);
      // Stagger "last sign-in" so the security console looks lived-in.
      const lastLogin = daysAgo(index, 8 + index);
      await db.execute(sql`update staff_users set last_login_at = ${lastLogin} where id = ${staffId}`);
    }
  }

  // Single-admin mode: reassign seeded review references and remove any other demo staff.
  if (superAdminId) {
    await db.execute(sql`update kyc_applications set reviewer_id = ${superAdminId} where reviewer_id is not null and reviewer_id <> ${superAdminId}`);
    await db.execute(sql`update deposit_requests set reviewed_by = ${superAdminId} where reviewed_by is not null and reviewed_by <> ${superAdminId}`);
    await db.execute(sql`update withdrawal_requests set reviewed_by = ${superAdminId} where reviewed_by is not null and reviewed_by <> ${superAdminId}`);
    const extraStaff = await queryRows<{ id: string }>(
      db,
      sql`select id from staff_users where id <> ${superAdminId}`,
    );
    for (const s of extraStaff) {
      await db.execute(
        sql`delete from sessions where audience = 'admin' and user_id = ${s.id}`,
      );
    }
    await db.execute(sql`delete from staff_users where id <> ${superAdminId}`);
  }

  // ----- Clients -----------------------------------------------------------
  let usersCreated = 0;
  let transactions = 0;
  const clearing = await ensurePlatformAccount(db, "clearing");
  const payouts = await ensurePlatformAccount(db, "payouts");
  const fees = await ensurePlatformAccount(db, "fees");

  async function ensureClient(
    seed: {
      firstName: string;
      lastName: string;
      email: string;
      country: string;
      verified: boolean;
      status: "active" | "restricted" | "suspended";
      daysAgo: number;
    },
    passwordHash: string,
  ) {
    let user = await findUserByEmail(db, seed.email);
    const created = daysAgo(seed.daysAgo, 10);
    let isNew = false;
    if (!user) {
      user = await createUser(db, {
        firstName: seed.firstName,
        lastName: seed.lastName,
        email: seed.email,
        passwordHash,
        country: seed.country,
      });
      usersCreated += 1;
      isNew = true;
    }

    await db
      .update(users)
      .set({ createdAt: created, status: seed.status })
      .where(eq(users.id, user.id));

    if (seed.verified) {
      await markEmailVerified(db, user.id);
    } else {
      await db.update(users).set({ emailVerifiedAt: null }).where(eq(users.id, user.id));
    }

    if (isNew) {
      await recordAudit(db, {
        actorType: "system",
        action: "seed.user_created",
        targetType: "user",
        targetId: user.id,
        after: { email: user.email, status: seed.status, verified: seed.verified },
        createdAt: created,
      });
    }

    return user;
  }

  const primaryHash = await hashPassword(userPassword);
  const primary = await ensureClient(
    {
      firstName: "Godswill",
      lastName: "Patrick",
      email: userEmail,
      country: "Nigeria",
      verified: true,
      status: "active",
      daysAgo: 120,
    },
    primaryHash,
  );

  const sampleHash = await hashPassword("Password123!");
  const clients: { id: string; email: string; credit: number; index: number; daysAgo: number }[] = [];

  for (const [index, sample] of CLIENT_SEEDS.entries()) {
    const email = `${sample.firstName}.${sample.lastName}`.toLowerCase().replace(/[^a-z.]/g, "") +
      "@fidelismarkets.demo";
    const user = await ensureClient({ ...sample, email }, sampleHash);
    clients.push({
      id: user.id,
      email: user.email,
      credit: sample.creditCents,
      index,
      daysAgo: sample.daysAgo,
    });
  }

  // ----- Ledger history ----------------------------------------------------
  type Posting = {
    type: string;
    amount: number;
    counterAccount: string;
    memo: string;
    at: Date;
    suffix: string;
  };

  /**
   * Posts a balanced two-entry transaction between the client cash account and
   * a platform account. Positive amounts move funds into client cash, negative
   * amounts move funds out.
   */
  async function post(
    userId: string,
    cashAccountId: string,
    posting: Posting,
  ): Promise<number> {
    const key = `seed:${posting.suffix}:${userId}`;
    const magnitude = Math.abs(posting.amount);
    const inbound = posting.amount > 0;
    const result = await postTransaction(db, {
      type: posting.type,
      entries: [
        {
          accountId: inbound ? posting.counterAccount : cashAccountId,
          direction: "debit",
          amountCents: magnitude,
        },
        {
          accountId: inbound ? cashAccountId : posting.counterAccount,
          direction: "credit",
          amountCents: magnitude,
        },
      ],
      idempotencyKey: key,
      reference: reference(posting.suffix.toUpperCase(), userId, posting.type),
      memo: posting.memo,
      createdBy: "system",
      createdAt: posting.at,
    });
    if (!result.duplicate) transactions += 1;
    return result.duplicate ? 0 : posting.amount;
  }

  async function fund(userId: string, credit: number, at: Date) {
    const cash = await ensureUserAccount(db, userId, "cash");
    const result = await postTransaction(db, {
      type: "demo_credit",
      entries: [
        { accountId: clearing, direction: "debit", amountCents: credit },
        { accountId: cash, direction: "credit", amountCents: credit },
      ],
      idempotencyKey: `seed:demo-credit:${userId}`,
      reference: reference("DEMO", userId, "CREDIT"),
      memo: "Opening balance credited by seed script",
      createdBy: "system",
      createdAt: at,
    });
    if (!result.duplicate) transactions += 1;
    return cash;
  }

  async function runHistory(
    userId: string,
    cash: string,
    credit: number,
    index: number,
    startDaysAgo: number,
  ) {
    let balance = credit;
    const base = daysAgo(startDaysAgo);

    if (index % 3 === 0 && balance > 200_000) {
      balance += await post(userId, cash, {
        type: "deposit",
        amount: 200_000,
        counterAccount: clearing,
        memo: "Crypto deposit settled",
        at: new Date(base.getTime() + 2 * 86_400_000),
        suffix: "deposit",
      });
    }

    if (index % 4 === 0 && balance > 95_000) {
      balance += await post(userId, cash, {
        type: "withdrawal",
        amount: -75_000,
        counterAccount: payouts,
        memo: "Withdrawal paid out",
        at: new Date(base.getTime() + 4 * 86_400_000),
        suffix: "withdrawal",
      });
    }

    if (index % 2 === 0 && balance > 40_000) {
      balance += await post(userId, cash, {
        type: "trade_close",
        amount: 34_000,
        counterAccount: clearing,
        memo: "Closed BTC/USD long — profit",
        at: new Date(base.getTime() + 6 * 86_400_000),
        suffix: "trade-win",
      });
    }

    if (index % 5 === 0 && balance > 20_000) {
      balance += await post(userId, cash, {
        type: "trade_close",
        amount: -12_500,
        counterAccount: clearing,
        memo: "Closed EUR/USD short — loss",
        at: new Date(base.getTime() + 7 * 86_400_000),
        suffix: "trade-loss",
      });
    }

    if (index % 6 === 0) {
      const amount = Math.min(500_000, Math.floor(balance * 0.3));
      if (amount >= 50_000) {
        const lockedAccount = await ensureUserAccount(db, userId, "locked");
        const investment = await postTransaction(db, {
          type: "plan_investment",
          entries: [
            { accountId: cash, direction: "debit", amountCents: amount },
            { accountId: lockedAccount, direction: "credit", amountCents: amount },
          ],
          idempotencyKey: `seed:plan-investment:${userId}`,
          reference: reference("PLAN", userId, "INVEST"),
          memo: "Allocated to Crypto Growth plan",
          createdBy: "system",
          createdAt: new Date(base.getTime() + 9 * 86_400_000),
        });
        balance -= amount;
        if (!investment.duplicate) transactions += 1;

        const payoutAmount = Math.min(65_000, amount);
        const payout = await postTransaction(db, {
          type: "plan_payout",
          entries: [
            { accountId: lockedAccount, direction: "debit", amountCents: payoutAmount },
            { accountId: cash, direction: "credit", amountCents: payoutAmount },
          ],
          idempotencyKey: `seed:plan-payout:${userId}`,
          reference: reference("PLAN", userId, "PAYOUT"),
          memo: "Plan profit payout",
          createdBy: "system",
          createdAt: new Date(base.getTime() + 12 * 86_400_000),
        });
        balance += payoutAmount;
        if (!payout.duplicate) transactions += 1;
      }
    }

    // Platform fee on the earlier withdrawal.
    if (index % 4 === 0 && balance > 5_000) {
      const fee = await postTransaction(db, {
        type: "fee",
        entries: [
          { accountId: cash, direction: "debit", amountCents: 2_500 },
          { accountId: fees, direction: "credit", amountCents: 2_500 },
        ],
        idempotencyKey: `seed:fee:${userId}`,
        reference: reference("FEE", userId, "WITHDRAWAL"),
        memo: "Withdrawal processing fee",
        createdBy: "system",
        createdAt: new Date(base.getTime() + 5 * 86_400_000),
      });
      balance -= 2_500;
      if (!fee.duplicate) transactions += 1;
    }

    return balance;
  }

  // Primary account gets a rich history regardless of index maths.
  const primaryCash = await fund(primary.id, 2_500_000, daysAgo(118));
  await runHistory(primary.id, primaryCash, 2_500_000, 0, 118);

  for (const client of clients) {
    const cash = await fund(client.id, client.credit, daysAgo(client.daysAgo));
    await runHistory(client.id, cash, client.credit, client.index + 1, client.daysAgo);
  }

  // ----- Phase 1 demo states (KYC, deposits, withdrawals, transfers) -------
  async function seedPhase1() {
    const adminStaff = await findStaffByEmail(db, adminEmail);
    const reviewerId = adminStaff?.id ?? null;
    const financeId = reviewerId;
    const ada = clients[0];
    const liam = clients[1];
    const sofia = clients[2];
    const noah = clients[3];
    const amara = clients[4];
    const kenji = clients[5];
    const marcus = clients[7];
    if (!ada || !liam || !sofia || !noah || !amara || !kenji || !marcus) return;

    async function exists(table: "kyc_applications" | "deposit_requests" | "withdrawal_requests" | "transfers", id: string) {
      const rows = await queryRows<{ id: string }>(db, sql.raw(`select id from ${table} where id = '${id}' limit 1`));
      return rows.length > 0;
    }

    // KYC: approved (primary), submitted (Ada), in_review (Liam), rejected (Amara)
    const kycSeeds = [
      {
        id: "11111111-1111-4111-8111-111111111101",
        userId: primary.id,
        status: "approved",
        firstName: "Godswill",
        lastName: "Patrick",
        email: primary.email,
        country: "Nigeria",
        nationality: "Nigerian",
        docType: "passport",
        reviewerId,
        reason: null as string | null,
        submittedDays: 40,
        decidedDays: 38,
      },
      {
        id: "11111111-1111-4111-8111-111111111102",
        userId: ada.id,
        status: "submitted",
        firstName: "Ada",
        lastName: "Okonkwo",
        email: ada.email,
        country: "Nigeria",
        nationality: "Nigerian",
        docType: "national_id",
        reviewerId: null,
        reason: null,
        submittedDays: 2,
        decidedDays: null as number | null,
      },
      {
        id: "11111111-1111-4111-8111-111111111103",
        userId: liam.id,
        status: "in_review",
        firstName: "Liam",
        lastName: "Chen",
        email: liam.email,
        country: "Singapore",
        nationality: "Singaporean",
        docType: "drivers_license",
        reviewerId,
        reason: null,
        submittedDays: 5,
        decidedDays: null,
      },
      {
        id: "11111111-1111-4111-8111-111111111104",
        userId: amara.id,
        status: "rejected",
        firstName: "Amara",
        lastName: "Nwosu",
        email: amara.email,
        country: "Nigeria",
        nationality: "Nigerian",
        docType: "national_id",
        reviewerId,
        reason: "Back of document is unreadable. Please resubmit clearer images.",
        submittedDays: 10,
        decidedDays: 8,
      },
    ];

    for (const k of kycSeeds) {
      const appExists = await exists("kyc_applications", k.id);
      const submittedAt = daysAgo(k.submittedDays, 10);
      const reviewedAt = k.decidedDays == null ? null : daysAgo(k.decidedDays, 14);
      if (!appExists) {
        await db.insert(kycApplications).values({
          id: k.id,
          userId: k.userId,
          status: k.status,
          firstName: k.firstName,
          lastName: k.lastName,
          email: k.email,
          phone: "+15550000000",
          dob: "1994-06-15",
          addressLine1: "12 Market Street",
          addressLine2: null,
          city: "Lagos",
          state: "Lagos",
          country: k.country,
          nationality: k.nationality,
          documentType: k.docType,
          socialHandle: null,
          submittedAt,
          decidedAt: reviewedAt,
          reviewerId: k.reviewerId,
          decisionReason: k.reason,
          resubmissionCount: k.status === "rejected" ? 1 : 0,
          createdAt: daysAgo(k.submittedDays + 1, 9),
          updatedAt: reviewedAt ?? submittedAt,
        });
      }
      const docSides = k.docType === "passport" ? ["single"] : ["front", "back"];
      for (const [i, side] of docSides.entries()) {
        const docId = `22222222-2222-4222-8222-${k.id.slice(-11)}${i}`;
        const docExists = await queryRows<{ id: string }>(db, sql.raw(`select id from kyc_documents where id = '${docId}' limit 1`));
        if (docExists.length > 0) continue;
        await db.insert(kycDocuments).values({
          id: docId,
          applicationId: k.id,
          userId: k.userId,
          kind: k.docType,
          side,
          storageKey: null, // metadata-only seed row (no uploaded blob in demo env)
          fileName: `${k.docType}-${side}.jpg`,
          mimeType: "image/jpeg",
          sizeBytes: 245000 + i * 1200,
          uploadedAt: submittedAt,
        });
      }
    }

    // Deposits: pending (Ada), approved+credited (Sofia), rejected (Noah), cancelled (Kenji)
    const depSeeds = [
      { id: "33333333-3333-4333-8333-333333333301", userId: ada.id, ref: "DEP-SEED-PENDING", method: "usdt_trc20", amount: 150_000, status: "pending", note: "USDT TRC20 transfer sent, awaiting review.", proof: "deposits/seed/ada-proof.jpg", days: 1, reason: null, ledger: false },
      { id: "33333333-3333-4333-8333-333333333302", userId: sofia.id, ref: "DEP-SEED-APPROVED", method: "usdt_trc20", amount: 500_000, status: "approved", note: "USDT transfer completed.", proof: "deposits/seed/sofia-proof.jpg", days: 6, reason: "Funds confirmed on-chain.", ledger: true },
      { id: "33333333-3333-4333-8333-333333333303", userId: noah.id, ref: "DEP-SEED-REJECTED", method: "bitcoin", amount: 80_000, status: "rejected", note: null, proof: "deposits/seed/noah-proof.jpg", days: 4, reason: "Proof of payment does not match the stated amount.", ledger: false },
      { id: "33333333-3333-4333-8333-333333333304", userId: kenji.id, ref: "DEP-SEED-CANCELLED", method: "bitcoin", amount: 200_000, status: "cancelled", note: "Changed my mind.", proof: null, days: 3, reason: null, ledger: false },
    ];

    for (const d of depSeeds) {
      if (await exists("deposit_requests", d.id)) continue;
      const createdAt = daysAgo(d.days, 11);
      let ledgerTransactionId: string | null = null;
      if (d.status === "approved" && d.ledger) {
        const cash = await ensureUserAccount(db, d.userId, "cash");
        const posted = await postTransaction(db, {
          type: "deposit",
          idempotencyKey: `seed:deposit:approve:${d.id}`,
          reference: d.ref,
          memo: "Seeded approved deposit credited",
          createdBy: financeId ?? "system",
          entries: [
            { accountId: clearing, direction: "debit", amountCents: d.amount },
            { accountId: cash, direction: "credit", amountCents: d.amount },
          ],
          createdAt: daysAgo(d.days - 1, 12),
        });
        ledgerTransactionId = posted.id;
        if (!posted.duplicate) transactions += 1;
      }
      await db.insert(depositRequests).values({
        id: d.id,
        userId: d.userId,
        reference: d.ref,
        method: d.method,
        amountCents: d.amount,
        currency: "USD",
        status: d.status,
        clientNote: d.note,
        proofKey: d.proof,
        proofFileName: d.proof ? d.proof.split("/").pop()! : null,
        proofMimeType: d.proof ? "image/jpeg" : null,
        proofSizeBytes: d.proof ? 182000 : null,
        proofUploadedAt: d.proof ? createdAt : null,
        decisionReason: d.reason,
        reviewedBy: d.status === "approved" || d.status === "rejected" ? financeId : null,
        reviewedAt: d.status === "approved" || d.status === "rejected" ? daysAgo(Math.max(0, d.days - 1), 15) : null,
        ledgerTransactionId,
        createdAt,
        updatedAt: daysAgo(Math.max(0, d.days - 1), 15),
      });
    }

    // Withdrawals: awaiting_code (Ada), pending/verified (Liam), approved+settled (Sofia), rejected+refunded (Noah)
    const wdrSeeds = [
      { id: "44444444-4444-4444-8444-444444444401", userId: ada.id, ref: "WDR-SEED-AWAIT", amount: 75_000, status: "awaiting_code", dest: "USDT TRC20 TSeed...Await", days: 1, reason: null, settle: false, refund: false, verified: false },
      { id: "44444444-4444-4444-8444-444444444402", userId: liam.id, ref: "WDR-SEED-PENDING", amount: 120_000, status: "pending", dest: "USDT TRC20 TSeed...Pending", days: 3, reason: null, settle: false, refund: false, verified: true },
      { id: "44444444-4444-4444-8444-444444444403", userId: sofia.id, ref: "WDR-SEED-APPROVED", amount: 90_000, status: "approved", dest: "USDT ERC20 0xSeedApproved", days: 7, reason: "Payout processed.", settle: true, refund: false, verified: true },
      { id: "44444444-4444-4444-8444-444444444404", userId: noah.id, ref: "WDR-SEED-REJECTED", amount: 60_000, status: "rejected", dest: "Crypto 0xSeedRejected", days: 5, reason: "Destination could not be verified.", settle: false, refund: true, verified: true },
    ];

    for (const w of wdrSeeds) {
      if (await exists("withdrawal_requests", w.id)) continue;
      const createdAt = daysAgo(w.days, 10);
      const cash = await ensureUserAccount(db, w.userId, "cash");
      const locked = await ensureUserAccount(db, w.userId, "locked");
      // Place hold for every seeded withdrawal (models real flow)
      const hold = await postTransaction(db, {
        type: "withdrawal_hold",
        idempotencyKey: `seed:withdrawal:hold:${w.id}`,
        reference: w.ref,
        memo: "Seeded withdrawal hold",
        createdBy: w.userId,
        entries: [
          { accountId: cash, direction: "debit", amountCents: w.amount },
          { accountId: locked, direction: "credit", amountCents: w.amount },
        ],
        createdAt,
      });
      if (!hold.duplicate) transactions += 1;

      let settleTransactionId: string | null = null;
      if (w.settle) {
        const settle = await postTransaction(db, {
          type: "withdrawal",
          idempotencyKey: `seed:withdrawal:settle:${w.id}`,
          reference: w.ref,
          memo: "Seeded withdrawal settled",
          createdBy: financeId ?? "system",
          entries: [
            { accountId: locked, direction: "debit", amountCents: w.amount },
            { accountId: payouts, direction: "credit", amountCents: w.amount },
          ],
          createdAt: daysAgo(Math.max(0, w.days - 1), 14),
        });
        settleTransactionId = settle.id;
        if (!settle.duplicate) transactions += 1;
      }
      if (w.refund) {
        const refund = await postTransaction(db, {
          type: "withdrawal_refund",
          idempotencyKey: `seed:withdrawal:refund:${w.id}`,
          reference: w.ref,
          memo: "Seeded withdrawal refunded",
          createdBy: financeId ?? "system",
          entries: [
            { accountId: locked, direction: "debit", amountCents: w.amount },
            { accountId: cash, direction: "credit", amountCents: w.amount },
          ],
          createdAt: daysAgo(Math.max(0, w.days - 1), 14),
        });
        if (!refund.duplicate) transactions += 1;
      }

      await db.insert(withdrawalRequests).values({
        id: w.id,
        userId: w.userId,
        reference: w.ref,
        method: "crypto",
        amountCents: w.amount,
        feeCents: 0,
        netCents: w.amount,
        currency: "USD",
        status: w.status,
        destination: w.dest,
        verificationCodeHash: crypto.createHash("sha256").update("123456").digest("hex"),
        codeIssuedAt: createdAt,
        codeExpiresAt: new Date(createdAt.getTime() + 30 * 60 * 1000),
        codeVerifiedAt: w.verified ? new Date(createdAt.getTime() + 10 * 60 * 1000) : null,
        codeAttempts: 0,
        decisionReason: w.reason,
        reviewedBy: w.status === "approved" || w.status === "rejected" ? financeId : null,
        reviewedAt: w.status === "approved" || w.status === "rejected" ? daysAgo(Math.max(0, w.days - 1), 15) : null,
        holdTransactionId: hold.id,
        settleTransactionId,
        createdAt,
        updatedAt: daysAgo(Math.max(0, w.days - 1), 15),
      });
    }

    // Transfers: a couple of completed internal transfers
    const trfSeeds = [
      { id: "55555555-5555-4555-8555-555555555501", from: marcus.id, to: ada.id, ref: "TRF-SEED-001", amount: 50_000, note: "Internal transfer", days: 2 },
      { id: "55555555-5555-4555-8555-555555555502", from: sofia.id, to: liam.id, ref: "TRF-SEED-002", amount: 25_000, note: "Settlement", days: 4 },
    ];
    for (const t of trfSeeds) {
      if (await exists("transfers", t.id)) continue;
      const createdAt = daysAgo(t.days, 13);
      const fromCash = await ensureUserAccount(db, t.from, "cash");
      const toCash = await ensureUserAccount(db, t.to, "cash");
      const posted = await postTransaction(db, {
        type: "transfer",
        idempotencyKey: `seed:transfer:${t.id}`,
        reference: t.ref,
        memo: t.note,
        createdBy: t.from,
        entries: [
          { accountId: fromCash, direction: "debit", amountCents: t.amount },
          { accountId: toCash, direction: "credit", amountCents: t.amount },
        ],
        createdAt,
      });
      if (!posted.duplicate) transactions += 1;
      await db.insert(transfers).values({
        id: t.id,
        fromUserId: t.from,
        toUserId: t.to,
        reference: t.ref,
        amountCents: t.amount,
        feeCents: 0,
        note: t.note,
        status: "completed",
        ledgerTransactionId: posted.id,
        createdAt,
      });
    }
  }

  async function seedPhase234(primaryUser: { id: string }) {
    // Plans
    const planSeeds = [
      { id: "p1111111-1111-4111-8111-111111111101", category: "crypto", name: "Crypto Starter", min: 5000, max: 30000, days: 14, roi: "2.0", cadence: "end", desc: "Entry crypto plan." },
      { id: "p1111111-1111-4111-8111-111111111102", category: "crypto", name: "Crypto Growth", min: 30000, max: 150000, days: 21, roi: "3.5", cadence: "end", desc: "Growth crypto plan." },
      { id: "p1111111-1111-4111-8111-111111111103", category: "crypto", name: "Crypto Premium", min: 150000, max: 750000, days: 30, roi: "5.5", cadence: "end", desc: "Premium crypto plan." },
      { id: "p2222222-2222-4222-8222-222222222201", category: "stock", name: "Stock Starter", min: 10000, max: 50000, days: 30, roi: "1.5", cadence: "end", desc: "Starter stock plan." },
      { id: "p2222222-2222-4222-8222-222222222202", category: "stock", name: "Stock Growth", min: 50000, max: 200000, days: 45, roi: "2.5", cadence: "end", desc: "Growth stock plan." },
      { id: "p2222222-2222-4222-8222-222222222203", category: "stock", name: "Stock Elite", min: 1000000, max: 5000000, days: 90, roi: "6.0", cadence: "end", desc: "Elite stock plan." },
      { id: "p3333333-3333-4333-8333-333333333301", category: "real_estate", name: "Real Estate Starter", min: 20000, max: 100000, days: 90, roi: "1.2", cadence: "end", desc: "Starter real estate plan." },
      { id: "p3333333-3333-4333-8333-333333333302", category: "real_estate", name: "Real Estate Growth", min: 100000, max: 500000, days: 120, roi: "2.0", cadence: "end", desc: "Growth real estate plan." },
      { id: "p3333333-3333-4333-8333-333333333303", category: "real_estate", name: "Real Estate Elite", min: 2500000, max: 10000000, days: 365, roi: "5.0", cadence: "end", desc: "Elite real estate plan." },
      { id: "p1111111-1111-4111-8111-111111111104", category: "crypto", name: "Crypto Elite", min: 750000, max: 5000000, days: 45, roi: "7.0", cadence: "weekly", desc: "Elite crypto plan." },
      { id: "p2222222-2222-4222-8222-222222222204", category: "stock", name: "Stock Premium", min: 200000, max: 1000000, days: 60, roi: "4.0", cadence: "monthly", desc: "Premium stock plan." },
      { id: "p3333333-3333-4333-8333-333333333304", category: "real_estate", name: "Real Estate Premium", min: 500000, max: 2500000, days: 180, roi: "3.5", cadence: "monthly", desc: "Premium real estate plan." },
      { id: "p4444444-4444-4444-8444-444444444401", category: "other", name: "Test Beginner", min: 50000, max: 299900, days: 7, roi: "1.0", cadence: "end", desc: "Entry-level test package." },
      { id: "p4444444-4444-4444-8444-444444444402", category: "other", name: "Standard", min: 300000, max: 999900, days: 14, roi: "1.8", cadence: "end", desc: "Standard package." },
      { id: "p4444444-4444-4444-8444-444444444403", category: "other", name: "Basic", min: 1000000, max: 4999900, days: 30, roi: "2.6", cadence: "monthly", desc: "Basic package." },
      { id: "p4444444-4444-4444-8444-444444444404", category: "other", name: "Business", min: 5000000, max: 25000000, days: 60, roi: "4.5", cadence: "monthly", desc: "Business package." },
    ];
    for (const p of planSeeds) {
      const rows = await queryRows<{ id: string }>(db, sql`select id from plans where id = ${p.id} limit 1`);
      if (rows.length) continue;
      await db.insert(plans).values({ id: p.id, category: p.category, name: p.name, minAmountCents: p.min, maxAmountCents: p.max, durationDays: p.days, roiPct: p.roi, payoutCadence: p.cadence, description: p.desc, active: true, createdAt: daysAgo(30) });
    }

    // Give the primary client a lived-in portfolio with both an active plan and
    // a matured plan. Fixed IDs and idempotency keys keep repeat seeds safe.
    const cash = await ensureUserAccount(db, primaryUser.id, "cash");
    const locked = await ensureUserAccount(db, primaryUser.id, "locked");
    const clearing = await ensurePlatformAccount(db, "clearing");
    const subscriptionSeeds = [
      {
        id: "s1111111-1111-4111-8111-111111111101",
        planId: "p1111111-1111-4111-8111-111111111101",
        principalCents: 50_000,
        expectedReturnCents: 1_000,
        startedAt: daysAgo(5),
        maturesAt: new Date(daysAgo(5).getTime() + 14 * 86_400_000),
        status: "active" as const,
        payoutStatus: "scheduled" as const,
      },
      {
        id: "s1111111-1111-4111-8111-111111111102",
        planId: "p1111111-1111-4111-8111-111111111102",
        principalCents: 100_000,
        expectedReturnCents: 3_500,
        startedAt: daysAgo(40),
        maturesAt: daysAgo(19),
        status: "matured" as const,
        payoutStatus: "paid" as const,
      },
    ];

    for (const sub of subscriptionSeeds) {
      const existing = await queryRows<{ id: string }>(
        db,
        sql`select id from plan_subscriptions where id = ${sub.id} limit 1`,
      );
      if (existing.length) continue;

      const investment = await postTransaction(db, {
        type: "plan_investment",
        idempotencyKey: `seed:plan-subscription:${sub.id}`,
        reference: `PLAN-${sub.id.slice(0, 8).toUpperCase()}`,
        memo: "Portfolio allocation",
        createdBy: "system",
        createdAt: sub.startedAt,
        entries: [
          { accountId: cash, direction: "debit", amountCents: sub.principalCents },
          { accountId: locked, direction: "credit", amountCents: sub.principalCents },
        ],
      });
      if (!investment.duplicate) transactions += 1;

      let payoutLedgerId: string | null = null;
      if (sub.status === "matured") {
        const payout = await postTransaction(db, {
          type: "plan_payout",
          idempotencyKey: `seed:plan-payout:${sub.id}`,
          reference: `PLN-PAY-${sub.id.slice(0, 8).toUpperCase()}`,
          memo: "Plan payout",
          createdBy: "system",
          createdAt: sub.maturesAt,
          entries: [
            { accountId: clearing, direction: "debit", amountCents: sub.expectedReturnCents },
            { accountId: cash, direction: "credit", amountCents: sub.expectedReturnCents },
          ],
        });
        if (!payout.duplicate) transactions += 1;
        payoutLedgerId = payout.id;

        const release = await postTransaction(db, {
          type: "plan_principal_release",
          idempotencyKey: `seed:plan-principal:${sub.id}`,
          reference: `PLN-PRIN-${sub.id.slice(0, 8).toUpperCase()}`,
          memo: "Plan principal released",
          createdBy: "system",
          createdAt: sub.maturesAt,
          entries: [
            { accountId: locked, direction: "debit", amountCents: sub.principalCents },
            { accountId: cash, direction: "credit", amountCents: sub.principalCents },
          ],
        });
        if (!release.duplicate) transactions += 1;
      }

      await db.insert(planSubscriptions).values({
        id: sub.id,
        userId: primaryUser.id,
        planId: sub.planId,
        principalCents: sub.principalCents,
        expectedReturnCents: sub.expectedReturnCents,
        status: sub.status,
        startedAt: sub.startedAt,
        maturesAt: sub.maturesAt,
        closedAt: sub.status === "matured" ? sub.maturesAt : null,
        ledgerTransactionId: investment.id,
      });
      await db.insert(planPayouts).values({
        id: `sp111111-1111-4111-8111-${sub.id.slice(-12)}`,
        subscriptionId: sub.id,
        amountCents: sub.expectedReturnCents,
        status: sub.payoutStatus,
        scheduledAt: sub.maturesAt,
        paidAt: sub.status === "matured" ? sub.maturesAt : null,
        ledgerTransactionId: payoutLedgerId,
      });
    }

    // Copy leaders
    const leaders = [
      { id: "l1111111-1111-4111-8111-111111111101", name: "Apex Quant", bio: "Systematic multi-asset strategy.", strategy: "Trend + momentum", risk: "medium", min: 25000, perf: "18.4", win: 62, followers: 128 },
      { id: "l1111111-1111-4111-8111-111111111102", name: "Crypto Sentinel", bio: "Crypto-focused swing trading.", strategy: "Swing", risk: "high", min: 50000, perf: "24.9", win: 58, followers: 96 },
      { id: "l1111111-1111-4111-8111-111111111103", name: "Steady Yield", bio: "Lower-volatility diversified approach.", strategy: "Diversified", risk: "low", min: 10000, perf: "9.7", win: 71, followers: 214 },
    ];
    for (const l of leaders) {
      const rows = await queryRows<{ id: string }>(db, sql`select id from copy_leaders where id = ${l.id} limit 1`);
      if (rows.length) continue;
      await db.insert(copyLeaders).values({ id: l.id, name: l.name, bio: l.bio, strategy: l.strategy, riskLevel: l.risk, minAllocationCents: l.min, performancePct: l.perf, winRatePct: l.win, followers: l.followers, status: "approved", createdAt: daysAgo(20) });
    }

    // Bots & signals
    type ProductSeed = {
      id: string; kind: string; name: string; cat: string; desc: string; sr: number;
      daily: string; days: number; min: number; max: number; price: number; pairs: string;
      tier: string; features: string[];
    };
    const botRaw: Array<Omit<ProductSeed, "id" | "kind" | "tier" | "features"> & { tier?: string }> = [
      { name: "ForexMaster", cat: "forex", desc: "Automated forex strategy.", sr: 87, daily: "0.8", days: 30, min: 10000, max: 500000, price: 0, pairs: "EURUSD, GBPUSD, USDJPY" },
      { name: "CryptoGain", cat: "crypto", desc: "Crypto momentum bot.", sr: 82, daily: "1.2", days: 30, min: 10000, max: 1000000, price: 0, pairs: "BTC, ETH, SOL" },
      { name: "AlgoTrader", cat: "crypto", desc: "Algorithmic trading bot.", sr: 91, daily: "1.0", days: 45, min: 25000, max: 2000000, price: 0, pairs: "BTC, ETH" },
      { name: "StockTrader", cat: "stocks", desc: "US equities swing strategy.", sr: 79, daily: "0.6", days: 30, min: 20000, max: 800000, price: 0, pairs: "AAPL, MSFT, NVDA" },
      { name: "GoldRush", cat: "commodities", desc: "Gold and metals momentum bot.", sr: 83, daily: "0.7", days: 30, min: 15000, max: 600000, price: 0, pairs: "XAUUSD, PLATINUM" },
      { name: "IndexMaster", cat: "indices", desc: "Index trend follower.", sr: 76, daily: "0.5", days: 45, min: 30000, max: 1200000, price: 0, pairs: "US30, SPX500" },
      { name: "ScalpMaster", cat: "forex", desc: "Fast forex scalping engine.", sr: 74, daily: "1.4", days: 21, min: 10000, max: 400000, price: 0, pairs: "EURUSD, GBPUSD" },
      { name: "AI Quant", cat: "mixed", desc: "Quantitative multi-asset model.", sr: 88, daily: "0.9", days: 60, min: 50000, max: 2500000, price: 0, pairs: "Multi-asset" },
      { name: "DeFi Yield Hunter", cat: "crypto", desc: "DeFi yield rotation bot.", sr: 81, daily: "1.1", days: 30, min: 15000, max: 900000, price: 0, pairs: "ETH, SOL, AAVE" },
      { name: "Forex Precision", cat: "forex", desc: "High-conviction forex entries.", sr: 85, daily: "0.8", days: 30, min: 20000, max: 700000, price: 0, pairs: "EURUSD, USDJPY" },
      { name: "Weather AI", cat: "commodities", desc: "Weather-driven commodity model.", sr: 72, daily: "0.6", days: 45, min: 12000, max: 500000, price: 0, pairs: "CORN, WHEAT, NGAS" },
      { name: "Momentum Master", cat: "stocks", desc: "Momentum breakout bot.", sr: 80, daily: "0.9", days: 30, min: 25000, max: 1000000, price: 0, pairs: "NVDA, TSLA, AAPL" },
      { name: "Futures Pro", cat: "indices", desc: "Futures trend and reversal bot.", sr: 78, daily: "1.0", days: 30, min: 40000, max: 1500000, price: 0, pairs: "US30, NAS100" },
      { name: "Gamma Scalper", cat: "mixed", desc: "Options-aware delta hedging bot.", sr: 86, daily: "0.7", days: 45, min: 60000, max: 3000000, price: 0, pairs: "Multi-asset" },
      { name: "Arbitrage Bot", cat: "crypto", desc: "Cross-venue arbitrage strategy.", sr: 92, daily: "0.4", days: 21, min: 30000, max: 2000000, price: 0, pairs: "BTC, ETH" },
      { name: "Bond Yield Hunter", cat: "bonds", desc: "Sovereign yield curve bot.", sr: 77, daily: "0.3", days: 60, min: 50000, max: 2000000, price: 0, pairs: "US10Y, DE10Y" },
      { name: "AI Sentiment Trader", cat: "mixed", desc: "News-sentiment driven strategy.", sr: 75, daily: "0.8", days: 30, min: 20000, max: 800000, price: 0, pairs: "Multi-asset" },
      { name: "Volatility Surface Bot", cat: "mixed", desc: "Volatility regime bot.", sr: 84, daily: "0.6", days: 45, min: 80000, max: 4000000, price: 0, pairs: "Multi-asset" },
      { name: "Global Macro Beast", cat: "mixed", desc: "Global macro allocation bot.", sr: 89, daily: "0.5", days: 90, min: 100000, max: 5000000, price: 0, pairs: "Multi-asset" },
    ];
    const tierFor = (index: number) => index < 6 ? "Pro" : index < 12 ? "Elite" : index < 16 ? "Quick" : "Supreme";
    const botSeeds: ProductSeed[] = botRaw.map((b, index) => ({
      ...b,
      id: `b1111111-1111-4111-8111-11111111${(101 + index).toString(16).padStart(4, "0")}`,
      kind: "bot",
      tier: b.tier ?? tierFor(index),
      features: ["24/7 automated execution", "Risk controls", "Performance dashboard"],
    }));
    const signalSeeds: ProductSeed[] = [
      { id: "s1111111-1111-4111-8111-111111111101", kind: "signal", name: "Starter Signals", cat: "mixed", desc: "Daily signal digest and market commentary.", sr: 68, daily: "0.0", days: 30, min: 0, max: 0, price: 2900, pairs: "Multi-asset", tier: "Starter", features: ["Daily signal digest", "Email alerts"] },
      { id: "s1111111-1111-4111-8111-111111111102", kind: "signal", name: "Pro Signals", cat: "mixed", desc: "Real-time trading signals and alerts.", sr: 76, daily: "0.0", days: 30, min: 0, max: 0, price: 4900, pairs: "Multi-asset", tier: "Pro", features: ["Real-time notifications", "Expert analysis", "24/7 signal feed", "24/7 support"] },
      { id: "s1111111-1111-4111-8111-111111111103", kind: "signal", name: "Elite Signals", cat: "mixed", desc: "Premium signal feed with expert analysis.", sr: 84, daily: "0.0", days: 30, min: 0, max: 0, price: 9900, pairs: "Multi-asset", tier: "Elite", features: ["Real-time notifications", "Expert analysis", "24/7 signal feed", "Priority 24/7 support", "Signal history"] },
      { id: "s1111111-1111-4111-8111-111111111104", kind: "signal", name: "Premium Trading Signals", cat: "mixed", desc: "Professional trading signals subscription.", sr: 70, daily: "0.0", days: 30, min: 0, max: 0, price: 150000, pairs: "Multi-asset", tier: "Premium", features: ["Real-time notifications", "Expert analysis", "24/7 support"] },
    ];
    for (const b of [...botSeeds, ...signalSeeds]) {
      await db.insert(botProducts).values({
        id: b.id,
        kind: b.kind,
        name: b.name,
        category: b.cat,
        description: b.desc,
        successRatePct: b.sr,
        dailyProfitPct: b.daily,
        durationDays: b.days,
        minInvestmentCents: b.min,
        maxInvestmentCents: b.max,
        priceMonthlyCents: b.price,
        tier: b.tier,
        features: b.features,
        pairs: b.pairs,
        active: true,
        createdAt: daysAgo(15),
      }).onConflictDoUpdate({
        target: botProducts.id,
        set: {
          name: b.name,
          description: b.desc,
          successRatePct: b.sr,
          dailyProfitPct: b.daily,
          durationDays: b.days,
          minInvestmentCents: b.min,
          maxInvestmentCents: b.max,
          priceMonthlyCents: b.price,
          tier: b.tier,
          features: b.features,
          pairs: b.pairs,
          active: true,
        },
      });
    }

    // FAQs & CMS
    const faqSeeds = [
      { id: "f1111111-1111-4111-8111-111111111101", q: "What is Fidelis Markets?", a: "A multi-asset trading and investment workspace with a client portal and staff back office.", cat: "general", o: 1 },
      { id: "f1111111-1111-4111-8111-111111111102", q: "How do deposits and withdrawals work?", a: "Funding actions create requests that are reviewed by staff. Approvals post to the ledger and update the account balance.", cat: "funding", o: 2 },
      { id: "f1111111-1111-4111-8111-111111111103", q: "How does the trading desk work?", a: "Choose an instrument, amount and duration, then review open positions and settled outcomes in your trading dashboard.", cat: "trading", o: 3 },
      { id: "f1111111-1111-4111-8111-111111111104", q: "How do investment plans pay out?", a: "Plan subscriptions lock principal and schedule payouts at maturity or per cadence, processed through the ledger model.", cat: "plans", o: 4 },
    ];
    for (const f of faqSeeds) {
      const rows = await queryRows<{ id: string }>(db, sql`select id from faqs where id = ${f.id} limit 1`);
      if (rows.length) continue;
      await db.insert(faqs).values({ id: f.id, question: f.q, answer: f.a, category: f.cat, sortOrder: f.o, published: true });
    }
    const cmsSeeds = [
      { slug: "about", title: "About Fidelis Markets", content: "Fidelis Markets is a multi-asset trading and investment workspace with a client portal and staff back office." },
      { slug: "products", title: "Products", content: "Explore trading, copy trading, bots, signals, and investment plans across multiple asset classes." },
    ];
    for (const c of cmsSeeds) {
      const rows = await queryRows<{ slug: string }>(db, sql`select slug from cms_pages where slug = ${c.slug} limit 1`);
      if (rows.length) continue;
      await db.insert(cmsPages).values({ slug: c.slug, title: c.title, content: c.content, published: true, updatedAt: new Date() });
    }

    // Instruments (full demo catalog, also editable from Admin → Trading).
    for (const instrument of INSTRUMENTS) {
      await db.insert(instruments).values({
        symbol: instrument.symbol,
        name: instrument.name,
        assetClass: instrument.class,
        basePrice: String(instrument.base),
        decimals: instrument.decimals,
        enabled: true,
      }).onConflictDoUpdate({
        target: instruments.symbol,
        set: { name: instrument.name, basePrice: String(instrument.base), decimals: instrument.decimals },
      });
    }

    // Demo signal feed entries for entitled subscribers.
    const signalFeed = [
      ["BTC", "buy", "64262", "66000", "63200", 82],
      ["ETH", "sell", "1798.4", "1720", "1850", 74],
      ["EURUSD", "buy", "1.10192", "1.10900", "1.09800", 71],
      ["XAUUSD", "buy", "2651.4", "2700", "2620", 78],
      ["NVDA", "sell", "175.1", "168", "181", 69],
    ] as const;
    const signals = await db.select({ id: botProducts.id }).from(botProducts).where(sql`${botProducts.kind} = 'signal'`);
    for (const product of signals) {
      const existingPosts = await queryRows<{ n: number }>(
        db,
        sql`select count(*)::int as n from signal_posts where product_id = ${product.id}`,
      );
      if (Number(existingPosts[0]?.n ?? 0) > 0) continue;
      for (const [symbol, direction, entry, target, stop, confidence] of signalFeed) {
        await db.insert(signalPosts).values({
          id: crypto.randomUUID(),
          productId: product.id,
          symbol,
          direction,
          entryPrice: entry,
          targetPrice: target,
          stopPrice: stop,
          confidencePct: confidence,
          body: `${direction.toUpperCase()} setup on ${symbol}.`,
          createdAt: daysAgo(Math.floor(Math.random() * 3), 9),
        });
      }
    }

    const canned = [
      { title: "Verification timeline", body: "Thanks for contacting support. Identity reviews are typically completed within 24–48 hours." },
      { title: "Deposit not showing", body: "Deposits appear after a staff review. Please allow up to one business day and ensure your reference matches the deposit request." },
      { title: "Balance information", body: "Balances shown in the portal are derived from the ledger. Contact support if a request is taking longer than expected." },
    ];
    for (const c of canned) {
      const rows = await queryRows<{ id: string }>(db, sql`select id from support_canned_replies where title = ${c.title} limit 1`);
      if (!rows.length) {
        await db.insert(supportCannedReplies).values({ id: crypto.randomUUID(), title: c.title, body: c.body });
      }
    }

    const sectionSeeds = [
      { key: "home.hero", title: "Trade with confidence", body: "Explore 134 instruments with a complete client workspace and back office." },
      { key: "home.why", title: "Why Fidelis Markets", body: "Transparent ledger, disciplined workflows, and role-based administration." },
    ];
    for (const s of sectionSeeds) {
      await db.insert(cmsSections).values({ id: crypto.randomUUID(), key: s.key, locale: "en", title: s.title, body: s.body, published: true, updatedAt: new Date() })
        .onConflictDoUpdate({ target: [cmsSections.key, cmsSections.locale], set: { title: s.title, body: s.body } });
    }

    const legalSeeds = [
      { slug: "terms", title: "Terms of Service", content: "These terms explain how the Fidelis Markets platform may be used. Please read them before accessing the service." },
      { slug: "privacy", title: "Privacy Policy", content: "This policy explains what information the platform collects and how it is handled." },
      { slug: "risk", title: "Risk Disclosure", content: "Trading and investing involve substantial risk. Review the risks before using leveraged products or digital assets." },
    ];
    for (const l of legalSeeds) {
      await db.insert(legalDocuments).values({ slug: l.slug, locale: "en", title: l.title, content: l.content, published: true, updatedAt: new Date() })
        .onConflictDoUpdate({ target: [legalDocuments.slug, legalDocuments.locale], set: { title: l.title, content: l.content } });
    }

    // A few starter notifications for the primary demo client.
    const primary = await findUserByEmail(db, userEmail);
    if (primary) {
      const starterNotifications = [
        { type: "verification", title: "Welcome to Fidelis Markets", body: "Your account is ready. Complete verification to unlock all features.", createdAt: daysAgo(4, 10) },
        { type: "trade", title: "Trading desk is ready", body: "Explore instruments, open positions and settled results in your trading dashboard.", createdAt: daysAgo(3, 15) },
        { type: "security", title: "New sign-in recorded", body: "A sign-in to your account was recorded. If this was not you, review your account security.", createdAt: daysAgo(2, 8) },
        { type: "deposit", title: "Funding request submitted", body: "Your recent funding request is awaiting review. Track its status in Transactions.", createdAt: daysAgo(1, 13) },
        { type: "plan", title: "Portfolio summary available", body: "Your latest allocation summary is ready in My Portfolio.", createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000) },
      ];
      for (const item of starterNotifications) {
        const existing = await queryRows<{ n: number }>(db, sql`select count(*)::int as n from notifications where user_id = ${primary.id} and title = ${item.title}`);
        if (Number(existing[0]?.n ?? 0) === 0) {
          await db.insert(notifications).values({ id: crypto.randomUUID(), userId: primary.id, ...item });
        }
      }

      // Seeded practice history so the demo workspace has a lived-in chart,
      // outcome mix and a live countdown on first load. Runs once per client.
      const existingTrades = await queryRows<{ n: number }>(db, sql`select count(*)::int as n from demo_trades where user_id = ${primary.id}`);
      if (Number(existingTrades[0]?.n ?? 0) === 0) {
        const now = Date.now();
        const history = [
          { symbol: "BTC", direction: "buy" as const, amount: 25_000, leverage: 1, profit: 21_250, days: 3, hour: 11, factor: 1.0085 },
          { symbol: "ETH", direction: "sell" as const, amount: 18_000, leverage: 2, profit: -18_000, days: 2, hour: 14, factor: 1.01 },
          { symbol: "EURUSD", direction: "buy" as const, amount: 50_000, leverage: 1, profit: 42_500, days: 1, hour: 9, factor: 1.0085 },
          { symbol: "AAPL", direction: "buy" as const, amount: 32_000, leverage: 1, profit: 0, days: 0, hour: 8, factor: 1 },
          { symbol: "SOL", direction: "sell" as const, amount: 15_000, leverage: 5, profit: -15_000, days: 0, hour: 6, factor: 1.01 },
        ];
        const settled = history.map((item) => {
          const openedAt = daysAgo(item.days, item.hour);
          const closedAt = new Date(openedAt.getTime() + 300_000);
          const entryPrice = getQuote(item.symbol, openedAt.getTime())?.price ?? 0;
          const exitPrice = Number((entryPrice * item.factor).toFixed(6));
          return {
            id: crypto.randomUUID(),
            userId: primary.id,
            symbol: item.symbol,
            assetName: INSTRUMENTS.find((i) => i.symbol === item.symbol)?.name ?? item.symbol,
            direction: item.direction,
            amountCents: item.amount,
            leverage: item.leverage,
            durationSeconds: 300,
            entryPrice: String(entryPrice),
            exitPrice: String(exitPrice),
            status: item.profit > 0 ? "won" : item.profit < 0 ? "lost" : "closed",
            payoutCents: item.amount + item.profit,
            profitCents: item.profit,
            openedAt,
            expiresAt: closedAt,
            closedAt,
          };
        });

        const openSymbol = "XAUUSD";
        const openAmount = 40_000;
        const openOpenedAt = new Date(now - 30_000);
        const openExpiresAt = new Date(now + 270_000);
        const openEntry = getQuote(openSymbol, openOpenedAt.getTime())?.price ?? 0;
        await db.insert(demoTrades).values([
          ...settled,
          {
            id: crypto.randomUUID(),
            userId: primary.id,
            symbol: openSymbol,
            assetName: INSTRUMENTS.find((i) => i.symbol === openSymbol)?.name ?? openSymbol,
            direction: "buy",
            amountCents: openAmount,
            leverage: 1,
            durationSeconds: 300,
            entryPrice: String(openEntry),
            exitPrice: null,
            status: "open",
            payoutCents: 0,
            profitCents: 0,
            openedAt: openOpenedAt,
            expiresAt: openExpiresAt,
            closedAt: null,
          },
        ]);

        await db.insert(demoAccounts).values({ userId: primary.id, balanceCents: 10_000_000 }).onConflictDoNothing();
        const account = await db.select().from(demoAccounts).where(eq(demoAccounts.userId, primary.id)).limit(1);
        const settledProfit = settled.reduce((sum, trade) => sum + trade.profitCents, 0);
        await db
          .update(demoAccounts)
          .set({ balanceCents: Number(account[0]?.balanceCents ?? 10_000_000) + settledProfit - openAmount, updatedAt: new Date() })
          .where(eq(demoAccounts.userId, primary.id));
      }
    }
  }

  await seedPhase1();
  await seedPhase234(primary);

  // ----- Audit trail -------------------------------------------------------
  // Seeded history is written once: reseeding must not duplicate the trail.
  const alreadySeeded = await queryRows<{ n: number }>(
    db,
    sql`select count(*)::int as n from audit_events where action in ('seed.demo_refresh', 'seed.refresh')`,
  );
  const seedAuditExists = Number(alreadySeeded[0]?.n ?? 0) > 0;

  const auditEvents = [
    {
      actorType: "staff" as const,
      actorEmail: adminEmail,
      actorRole: "super_admin",
      action: "staff.login",
      targetType: "staff",
      at: daysAgo(1, 8),
    },
    {
      actorType: "staff" as const,
      actorEmail: adminEmail,
      actorRole: "super_admin",
      action: "staff.2fa_enabled",
      targetType: "staff",
      at: daysAgo(2, 9),
    },
    {
      actorType: "staff" as const,
      actorEmail: adminEmail,
      actorRole: "super_admin",
      action: "settings.platform_status_changed",
      targetType: "setting",
      targetId: "platform_status",
      before: { status: "degraded" },
      after: { status: "operational" },
      at: daysAgo(3, 11),
    },
    {
      actorType: "system" as const,
      actorEmail: null,
      actorRole: null,
      action: "seed.refresh",
      targetType: "platform",
      at: daysAgo(0, 6),
    },
  ];

  if (!seedAuditExists) {
    for (const event of auditEvents) {
      await recordAudit(db, {
        actorType: event.actorType,
        actorEmail: event.actorEmail,
        actorRole: event.actorRole,
        action: event.action,
        targetType: event.targetType ?? null,
        targetId: ("targetId" in event ? event.targetId : null) ?? null,
        before: "before" in event ? event.before : undefined,
        after: "after" in event ? event.after : undefined,
        ip: "203.0.113.10",
        createdAt: event.at,
      });
    }
  }

  // Keep a per-user cache warm so the dashboard has a consistent balance read.
  await userCashBalanceCents(db, primary.id);

  return {
    adminEmail,
    adminPassword,
    userEmail,
    userPassword,
    usersCreated,
    staffCreated,
    transactions,
  };
}

/**
 * Opens a database for the seed/reset scripts.
 * Uses DATABASE_URL when present, otherwise a local PGlite directory.
 */
export async function openSeedDatabase(): Promise<{ db: Db; label: string; close: () => Promise<void> }> {
  const connectionString = process.env.DATABASE_URL;

  if (connectionString) {
    const { Pool: PgPool } = await import("pg");
    const pool: Pool = new PgPool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      ssl:
        process.env.PGSSL === "false"
          ? undefined
          : /localhost|127\.0\.0\.1/.test(connectionString)
            ? undefined
            : { rejectUnauthorized: false },
    });
    const db = drizzleNode(pool, { schema }) as unknown as Db;
    await runMigrations(db);
    return {
      db,
      label: new URL(connectionString).host,
      close: () => pool.end(),
    };
  }

  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dir);
  await client.waitReady;
  const db = drizzlePglite(client, { schema }) as unknown as Db;
  await runMigrations(db);
  return {
    db,
    label: `PGlite ${dir}`,
    close: () => client.close(),
  };
}
