import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  assertPlatformOperational,
  PlatformStatusError,
} from "@/lib/platform-status";
import { depositRequestSchema, moneyToCents, parseJson } from "@/lib/validation";
import { DepositError, createDepositRequest, listUserDeposits } from "@/lib/deposits";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const db = await getDb();
  const deposits = await listUserDeposits(db, user.id, 50);
  return NextResponse.json({ ok: true, deposits });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`deposit:create:${user.id}`, 12, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, depositRequestSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    const deposit = await createDepositRequest(db, {
      userId: user.id,
      method: parsed.data.method,
      amountCents: moneyToCents(parsed.data.amount),
      clientNote: parsed.data.note || null,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "deposit.requested",
      targetType: "deposit_request",
      targetId: deposit.id,
      ip,
      after: {
        reference: deposit.reference,
        amountCents: deposit.amountCents,
        method: deposit.method,
      },
    });

    return NextResponse.json({ ok: true, deposit }, { status: 201 });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    if (error instanceof DepositError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 });
    }
    console.error("deposit create failed", error);
    return NextResponse.json({ error: "Could not create deposit request." }, { status: 500 });
  }
}
