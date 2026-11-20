import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { referralEvents, referrals, userProfiles } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { SecurityError } from "@/lib/hardening";
import { ensurePlatformAccount, ensureUserAccount, postTransaction } from "@/lib/ledger";
import { notify } from "@/lib/notifications";
import { findUserByEmail, findUserById } from "@/lib/users";
import { moneyToCents, parseJson } from "@/lib/validation";
import { adminReferralSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, adminReferralSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;

  try {
    const referee = await findUserById(db, id);
    if (!referee) throw new SecurityError("not_found", "User not found.");

    let referrer = await findUserById(db, input.referrer);
    if (!referrer) referrer = await findUserByEmail(db, input.referrer);
    if (!referrer) {
      const codeRows = await db
        .select({ userId: userProfiles.userId })
        .from(userProfiles)
        .where(eq(userProfiles.referralId, input.referrer.toLowerCase()))
        .limit(1);
      if (codeRows[0]) referrer = await findUserById(db, codeRows[0].userId);
    }
    if (!referrer) {
      return NextResponse.json(
        { error: "No user matched that ID, email or referral code." },
        { status: 404 },
      );
    }
    if (referrer.id === referee.id) {
      return NextResponse.json({ error: "A user cannot refer themselves." }, { status: 400 });
    }

    const existing = await db
      .select({ id: referrals.id, referrerId: referrals.referrerId })
      .from(referrals)
      .where(eq(referrals.refereeId, id))
      .limit(1);

    const creditedCents = moneyToCents(input.bonus);
    const eventId = crypto.randomUUID();
    const referralRows = await db
      .insert(referrals)
      .values({
        id: crypto.randomUUID(),
        referrerId: referrer.id,
        refereeId: referee.id,
      })
      .onConflictDoUpdate({
        target: referrals.refereeId,
        set: { referrerId: referrer.id },
      })
      .returning({ id: referrals.id });
    const referralId = referralRows[0]?.id ?? existing[0]?.id;
    if (!referralId) throw new Error("Referral record was not created.");

    await db.insert(referralEvents).values({
      id: eventId,
      referralId,
      type: "admin_bonus",
      amountCents: creditedCents,
      status: "credited",
    });

    const [cashAccount, clearingAccount] = await Promise.all([
      ensureUserAccount(db, referrer.id, "cash"),
      ensurePlatformAccount(db, "clearing"),
    ]);
    await postTransaction(db, {
      type: "referral_bonus",
      idempotencyKey: `admin:referral:${eventId}`,
      reference: referralId,
      memo: "Admin-entered demo referral bonus",
      createdBy: staff.id,
      entries: [
        { accountId: clearingAccount, direction: "debit", amountCents: creditedCents },
        { accountId: cashAccount, direction: "credit", amountCents: creditedCents },
      ],
    });

    await notify(db, {
      userId: referrer.id,
      type: "referral",
      title: "Demo referral bonus credited",
      body: `An administrator credited a $${(creditedCents / 100).toFixed(2)} demo referral bonus for ${referee.email}. No real funds were held.`,
    });
    await notify(db, {
      userId: referee.id,
      type: "referral",
      title: "Demo referral link added",
      body: `An administrator linked ${referrer.email} as your referrer in the demo portal.`,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.referral_added",
      targetType: "user",
      targetId: id,
      ip,
      before: { referrerId: existing[0]?.referrerId ?? null },
      after: {
        referralId,
        referrerId: referrer.id,
        referrerEmail: referrer.email,
        amountCents: creditedCents,
        note: input.note || null,
        simulated: true,
      },
    });

    return NextResponse.json(
      { ok: true, referral: { id: referralId, referrerId: referrer.id, refereeId: id } },
      { status: 201 },
    );
  } catch (error) {
    return apiError(error);
  }
}
