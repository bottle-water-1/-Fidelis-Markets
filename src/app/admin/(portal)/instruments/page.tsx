import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { instruments } from "@/db/schema";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { InstrumentsManager } from "./instruments-manager";

export const metadata: Metadata = { title: "Instruments" };

export default async function AdminInstrumentsPage() {
  await requireStaffPermission("trading.manage");
  const db = await getDb();
  const rows = await db
    .select()
    .from(instruments)
    .orderBy(asc(instruments.assetClass), asc(instruments.symbol))
    .limit(500);
  const enabled = rows.filter((row) => row.enabled).length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Market catalog"
        title="Instruments"
        description="Add, edit, enable/disable, or remove symbols in the market catalog."
        badges={<Badge tone="gold" dot>Market prices</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Instruments" value={rows.length} icon={<Icon name="BarChart3" size={17} />} />
        <Stat label="Enabled" value={enabled} tone="up" icon={<Icon name="CheckCircle2" size={17} />} />
        <Stat label="Disabled" value={rows.length - enabled} tone="gold" icon={<Icon name="PauseCircle" size={17} />} />
      </div>

      <InstrumentsManager initial={rows.map((r) => ({ symbol: r.symbol, name: r.name, assetClass: r.assetClass, basePrice: String(r.basePrice), decimals: r.decimals, enabled: r.enabled }))} />
    </div>
  );
}
