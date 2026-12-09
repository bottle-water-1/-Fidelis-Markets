import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { getSetting } from "@/lib/db";
import { addTicketMessage, getTicketWithMessages } from "@/lib/support";
import { recordAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { parseJson } from "@/lib/validation";
import { supportCannedReplies, supportTickets } from "@/db/schema";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const replySchema = z
  .object({
    body: z.string().trim().max(5000).optional(),
    internal: z.coerce.boolean().default(false),
    cannedReplyId: z.string().trim().optional(),
  })
  .refine((value) => Boolean(value.body?.trim()) || Boolean(value.cannedReplyId), {
    message: "Provide a reply body or choose a canned reply",
  });

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, replySchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const { internal, cannedReplyId } = parsed.data;

  try {
    const existing = await getTicketWithMessages(db, id);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }

    let body = parsed.data.body?.trim() ?? "";
    if (cannedReplyId) {
      const [canned] = await db
        .select()
        .from(supportCannedReplies)
        .where(eq(supportCannedReplies.id, cannedReplyId))
        .limit(1);
      if (!canned) {
        return NextResponse.json({ ok: false, error: "Canned reply not found." }, { status: 404 });
      }
      if (!body) body = canned.body;
    }

    const nextStatus = existing.ticket.status === "open" ? "pending" : existing.ticket.status;
    await addTicketMessage(db, {
      ticketId: id,
      authorType: "staff",
      authorId: staff.id,
      body,
      status: nextStatus,
      internal,
    });

    let notified = false;
    if (!internal && existing.ticket.userId) {
      let to: string | undefined;
      try {
        const { users } = await import("@/db/schema");
        const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, existing.ticket.userId)).limit(1);
        to = u?.email;
      } catch {}
      await notify(db, {
        userId: existing.ticket.userId,
        type: "support",
        title: "Support reply",
        body: `A reply was added to ${existing.ticket.subject}. ${body.slice(0, 240)}`,
      }, to ? {
        email: {
          to,
          subject: `Support reply: ${existing.ticket.subject}`,
          text: `A support reply was added to your ticket "${existing.ticket.subject}".\n\n${body}\n\nSign in to Fidelis Markets to view the full conversation.`,
        },
      } : {});
      notified = true;
    }

    if (!existing.ticket.slaDueAt) {
      const rawHours = Number(await getSetting(db, "ticket_sla_hours") ?? "24");
      const hours = Number.isFinite(rawHours) && rawHours > 0 ? rawHours : 24;
      await db
        .update(supportTickets)
        .set({ slaDueAt: new Date(Date.now() + hours * 3_600_000) })
        .where(eq(supportTickets.id, id));
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "ticket.replied",
      targetType: "support_ticket",
      targetId: id,
      ip,
      before: { status: existing.ticket.status },
      after: { status: nextStatus, internal, notified, cannedReplyId: cannedReplyId ?? null },
    });

    return NextResponse.json({ ok: true, status: nextStatus, internal, notified });
  } catch (error) {
    return apiError(error);
  }
}
