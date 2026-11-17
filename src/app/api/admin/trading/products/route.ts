import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { queryRows } from "@/lib/db";
import { moneyToCents, parseJson } from "@/lib/validation";
import { botProductUpsertSchema } from "@/lib/validation-extended";
import { botProducts } from "@/db/schema";

export const runtime = "nodejs";

const activeSchema = z.object({
  id: z.string().trim().min(1),
  active: z.coerce.boolean(),
});

export async function GET(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 100, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const kind = url.searchParams.get("kind")?.trim();

    const products = await db
      .select()
      .from(botProducts)
      .where(kind ? eq(botProducts.kind, kind) : undefined)
      .orderBy(desc(botProducts.createdAt))
      .limit(limit)
      .offset(offset);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.bot_products_viewed",
      targetType: "bot_product",
      ip,
      after: { kind: kind ?? "all", count: products.length },
    });

    return NextResponse.json({ ok: true, products, limit, offset });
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

  const parsed = await parseJson(request, botProductUpsertSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const id = input.id ?? crypto.randomUUID();
    const values = {
      id,
      kind: input.kind,
      name: input.name,
      category: input.category,
      description: input.description,
      successRatePct: input.successRatePct,
      dailyProfitPct: input.dailyProfitPct,
      durationDays: input.durationDays,
      minInvestmentCents: moneyToCents(input.minInvestment),
      maxInvestmentCents: moneyToCents(input.maxInvestment),
      priceMonthlyCents: moneyToCents(input.priceMonthly),
      tier: input.tier,
      features: input.features,
      pairs: input.pairs,
      active: input.active,
    };
    if (values.maxInvestmentCents < values.minInvestmentCents) {
      return NextResponse.json(
        { ok: false, error: "Maximum investment must be at least the minimum." },
        { status: 400 },
      );
    }

    const [existing] = await queryRows<{ count: string | number }>(
      db,
      sql`select count(*)::int as count from bot_products where id = ${id}`,
    );

    await db
      .insert(botProducts)
      .values(values)
      .onConflictDoUpdate({
        target: botProducts.id,
        set: {
          kind: values.kind,
          name: values.name,
          category: values.category,
          description: values.description,
          successRatePct: values.successRatePct,
          dailyProfitPct: values.dailyProfitPct,
          durationDays: values.durationDays,
          minInvestmentCents: values.minInvestmentCents,
          maxInvestmentCents: values.maxInvestmentCents,
          priceMonthlyCents: values.priceMonthlyCents,
          tier: values.tier,
          features: values.features,
          pairs: values.pairs,
          active: values.active,
        },
      });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: Number(existing?.count ?? 0) > 0 ? "bot_product.updated" : "bot_product.created",
      targetType: "bot_product",
      targetId: id,
      ip,
      after: values,
    });

    return NextResponse.json({ ok: true, id, product: values });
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

  const parsed = await parseJson(request, activeSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const { id, active } = parsed.data;

  try {
    const [current] = await db.select().from(botProducts).where(eq(botProducts.id, id)).limit(1);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Product not found." }, { status: 404 });
    }
    await db.update(botProducts).set({ active }).where(eq(botProducts.id, id));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: active ? "bot_product.activated" : "bot_product.deactivated",
      targetType: "bot_product",
      targetId: id,
      ip,
      before: { active: current.active },
      after: { active },
    });

    return NextResponse.json({ ok: true, id, active });
  } catch (error) {
    return apiError(error);
  }
}
