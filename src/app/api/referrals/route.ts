import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, getSetting } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getReferralSummary, referralTier } from "@/lib/referrals";

export const runtime = "nodejs";

const tierSchema = z.object({
  name: z.string().min(1),
  min: z.number().int().min(0),
  rate: z.number().min(0),
});
const tiersSchema = z.array(tierSchema);

const FALLBACK_TIERS = [0, 10, 25, 50, 100].map((min) => {
  const tier = referralTier(min);
  return { name: tier.name, min, rate: tier.rate };
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const db = await getDb();
    const summary = await getReferralSummary(db, user.id);

    let tiers = FALLBACK_TIERS;
    const raw = await getSetting(db, "referral_tiers");
    if (raw) {
      try {
        const parsed = tiersSchema.safeParse(JSON.parse(raw));
        if (parsed.success && parsed.data.length > 0) tiers = parsed.data;
      } catch {
        // A malformed setting falls back to the built-in tier table.
      }
    }

    return NextResponse.json({
      ok: true,
      ...summary,
      tiers,
      currentTier: referralTier(summary.totalReferrals),
    });
  } catch (error) {
    console.error("referral summary read failed", error);
    return NextResponse.json({ error: "Could not load your referral summary." }, { status: 500 });
  }
}
