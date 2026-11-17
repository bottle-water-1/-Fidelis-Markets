import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { instrumentUpsertSchema } from "@/lib/validation-extended";
import { instruments } from "@/db/schema";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 100, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const rows = await db
      .select()
      .from(instruments)
      .orderBy(instruments.assetClass, instruments.symbol)
      .limit(limit)
      .offset(offset);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.instruments_viewed",
      targetType: "instrument",
      ip,
      after: { count: rows.length },
    });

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
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const [existing] = await queryRows<{ count: string | number }>(
      db,
      sql`select count(*)::int as count from instruments where symbol = ${input.symbol}`,
    );

    await db
      .insert(instruments)
      .values({
        symbol: input.symbol,
        name: input.name,
        assetClass: input.assetClass,
        basePrice: String(input.basePrice),
        decimals: input.decimals,
        enabled: input.enabled,
      })
      .onConflictDoUpdate({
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
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: Number(existing?.count ?? 0) > 0 ? "instrument.updated" : "instrument.created",
      targetType: "instrument",
      targetId: input.symbol,
      ip,
      after: input,
    });

    return NextResponse.json({ ok: true, symbol: input.symbol });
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

  const symbol = new URL(request.url).searchParams.get("id")?.trim();
  if (!symbol) {
    return NextResponse.json({ ok: false, error: "Provide an instrument symbol via ?id=." }, { status: 400 });
  }

  const parsed = await parseJson(request, instrumentUpsertSchema.partial());
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const patch = parsed.data;

  try {
    const [current] = await db.select().from(instruments).where(eq(instruments.symbol, symbol)).limit(1);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Instrument not found." }, { status: 404 });
    }

    const next = {
      symbol,
      name: patch.name ?? current.name,
      assetClass: patch.assetClass ?? current.assetClass,
      basePrice: patch.basePrice !== undefined ? String(patch.basePrice) : current.basePrice,
      decimals: patch.decimals ?? current.decimals,
      enabled: patch.enabled ?? current.enabled,
    };

    await db
      .update(instruments)
      .set({
        name: next.name,
        assetClass: next.assetClass,
        basePrice: next.basePrice,
        decimals: next.decimals,
        enabled: next.enabled,
      })
      .where(eq(instruments.symbol, symbol));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "instrument.updated",
      targetType: "instrument",
      targetId: symbol,
      ip,
      before: current,
      after: next,
    });

    return NextResponse.json({ ok: true, instrument: next });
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

  const symbol = new URL(request.url).searchParams.get("id")?.trim();
  if (!symbol) {
    return NextResponse.json({ ok: false, error: "Provide an instrument symbol via ?id=." }, { status: 400 });
  }

  try {
    const [current] = await db.select().from(instruments).where(eq(instruments.symbol, symbol)).limit(1);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Instrument not found." }, { status: 404 });
    }

    // Instruments are seed/configuration data: removal disables them rather
    // than deleting them, preserving historical trades that reference them.
    await db.update(instruments).set({ enabled: false }).where(eq(instruments.symbol, symbol));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "instrument.disabled",
      targetType: "instrument",
      targetId: symbol,
      ip,
      before: { enabled: current.enabled },
      after: { enabled: false },
    });

    return NextResponse.json({ ok: true, disabled: true, symbol });
  } catch (error) {
    return apiError(error);
  }
}
