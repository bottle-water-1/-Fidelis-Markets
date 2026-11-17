import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { botProducts, botSubscriptions } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

export async function listBotProducts(exec: Executor, kind?: "bot" | "signal") {
  let q = exec.select().from(botProducts).where(eq(botProducts.active, true)).$dynamic();
  if (kind) q = q.where(and(eq(botProducts.active, true), eq(botProducts.kind, kind)));
  const rows = await exec.select().from(botProducts).where(kind ? and(eq(botProducts.active, true), eq(botProducts.kind, kind)) : eq(botProducts.active, true)).orderBy(desc(botProducts.createdAt));
  return rows;
}

export async function listAllBotProducts(exec: Executor) {
  return exec.select().from(botProducts).orderBy(botProducts.kind, desc(botProducts.createdAt));
}

export async function subscribeBotProduct(db: Db, input: { userId: string; productId: string; amountCents?: number }) {
  const [product] = await db.select().from(botProducts).where(eq(botProducts.id, input.productId)).limit(1);
  if (!product || !product.active) throw new Error("Product not available.");
  const amount = input.amountCents ?? 0;
  if (product.kind === "bot") {
    const min = Number(product.minInvestmentCents);
    const max = Number(product.maxInvestmentCents);
    if (amount < min || amount > max) throw new Error(`Investment must be between $${(min/100).toFixed(2)} and $${(max/100).toFixed(2)}.`);
  }
  const id = crypto.randomUUID();
  const endsAt = new Date(Date.now() + (product.durationDays || 30) * 86400_000);
  await db.insert(botSubscriptions).values({
    id, userId: input.userId, productId: product.id, amountCents: amount, status: "active", endsAt,
  });
  return id;
}

export async function listUserBotSubscriptions(exec: Executor, userId: string) {
  const rows = await exec
    .select({ sub: botSubscriptions, product: botProducts })
    .from(botSubscriptions)
    .leftJoin(botProducts, eq(botProducts.id, botSubscriptions.productId))
    .where(eq(botSubscriptions.userId, userId))
    .orderBy(desc(botSubscriptions.startedAt));
  return rows.map((r) => ({
    id: r.sub.id, productId: r.sub.productId, kind: r.product?.kind, name: r.product?.name,
    category: r.product?.category, amountCents: Number(r.sub.amountCents), status: r.sub.status,
    startedAt: r.sub.startedAt.toISOString(), endsAt: r.sub.endsAt ? r.sub.endsAt.toISOString() : null,
  }));
}
