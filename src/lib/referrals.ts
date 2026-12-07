import crypto from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { referrals, referralEvents, users, userProfiles } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

export function referralTier(count: number) {
  if (count >= 100) return { name: "Elite", rate: 15 };
  if (count >= 50) return { name: "Gold", rate: 12 };
  if (count >= 25) return { name: "Silver", rate: 10 };
  if (count >= 10) return { name: "Bronze", rate: 7 };
  return { name: "Starter", rate: 5 };
}

export async function getReferralSummary(exec: Executor, userId: string) {
  const [countRow] = await exec.select({ c: sql<number>`count(*)::int` }).from(referrals).where(eq(referrals.referrerId, userId));
  const count = Number(countRow?.c ?? 0);
  const [earnRow] = await exec.select({ sum: sql<string | number>`coalesce(sum(${referralEvents.amountCents}),0)` })
    .from(referralEvents)
    .innerJoin(referrals, eq(referrals.id, referralEvents.referralId))
    .where(eq(referrals.referrerId, userId));
  const earningsCents = Number(earnRow?.sum ?? 0);
  const tier = referralTier(count);
  const refs = await exec
    .select({ ref: referrals, email: users.email, displayName: userProfiles.displayName, createdAt: users.createdAt })
    .from(referrals)
    .leftJoin(users, eq(users.id, referrals.refereeId))
    .leftJoin(userProfiles, eq(userProfiles.userId, referrals.refereeId))
    .where(eq(referrals.referrerId, userId))
    .orderBy(desc(referrals.createdAt))
    .limit(50);
  return {
    totalReferrals: count,
    totalEarningsCents: earningsCents,
    tier: tier.name,
    rate: tier.rate,
    referrals: refs.map((r) => ({
      id: r.ref.id, refereeId: r.ref.refereeId, email: r.email, displayName: r.displayName || r.email, joinedAt: r.ref.createdAt.toISOString(),
    })),
  };
}

/** Resolves a shared referral code to the referring user. */
export async function findReferrerByCode(exec: Executor, code: string) {
  const normalized = code?.trim().toLowerCase();
  if (!normalized) return null;

  // Primary: canonical referralId stored on the profile.
  const byReferralId = await exec
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(eq(userProfiles.referralId, normalized))
    .limit(1);
  if (byReferralId[0]?.userId) return byReferralId[0].userId;

  // Fallback: allow legacy/pretty links that used username.
  const byUsername = await exec
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(sql`lower(${userProfiles.username}) = ${normalized}`)
    .limit(1);
  return byUsername[0]?.userId ?? null;
}

/**
 * Demo commission engine. Qualifying activity creates an accrued referral
 * event and posts the reward to the referrer's bonus balance through the ledger.
 */
export async function accrueReferralCommission(
  db: Db,
  input: { refereeId: string; eventType: string; qualifyingCents: number; reference: string },
) {
  const [row] = await db
    .select()
    .from(referrals)
    .where(eq(referrals.refereeId, input.refereeId))
    .limit(1);
  if (!row) return null;

  const [countRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(referrals)
    .where(eq(referrals.referrerId, row.referrerId));
  const tier = referralTier(Number(countRow?.c ?? 0));
  const amountCents = Math.round(input.qualifyingCents * (tier.rate / 100));
  if (amountCents <= 0) return null;

  // A deterministic event id makes repeated qualifying events idempotent at the
  // event level too, so referral earnings cannot be counted twice on retry.
  const eventId = `refevt_${crypto
    .createHash("sha256")
    .update(`${row.id}:${input.eventType}:${input.reference}`)
    .digest("hex")
    .slice(0, 32)}`;

  await db.transaction(async (tx) => {
    await tx
      .insert(referralEvents)
      .values({
        id: eventId,
        referralId: row.id,
        type: input.eventType,
        amountCents,
        status: "accrued",
      })
      .onConflictDoNothing({ target: referralEvents.id });
    const { ensurePlatformAccount, ensureUserAccount, postTransaction } = await import("@/lib/ledger");
    const bonus = await ensureUserAccount(tx as unknown as Executor, row.referrerId, "bonus");
    const platform = await ensurePlatformAccount(tx as unknown as Executor, "clearing");
    await postTransaction(tx as unknown as Executor, {
      type: "referral_commission",
      idempotencyKey: `referral:${input.reference}:${row.id}`,
      reference: `REF-${input.reference.slice(0, 12).toUpperCase()}`,
      memo: `${tier.name} tier referral reward (${tier.rate}%)`,
      createdBy: "system",
      entries: [
        { accountId: platform, direction: "debit", amountCents },
        { accountId: bonus, direction: "credit", amountCents },
      ],
    });
  });
  return { amountCents, tier: tier.name, rate: tier.rate };
}

export async function attributeReferral(db: Db, referrerId: string, refereeId: string) {
  if (referrerId === refereeId) return null;
  const existing = await db.select({ id: referrals.id }).from(referrals).where(eq(referrals.refereeId, refereeId)).limit(1);
  if (existing[0]) return existing[0].id;
  const id = crypto.randomUUID();
  await db.insert(referrals).values({ id, referrerId, refereeId });
  await db.insert(referralEvents).values({ id: crypto.randomUUID(), referralId: id, type: "signup", amountCents: 0, status: "accrued" });
  return id;
}
