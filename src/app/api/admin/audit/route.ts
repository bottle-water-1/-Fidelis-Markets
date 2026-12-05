import { NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, lte, or, type SQL } from "drizzle-orm";
import { apiError, csvResponse, guardApi, intParam } from "@/lib/admin-api";
import { listAuditEvents, recordAudit } from "@/lib/audit";
import { auditActionLabel, auditTargetLabel } from "@/lib/audit-labels";
import { auditEvents } from "@/db/schema";

export const runtime = "nodejs";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function cleanPayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanPayload);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !/demo|simulated/i.test(key))
        .map(([key, nested]) => [key, cleanPayload(nested)]),
    );
  }
  return value;
}

export async function GET(request: Request) {
  const guard = await guardApi("audit.read", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 50, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const format = url.searchParams.get("format") ?? "json";
    if (format !== "json" && format !== "csv") {
      return NextResponse.json(
        { ok: false, error: "format must be json or csv." },
        { status: 400 },
      );
    }

    const search = url.searchParams.get("search")?.trim();
    const actor = url.searchParams.get("actor")?.trim();
    const target = url.searchParams.get("target")?.trim();
    const action = url.searchParams.get("action")?.trim();
    const from = url.searchParams.get("from")?.trim();
    const to = url.searchParams.get("to")?.trim();

    if ((from && !DATE_PATTERN.test(from)) || (to && !DATE_PATTERN.test(to))) {
      return NextResponse.json(
        { ok: false, error: "Dates must use YYYY-MM-DD." },
        { status: 400 },
      );
    }

    const hasFilters = Boolean(search || actor || target || action || from || to);
    const items = hasFilters
      ? await (async () => {
          const conditions: SQL[] = [];
          if (action) conditions.push(eq(auditEvents.action, action));
          if (actor) conditions.push(ilike(auditEvents.actorEmail, `%${actor}%`));
          if (target) conditions.push(ilike(auditEvents.targetId, `%${target}%`));
          if (search) {
            const needle = `%${search}%`;
            const match = or(
              ilike(auditEvents.actorEmail, needle),
              ilike(auditEvents.action, needle),
              ilike(auditEvents.targetType, needle),
              ilike(auditEvents.targetId, needle),
            );
            if (match) conditions.push(match);
          }
          if (from) conditions.push(gte(auditEvents.createdAt, new Date(`${from}T00:00:00.000Z`)));
          if (to) conditions.push(lte(auditEvents.createdAt, new Date(`${to}T23:59:59.999Z`)));

          const rows = await db
            .select()
            .from(auditEvents)
            .where(conditions.length ? and(...conditions) : undefined)
            .orderBy(desc(auditEvents.createdAt))
            .limit(limit)
            .offset(offset);

          return rows.map((row) => ({
            id: row.id,
            actorType: row.actorType,
            actorId: row.actorId,
            actorEmail: row.actorEmail,
            actorRole: row.actorRole,
            action: row.action,
            targetType: row.targetType,
            targetId: row.targetId,
            ip: row.ip,
            before: row.before,
            after: row.after,
            createdAt: row.createdAt.toISOString(),
          }));
        })()
      : await listAuditEvents(db, { limit, offset });

    const displayItems = items.map((item) => ({
      ...item,
      action: auditActionLabel(item.action),
      actionKey: item.action,
      targetType: auditTargetLabel(item.targetType),
      before: cleanPayload(item.before),
      after: cleanPayload(item.after),
    }));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.audit_viewed",
      targetType: "audit_event",
      ip,
      after: { limit, offset, filters: { search, actor, target, action, from, to } },
    });

    if (format === "csv") {
      const csvRows = displayItems.map((item) => ({
        id: item.id,
        createdAt: item.createdAt,
        actorType: item.actorType,
        actorId: item.actorId ?? "",
        actorEmail: item.actorEmail ?? "",
        actorRole: item.actorRole ?? "",
        action: item.action,
        targetType: item.targetType ?? "",
        targetId: item.targetId ?? "",
        ip: item.ip ?? "",
        before: item.before == null ? "" : JSON.stringify(item.before),
        after: item.after == null ? "" : JSON.stringify(item.after),
      }));
      return csvResponse(csvRows, "audit.csv");
    }

    return NextResponse.json({
      ok: true,
      events: displayItems,
      total: displayItems.length,
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
