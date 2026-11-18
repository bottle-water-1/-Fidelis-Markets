import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LiveTradingDesk } from "@/components/app/live-trading-desk";
import { MarketExplorer } from "@/components/app/market-explorer";
import { requireUser } from "@/lib/auth/session";
import { getQuotes, INSTRUMENTS } from "@/lib/market";

export const metadata: Metadata = { title: "Live trading" };

export default async function MarketsPage() {
  await requireUser("/trade/markets");
  const quotes = getQuotes();

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Live markets</Badge>
            <Badge tone="gold" dot>Simulated execution</Badge>
            <Badge tone="neutral">{INSTRUMENTS.length} instruments</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Live trading
          </h1>
          <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
            Watch live TradingView charts, scan the market and plan a setup. Unlike
            demo trading, this desk focuses on current market conditions — but no
            order is routed and no real funds are used.
          </p>
        </div>
        <ButtonLink href="/trade/demo" size="md" variant="secondary">
          <Icon name="FlaskConical" size={16} /> Open demo trading
        </ButtonLink>
      </div>

      <LiveTradingDesk initialQuotes={quotes} />

      <Card>
        <CardBody className="p-4 sm:p-5">
          <MarketExplorer initialQuotes={quotes} />
        </CardBody>
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-panel/60 px-4 py-3 text-[0.7rem] leading-relaxed text-muted">
        <Icon name="Info" size={15} className="mt-0.5 shrink-0" />
        <p>
          Past performance is not a reliable indicator of future results.
          Demonstration platform — no real funds are held. Live pricing is for
          informational and planning purposes only.
        </p>
      </div>
    </div>
  );
}
