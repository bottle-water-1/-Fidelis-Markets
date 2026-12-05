import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getTicketWithMessages } from "@/lib/support";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await context.params;
  try {
    const db = await getDb();
    const result = await getTicketWithMessages(db, id);
    if (!result || result.ticket.userId !== user.id) {
      return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      ticket: result.ticket,
      messages: result.messages
        .filter((message) => !message.internal)
        .map((message) => ({
          id: message.id,
          authorType: message.authorType,
          body: message.body,
          createdAt: message.createdAt,
        })),
    });
  } catch (error) {
    console.error("support ticket read failed", error);
    return NextResponse.json({ error: "Could not load your ticket." }, { status: 500 });
  }
}
