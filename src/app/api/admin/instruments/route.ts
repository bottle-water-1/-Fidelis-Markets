import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { instrumentUpsertSchema } from "@/lib/validation-extended";
import { instruments } from "@/db/schema";

export const runtime = "nodejs";

const patchSchema = z.object({
  symbol: z.string().trim().min(1),
  enabled: z.coerce.boolean().optional(),
  basePrice: z.coerce.number().finite().positive().optional(),
  name: z.string().trim().min(1).max(120).optional(),
  decimals: z.coerce.number().int().min(0).max(8).optional(),
});

export async function GET(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db } = guard;
  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 200, 500);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const rows = await db.select().from(instruments).orderBy(asc(instruments.assetClass), asc(instruments.symbol)).limit(limit).offset(offset);
    return NextResponse.json({ ok: true, instruments: rows, limit, offset });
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
  const parsed = await parseJson(request, instrumentUpsertSchema);
  if (!parsed.ok) return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  const input = parsed.data;
  try {
    const [existing] = await db.select().from(instruments).where(eq(instruments.symbol, input.symbol)).limit(1);
    await db.insert(instruments).values({
      symbol: input.symbol.toUpperCase(),
      name: input.name,
      assetClass: input.assetClass,
      basePrice: String(input.basePrice),
      decimals: input.decimals,
      enabled: input.enabled,
    }).onConflictDoUpdate({
      target: instruments.symbol,
      set: {
        name: input.name,
        assetClass: input.assetClass,
        basePrice: String(input.basePrice),
        decimals: input.decimals,
        enabled: input.enabled,
      },
    });
    await recordAudit(db, {
      actorType: "staff", actorId: staff.id, actorEmail: staff.email, actorRole: staff.role,
      action: existing ? "instrument.updated" : "instrument.created",
      targetType: "instrument", targetId: input.symbol.toUpperCase(), ip,
      before: existing ?? undefined,
      after: input,
    });
    return NextResponse.json({ ok: true, symbol: input.symbol.toUpperCase() });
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
  const parsed = await parseJson(request, patchSchema);
  if (!parsed.ok) return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  const { symbol, ...patch } = parsed.data;
  try {
    const [existing] = await db.select().from(instruments).where(eq(instruments.symbol, symbol.toUpperCase())).limit(1);
    if (!existing) return NextResponse.json({ ok: false, error: "Instrument not found." }, { status: 404 });
    const set: Record<string, unknown> = {};
    if (patch.enabled !== undefined) set.enabled = patch.enabled;
    if (patch.basePrice !== undefined) set.basePrice = String(patch.basePrice);
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.decimals !== undefined) set.decimals = patch.decimals;
    if (Object.keys(set).length === 0) return NextResponse.json({ ok: false, error: "No changes." }, { status: 400 });
    await db.update(instruments).set(set).where(eq(instruments.symbol, symbol.toUpperCase()));
    await recordAudit(db, {
      actorType: "staff", actorId: staff.id, actorEmail: staff.email, actorRole: staff.role,
      action: "instrument.updated", targetType: "instrument", targetId: symbol.toUpperCase(), ip,
      before: existing, after: set,
    });
    return NextResponse.json({ ok: true, symbol: symbol.toUpperCase() });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;
  const parsed = await parseJson(request, z.object({ symbol: z.string().trim().min(1) }));
  if (!parsed.ok) return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  const symbol = parsed.data.symbol.toUpperCase();
  try {
    const [existing] = await db.select().from(instruments).where(eq(instruments.symbol, symbol)).limit(1);
    if (!existing) return NextResponse.json({ ok: false, error: "Instrument not found." }, { status: 404 });
    await db.delete(instruments).where(eq(instruments.symbol, symbol));
    await recordAudit(db, {
      actorType: "staff", actorId: staff.id, actorEmail: staff.email, actorRole: staff.role,
      action: "instrument.deleted", targetType: "instrument", targetId: symbol, ip,
      before: existing,
    });
    return NextResponse.json({ ok: true, symbol });
  } catch (error) {
    return apiError(error);
  }
}
