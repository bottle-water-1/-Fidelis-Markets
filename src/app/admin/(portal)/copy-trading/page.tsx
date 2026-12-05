import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import {
  CopyTradingManager,
  type CopyLeaderRecord,
} from "@/components/admin/copy-trading-manager";
import { copyLeaders } from "@/db/schema";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Copy Trading" };

export default async function AdminCopyTradingPage() {
  await requireStaffPermission("trading.manage");
  const db = await getDb();
  const rows = await db
    .select()
    .from(copyLeaders)
    .orderBy(desc(copyLeaders.createdAt))
    .limit(200);
  const leaders: CopyLeaderRecord[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    bio: row.bio ?? "",
    strategy: row.strategy ?? "",
    riskLevel: row.riskLevel,
    minAllocationCents: Number(row.minAllocationCents),
    performancePct: row.performancePct,
    winRatePct: Number(row.winRatePct),
    followers: Number(row.followers),
    status: row.status,
  }));

  return <CopyTradingManager leaders={leaders} />;
}
