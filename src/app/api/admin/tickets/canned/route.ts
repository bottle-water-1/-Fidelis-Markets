import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { cannedReplySchema } from "@/lib/validation-extended";
import { supportCannedReplies } from "@/db/schema";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 100, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const replies = await db
      .select()
      .from(supportCannedReplies)
      .orderBy(supportCannedReplies.title)
      .limit(limit)
      .offset(offset);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.canned_replies_viewed",
      targetType: "canned_reply",
      ip,
      after: { count: replies.length },
    });

    return NextResponse.json({ ok: true, replies, limit, offset });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await guardApi("tickets.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, cannedReplySchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const id = input.id ?? crypto.randomUUID();
    const [existing] = await queryRows<{ count: string | number }>(
      db,
      sql`select count(*)::int as count from support_canned_replies where id = ${id}`,
    );

    await db
      .insert(supportCannedReplies)
      .values({ id, title: input.title, body: input.body })
      .onConflictDoUpdate({
        target: supportCannedReplies.id,
        set: { title: input.title, body: input.body },
      });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: Number(existing?.count ?? 0) > 0 ? "canned_reply.updated" : "canned_reply.created",
      targetType: "canned_reply",
      targetId: id,
      ip,
      after: { title: input.title },
    });

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return apiError(error);
  }
}
