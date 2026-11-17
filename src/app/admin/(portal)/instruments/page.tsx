import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { instruments } from "@/db/schema";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Instruments" };

export default async function AdminInstrumentsPage() {
  await requireStaffPermission("trading.manage");
  const db = await getDb();
  const rows = await db
    .select()
    .from(instruments)
    .orderBy(asc(instruments.assetClass), asc(instruments.symbol))
    .limit(200);
  const enabled = rows.filter((row) => row.enabled).length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Market catalog"
        title="Instruments"
        description="Symbols and indicative base prices used by the simulated market and demo trading desk."
        badges={<Badge tone="gold" dot>Demo prices</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Instruments" value={rows.length} icon={<Icon name="BarChart3" size={17} />} />
        <Stat label="Enabled" value={enabled} tone="up" icon={<Icon name="CheckCircle2" size={17} />} />
        <Stat label="Disabled" value={rows.length - enabled} tone="gold" icon={<Icon name="PauseCircle" size={17} />} />
      </div>

      <AdminSection
        title="Symbol directory"
        subtitle="Manage availability from the trading API; history is preserved when a symbol is disabled."
        icon={<Icon name="CandlestickChart" size={16} />}
        bodyClassName="px-0 pb-0"
      >
        {rows.length === 0 ? (
          <AdminEmpty icon="BarChart3" title="No instruments configured" description="Seed the demo catalog to populate the market." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[0.76rem]">
              <thead className="border-b border-line/70 text-[0.66rem] uppercase tracking-[0.12em] text-muted">
                <tr>
                  <th className="px-5 py-3">Symbol</th>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Class</th>
                  <th className="px-5 py-3">Base price</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {rows.map((row) => (
                  <tr key={row.symbol} className="text-soft transition-colors hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-mono font-semibold text-white">{row.symbol}</td>
                    <td className="px-5 py-3">{row.name}</td>
                    <td className="px-5 py-3 text-muted">{titleCase(row.assetClass)}</td>
                    <td className="px-5 py-3 tabular">{row.basePrice}</td>
                    <td className="px-5 py-3">
                      <Badge tone={row.enabled ? "teal" : "neutral"} dot>
                        {row.enabled ? "Enabled" : "Disabled"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>
    </div>
  );
}
