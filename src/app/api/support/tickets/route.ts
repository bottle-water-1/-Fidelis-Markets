import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { supportTicketSchema, parseJson } from "@/lib/validation";
import { createSupportTicket, listUserTickets } from "@/lib/support";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    const tickets = await listUserTickets(db, user.id);
    return NextResponse.json({ ok: true, tickets });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("support tickets read failed", error);
    return NextResponse.json({ error: "Could not load your tickets." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  const ip = clientIp(request);
  const limit = await rateLimit(`support:ticket:${user?.id ?? ip}`, 5, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, supportTicketSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    // Ownership is derived from the session only; request bodies never carry it.
    const id = await createSupportTicket(db, {
      userId: user?.id ?? null,
      name: parsed.data.name,
      email: parsed.data.email,
      subject: parsed.data.subject,
      message: parsed.data.message,
    });

    await recordAudit(db, {
      actorType: user ? "user" : "system",
      actorId: user?.id ?? null,
      actorEmail: parsed.data.email,
      action: "support.ticket_created",
      targetType: "support_ticket",
      targetId: id,
      ip,
      after: { subject: parsed.data.subject, anonymous: !user },
    });

    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    console.error("support ticket create failed", error);
    return NextResponse.json({ error: "Could not create your support ticket." }, { status: 500 });
  }
}
