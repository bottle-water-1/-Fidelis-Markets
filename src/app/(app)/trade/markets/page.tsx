import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { DemoNotice } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { MarketExplorer } from "@/components/app/market-explorer";
import { requireUser } from "@/lib/auth/session";
import { getQuotes, INSTRUMENTS } from "@/lib/market";

export const metadata: Metadata = { title: "Markets" };

export default async function MarketsPage() {
  await requireUser("/trade/markets");
  const quotes = getQuotes();

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Trading markets</Badge>
            <Badge tone="neutral">{INSTRUMENTS.length} instruments</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Market overview
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            Search, filter and compare indicative demo pricing across every asset class.
          </p>
        </div>
        <ButtonLink href="/trade/demo" size="md">
          <Icon name="FlaskConical" size={16} /> Open demo trade
        </ButtonLink>
      </div>

      <DemoNotice compact />
      <Card>
        <CardBody className="p-4 sm:p-5">
          <MarketExplorer initialQuotes={quotes} />
        </CardBody>
      </Card>
    </div>
  );
}
