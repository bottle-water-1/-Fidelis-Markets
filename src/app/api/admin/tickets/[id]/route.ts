import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { getTicketWithMessages, deleteTicket } from "@/lib/support";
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

export async function DELETE(request: Request, context: Context) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  try {
    const before = await getTicketWithMessages(db, id);
    if (!before) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }

    const deleted = await deleteTicket(db, id);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "ticket.deleted",
      targetType: "support_ticket",
      targetId: id,
      ip,
      before: {
        subject: before.ticket.subject,
        status: before.ticket.status,
        priority: before.ticket.priority,
        messageCount: before.messages.length,
      },
      after: { deleted: true },
    });

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return apiError(error);
  }
}
