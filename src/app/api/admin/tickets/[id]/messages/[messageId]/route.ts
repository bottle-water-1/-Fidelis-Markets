import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { deleteTicketMessage, getTicketWithMessages } from "@/lib/support";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; messageId: string }> };

export async function DELETE(request: Request, context: Context) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id, messageId } = await context.params;
  try {
    const existing = await getTicketWithMessages(db, id);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }
    const message = existing.messages.find((item) => item.id === messageId);
    if (!message) {
      return NextResponse.json({ ok: false, error: "Message not found." }, { status: 404 });
    }

    const deleted = await deleteTicketMessage(db, id, messageId);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "Message not found." }, { status: 404 });
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "ticket.message_deleted",
      targetType: "support_message",
      targetId: messageId,
      ip,
      before: {
        ticketId: id,
        authorType: message.authorType,
        internal: message.internal,
        length: message.body.length,
      },
      after: { ticketId: id },
    });

    return NextResponse.json({ ok: true, ticketId: id, messageId });
  } catch (error) {
    return apiError(error);
  }
}
