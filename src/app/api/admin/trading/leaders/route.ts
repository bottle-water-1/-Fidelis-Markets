import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { moneyToCents, parseJson } from "@/lib/validation";
import { leaderDecisionSchema, leaderUpsertSchema } from "@/lib/validation-extended";
import { copyLeaders } from "@/db/schema";

export const runtime = "nodejs";

const decisionSchema = leaderDecisionSchema.extend({
  id: z.string().trim().min(1),
});

export async function GET(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 100, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const status = url.searchParams.get("status")?.trim();

    const leaders = await db
      .select()
      .from(copyLeaders)
      .where(status ? eq(copyLeaders.status, status) : undefined)
      .orderBy(sql`case when ${copyLeaders.status} = 'pending' then 0 else 1 end`, desc(copyLeaders.createdAt))
      .limit(limit)
      .offset(offset);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.copy_leaders_viewed",
      targetType: "copy_leader",
      ip,
      after: { status: status ?? "all", count: leaders.length },
    });

    return NextResponse.json({ ok: true, leaders, limit, offset });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, leaderUpsertSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const id = input.id ?? crypto.randomUUID();
    const [current] = await db.select().from(copyLeaders).where(eq(copyLeaders.id, id)).limit(1);
    const values = {
      id,
      name: input.name,
      bio: input.bio,
      strategy: input.strategy,
      riskLevel: input.riskLevel,
      minAllocationCents: moneyToCents(input.minAllocation),
      performancePct: input.performancePct,
      winRatePct: input.winRatePct,
      followers: input.followers,
      status: input.status,
    };

    await db.insert(copyLeaders).values(values).onConflictDoUpdate({
      target: copyLeaders.id,
      set: {
        name: values.name,
        bio: values.bio,
        strategy: values.strategy,
        riskLevel: values.riskLevel,
        minAllocationCents: values.minAllocationCents,
        performancePct: values.performancePct,
        winRatePct: values.winRatePct,
        followers: values.followers,
        status: values.status,
      },
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: current ? "copy_leader.updated" : "copy_leader.created",
      targetType: "copy_leader",
      targetId: id,
      ip,
      before: current
        ? {
            name: current.name,
            minAllocationCents: current.minAllocationCents,
            status: current.status,
          }
        : undefined,
      after: {
        name: values.name,
        minAllocationCents: values.minAllocationCents,
        status: values.status,
      },
    });

    return NextResponse.json({ ok: true, id, leader: values });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, decisionSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const { id, decision, reason } = parsed.data;

  try {
    const [current] = await db.select().from(copyLeaders).where(eq(copyLeaders.id, id)).limit(1);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Copy leader not found." }, { status: 404 });
    }

    await db
      .update(copyLeaders)
      .set({ status: decision })
      .where(eq(copyLeaders.id, id));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: `copy_leader.${decision}`,
      targetType: "copy_leader",
      targetId: id,
      ip,
      before: { status: current.status },
      after: { status: decision, reason },
    });

    return NextResponse.json({ ok: true, id, status: decision });
  } catch (error) {
    return apiError(error);
  }
}
