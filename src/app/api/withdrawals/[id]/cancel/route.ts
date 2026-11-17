import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { WithdrawalError, cancelWithdrawalRequest } from "@/lib/withdrawals";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { id } = await context.params;
  const ip = clientIp(request);

  const limit = await rateLimit(`withdrawal:cancel:${user.id}:${id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  try {
    const db = await getDb();
    const withdrawal = await cancelWithdrawalRequest(db, id, user.id);
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "withdrawal.cancelled",
      targetType: "withdrawal_request",
      targetId: id,
      ip,
      after: { status: withdrawal.status },
    });
    return NextResponse.json({ ok: true, withdrawal });
  } catch (error) {
    if (error instanceof WithdrawalError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 });
    }
    console.error("withdrawal cancel failed", error);
    return NextResponse.json({ error: "Could not cancel withdrawal." }, { status: 500 });
  }
}
