import { NextResponse } from "next/server";
import { apiError, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { getTicketWithMessages, markTicketRead } from "@/lib/support";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  let read = true;
  try {
    const body = (await request.json().catch(() => ({}))) as { read?: unknown };
    if (body && typeof body === "object" && "read" in body) read = body.read !== false;
  } catch {
    // An empty body means "mark as read".
  }

  try {
    const existing = await getTicketWithMessages(db, id);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }

    const readAt = await markTicketRead(db, id, read);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "ticket.read_changed",
      targetType: "support_ticket",
      targetId: id,
      ip,
      before: { readAt: existing.ticket.readAt?.toISOString() ?? null },
      after: { readAt: readAt?.toISOString() ?? null },
    });

    return NextResponse.json({
      ok: true,
      id,
      readAt: readAt?.toISOString() ?? null,
    });
  } catch (error) {
    return apiError(error);
  }
}
