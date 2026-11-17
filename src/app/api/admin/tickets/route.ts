import { NextResponse } from "next/server";
import { and, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { staffUsers, supportTickets, users } from "@/db/schema";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 50, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const status = url.searchParams.get("status")?.trim();
    const assignee = url.searchParams.get("assignee")?.trim();
    const search = url.searchParams.get("search")?.trim();

    const conditions: SQL[] = [];
    if (status && status !== "all") conditions.push(eq(supportTickets.status, status));
    if (assignee === "unassigned") {
      conditions.push(isNull(supportTickets.assigneeId));
    } else if (assignee) {
      conditions.push(eq(supportTickets.assigneeId, assignee));
    }
    if (search) {
      const needle = `%${search}%`;
      const match = or(
        ilike(supportTickets.subject, needle),
        ilike(supportTickets.email, needle),
        ilike(supportTickets.name, needle),
      );
      if (match) conditions.push(match);
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, countRows] = await Promise.all([
      db
        .select({
          ticket: supportTickets,
          assigneeName: staffUsers.name,
          userEmail: users.email,
        })
        .from(supportTickets)
        .leftJoin(staffUsers, eq(staffUsers.id, supportTickets.assigneeId))
        .leftJoin(users, eq(users.id, supportTickets.userId))
        .where(where)
        .orderBy(desc(supportTickets.updatedAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(supportTickets)
        .where(where),
    ]);

    const tickets = rows.map((row) => ({
      ...row.ticket,
      assigneeName: row.assigneeName ?? null,
      userEmail: row.userEmail ?? null,
    }));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.tickets_viewed",
      targetType: "support_ticket",
      ip,
      after: { status: status ?? "all", assignee: assignee ?? null, count: tickets.length },
    });

    return NextResponse.json({
      ok: true,
      tickets,
      total: Number(countRows[0]?.count ?? 0),
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
