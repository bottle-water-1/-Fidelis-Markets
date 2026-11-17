import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parseJson, withdrawalCodeSchema } from "@/lib/validation";
import { WithdrawalError, verifyWithdrawalCode } from "@/lib/withdrawals";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { id } = await context.params;
  const ip = clientIp(request);

  const limit = await rateLimit(
    `withdrawal:verify:${id}:${user.id}:${ip}`,
    10,
    10 * 60 * 1000,
  );
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 });
  }

  const parsed = await parseJson(request, withdrawalCodeSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const db = await getDb();
  try {
    const withdrawal = await verifyWithdrawalCode(db, {
      requestId: id,
      userId: user.id,
      code: parsed.data.code,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "withdrawal.code_verified",
      targetType: "withdrawal_request",
      targetId: id,
      ip,
    });

    return NextResponse.json({ ok: true, withdrawal });
  } catch (error) {
    if (error instanceof WithdrawalError) {
      await recordAudit(db, {
        actorType: "user",
        actorId: user.id,
        actorEmail: user.email,
        action: "withdrawal.code_failed",
        targetType: "withdrawal_request",
        targetId: id,
        ip,
        after: { reason: error.code },
      }).catch(() => undefined);
      const status =
        error.code === "not_found" ? 404 : error.code === "too_many_attempts" ? 429 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("withdrawal code verification failed", error);
    return NextResponse.json({ error: "Could not verify the code." }, { status: 500 });
  }
}
