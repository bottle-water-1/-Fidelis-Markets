import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { moneyToCents, parseJson, transferSchema } from "@/lib/validation";
import { TransferError, createInternalTransfer, listUserTransfers } from "@/lib/transfers";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const db = await getDb();
  const transfers = await listUserTransfers(db, user.id, 50);
  return NextResponse.json({ ok: true, transfers, userId: user.id });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`transfer:create:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many transfers. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, transferSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    const transfer = await createInternalTransfer(db, {
      fromUserId: user.id,
      recipient: parsed.data.recipient,
      amountCents: moneyToCents(parsed.data.amount),
      note: parsed.data.note || null,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "transfer.sent",
      targetType: "transfer",
      targetId: transfer.id,
      ip,
      after: {
        reference: transfer.reference,
        amountCents: transfer.amountCents,
        toUserId: transfer.toUserId,
      },
    });

    return NextResponse.json({ ok: true, transfer }, { status: 201 });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof TransferError) {
      const status =
        error.code === "insufficient_funds"
          ? 409
          : error.code === "recipient_not_found"
            ? 404
            : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("transfer failed", error);
    return NextResponse.json({ error: "Could not complete the transfer." }, { status: 500 });
  }
}
