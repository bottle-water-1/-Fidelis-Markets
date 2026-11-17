import { NextResponse } from "next/server";
import { apiError, guardApi } from "@/lib/admin-api";
import { getTicketWithMessages } from "@/lib/support";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  try {
    const result = await getTicketWithMessages(db, id);
    if (!result) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.ticket_viewed",
      targetType: "support_ticket",
      targetId: id,
      ip,
      after: { status: result.ticket.status, messages: result.messages.length },
    });

    return NextResponse.json({ ok: true, ticket: result.ticket, messages: result.messages });
  } catch (error) {
    return apiError(error);
  }
}
