import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { getSetting, setSetting } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { referralTierSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

export type ReferralTier = { name: string; min: number; rate: number };

const FALLBACK_TIERS: ReferralTier[] = [
  { name: "Starter", min: 0, rate: 5 },
  { name: "Bronze", min: 10, rate: 7 },
  { name: "Silver", min: 25, rate: 10 },
  { name: "Gold", min: 50, rate: 12 },
  { name: "Elite", min: 100, rate: 15 },
];

const TIERS_KEY = "referral_tiers";

function parseTiers(raw: string | null): ReferralTier[] {
  if (!raw) return FALLBACK_TIERS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return FALLBACK_TIERS;
    const tiers = parsed.filter(
      (item): item is ReferralTier =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ReferralTier).name === "string" &&
        Number.isFinite(Number((item as ReferralTier).min)) &&
        Number.isFinite(Number((item as ReferralTier).rate)),
    );
    return tiers.length ? tiers : FALLBACK_TIERS;
  } catch {
    return FALLBACK_TIERS;
  }
}

export async function GET(request: Request) {
  const guard = await guardApi("referrals.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const [rawTiers, enabled, rate, events] = await Promise.all([
      getSetting(db, TIERS_KEY),
      getSetting(db, "referral_commission_enabled"),
      getSetting(db, "referral_commission_rate"),
      getSetting(db, "referral_commission_events"),
    ]);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.referral_config_viewed",
      targetType: "setting",
      targetId: TIERS_KEY,
      ip,
    });

    return NextResponse.json({
      ok: true,
      tiers: parseTiers(rawTiers),
      settings: {
        commissionEnabled: enabled !== "false",
        commissionRatePct: Number(rate ?? "0"),
        qualifyingEvents: events ?? "signup,deposit,plan_investment",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  const guard = await guardApi("referrals.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, referralTierSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const tiers = parsed.data.tiers.map((tier) => ({
    name: tier.name,
    min: tier.min,
    rate: tier.rate,
  }));

  try {
    const before = parseTiers(await getSetting(db, TIERS_KEY));
    await setSetting(db, TIERS_KEY, JSON.stringify(tiers));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "referral.tiers_updated",
      targetType: "setting",
      targetId: TIERS_KEY,
      ip,
      before,
      after: tiers,
    });

    return NextResponse.json({ ok: true, tiers });
  } catch (error) {
    return apiError(error);
  }
}
