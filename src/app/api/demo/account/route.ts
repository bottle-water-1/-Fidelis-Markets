import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { demoStats, ensureDemoAccount, getDemoAccount, resetDemoAccount, settleExpiredTrades } from "@/lib/demo-trading";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  try {
    const db = await getDb();
    await settleExpiredTrades(db, user.id);
    const account = (await getDemoAccount(db, user.id)) ?? (await ensureDemoAccount(db, user.id));
    const stats = await demoStats(db, user.id);
    return NextResponse.json({ ok: true, account, stats });
  } catch (error) {
    console.error("demo account read failed", error);
    return NextResponse.json({ error: "Could not load your demo account." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`demo:reset:${user.id}`, 5, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many resets. Please wait a moment." }, { status: 429 });
  }

  try {
    const db = await getDb();
    const account = await resetDemoAccount(db, user.id);
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "demo.reset",
      targetType: "demo_account",
      targetId: user.id,
      ip,
      after: { balanceCents: account.balanceCents },
    });
    return NextResponse.json({ ok: true, account });
  } catch (error) {
    console.error("demo account reset failed", error);
    return NextResponse.json({ error: "Could not reset your demo account." }, { status: 500 });
  }
}
