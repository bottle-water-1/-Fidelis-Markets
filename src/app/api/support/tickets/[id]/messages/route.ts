import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parseJson } from "@/lib/validation";
import { addTicketMessage, getTicketWithMessages } from "@/lib/support";

export const runtime = "nodejs";

const messageSchema = z.object({
  body: z.string().trim().min(1, "Enter a message").max(5000),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { id } = await context.params;
  const ip = clientIp(request);

  const limit = await rateLimit(`support:message:${user.id}:${id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many messages. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, messageSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    const ticket = await getTicketWithMessages(db, id);
    if (!ticket || ticket.ticket.userId !== user.id) {
      return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
    }

    await addTicketMessage(db, {
      ticketId: id,
      authorType: "user",
      authorId: user.id,
      body: parsed.data.body,
      status: "pending",
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "support.message_added",
      targetType: "support_ticket",
      targetId: id,
      ip,
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("support message create failed", error);
    return NextResponse.json({ error: "Could not post your message." }, { status: 500 });
  }
}
