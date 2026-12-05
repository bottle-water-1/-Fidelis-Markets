import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { ProductManager, type ProductRecord } from "@/components/admin/product-manager";
import { botProducts } from "@/db/schema";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Trading Bots" };

export default async function AdminTradingBotsPage() {
  await requireStaffPermission("trading.manage");
  const db = await getDb();
  const rows = await db
    .select()
    .from(botProducts)
    .where(eq(botProducts.kind, "bot"))
    .orderBy(desc(botProducts.createdAt))
    .limit(200);
  const products: ProductRecord[] = rows.map((row) => ({
    id: row.id,
    kind: "bot",
    name: row.name,
    category: row.category,
    description: row.description ?? "",
    successRatePct: Number(row.successRatePct),
    dailyProfitPct: row.dailyProfitPct,
    durationDays: Number(row.durationDays),
    minInvestmentCents: Number(row.minInvestmentCents),
    maxInvestmentCents: Number(row.maxInvestmentCents),
    priceMonthlyCents: Number(row.priceMonthlyCents),
    tier: row.tier,
    features: Array.isArray(row.features) ? row.features : [],
    pairs: row.pairs ?? "",
    active: row.active,
  }));

  return (
    <ProductManager
      products={products}
      kind="bot"
      title="Trading bots"
      description="Manage automated trading bot details, visibility, and investment limits."
    />
  );
}
