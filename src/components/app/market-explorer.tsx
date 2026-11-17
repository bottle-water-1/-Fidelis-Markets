"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { Table, TableScroll, Td, Th } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import {
  ASSET_CLASS_LABELS,
  formatQuotePrice,
  formatVolume,
  type AssetClass,
  type Quote,
} from "@/lib/market";
import { cn } from "@/lib/utils";

const CLASS_ORDER: AssetClass[] = ["crypto", "stocks", "forex", "commodities", "bonds", "indices"];
const SEARCH_KEYS = ["symbol", "name", "class"] as const;

function QuoteTable({ quotes, label }: { quotes: Quote[]; label: string }) {
  if (quotes.length === 0) {
    return <EmptyState icon="Search" title="No instruments found" description="Try another symbol, name or asset class." />;
  }
  return (
    <TableScroll label={label} className="rounded-none border-0">
      <Table className="min-w-[720px]">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <Th>Asset</Th>
            <Th>Class</Th>
            <Th className="text-right">Price</Th>
            <Th className="text-right">24h change</Th>
            <Th className="text-right">Volume</Th>
            <Th className="text-right">Action</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/60">
          {quotes.map((quote) => {
            const up = quote.changePct >= 0;
            return (
              <tr key={quote.symbol} className="transition-colors hover:bg-white/[0.02]">
                <Td>
                  <p className="font-semibold text-white">{quote.symbol}</p>
                  <p className="mt-0.5 text-[0.68rem] text-muted">{quote.name}</p>
                </Td>
                <Td className="text-[0.74rem] text-muted">{ASSET_CLASS_LABELS[quote.class]}</Td>
                <Td className="tabular text-right font-semibold text-white">
                  {formatQuotePrice(quote.price, quote.decimals)}
                </Td>
                <Td className={cn("tabular text-right font-semibold", up ? "text-teal" : "text-rose")}>
                  {up ? "+" : ""}{quote.changePct.toFixed(2)}%
                </Td>
                <Td className="tabular text-right text-soft">{formatVolume(quote.volume)}</Td>
                <Td className="text-right">
                  <Link
                    href={`/trade/demo?symbol=${encodeURIComponent(quote.symbol)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-brand/30 bg-brand/10 px-2.5 py-1.5 text-[0.72rem] font-semibold text-brand-soft transition-colors hover:bg-brand/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                  >
                    Trade <Icon name="ArrowRight" size={12} />
                  </Link>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </TableScroll>
  );
}

export function MarketExplorer({ initialQuotes }: { initialQuotes: Quote[] }) {
  const [quotes, setQuotes] = useState(initialQuotes);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/markets", { cache: "no-store" });
        if (!response.ok) return;
        const json = await response.json().catch(() => null);
        if (active && Array.isArray(json?.quotes)) setQuotes(json.quotes as Quote[]);
      } catch {
        // Keep the last known demo quotes if the endpoint is unavailable.
      }
    };
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return quotes;
    return quotes.filter((quote) =>
      SEARCH_KEYS.some((key) => String(quote[key]).toLowerCase().includes(term)),
    );
  }, [quotes, search]);

  const tabs = useMemo(() => {
    const available = CLASS_ORDER.map((cls) => ({
      cls,
      label: ASSET_CLASS_LABELS[cls],
      items: filtered.filter((quote) => quote.class === cls),
    })).filter((group) => group.items.length > 0);

    return [
      {
        id: "all",
        label: <>All <span className="ml-1 text-muted">({filtered.length})</span></>,
        content: <QuoteTable quotes={filtered} label="All demo instruments" />,
      },
      ...available.map((group) => ({
        id: group.cls,
        label: <>{group.label} <span className="ml-1 text-muted">({group.items.length})</span></>,
        content: <QuoteTable quotes={group.items} label={`${group.label} demo instruments`} />,
      })),
    ];
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <Field
            id="market-search"
            label="Search instruments"
            name="search"
            type="search"
            autoComplete="off"
            placeholder="Symbol, name or asset class"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            icon={<Icon name="Search" size={16} />}
          />
        </div>
        <Badge tone="neutral" dot>Indicative demo pricing</Badge>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="Search"
          title="No matching instruments"
          description={`No demo instruments match “${search.trim()}”. Try a symbol such as BTC, AAPL or EURUSD.`}
        />
      ) : (
        <Tabs items={tabs} ariaLabel="Market categories" />
      )}

      <p className="text-[0.68rem] text-muted/70">
        Prices and volumes are simulated for demonstration only. They are not live market data or executable quotes.
      </p>
    </div>
  );
}
