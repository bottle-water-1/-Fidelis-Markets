import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { ticketAssignSchema } from "@/lib/validation-extended";
import { staffUsers, supportTickets } from "@/db/schema";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, ticketAssignSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const { assigneeId, status, priority } = parsed.data;

  try {
    const [current] = await db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }

    if (assigneeId) {
      const [assignee] = await db
        .select({ id: staffUsers.id })
        .from(staffUsers)
        .where(eq(staffUsers.id, assigneeId))
        .limit(1);
      if (!assignee) {
        return NextResponse.json({ ok: false, error: "Assignee is not a staff member." }, { status: 400 });
      }
    }

    await db
      .update(supportTickets)
      .set({
        assigneeId,
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        updatedAt: new Date(),
      })
      .where(eq(supportTickets.id, id));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "ticket.assigned",
      targetType: "support_ticket",
      targetId: id,
      ip,
      before: {
        assigneeId: current.assigneeId,
        status: current.status,
        priority: current.priority,
      },
      after: {
        assigneeId,
        status: status ?? current.status,
        priority: priority ?? current.priority,
      },
    });

    return NextResponse.json({ ok: true, id, assigneeId, status: status ?? current.status });
  } catch (error) {
    return apiError(error);
  }
}
