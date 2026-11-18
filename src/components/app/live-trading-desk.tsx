"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { TradingViewWidget } from "@/components/app/tradingview-widget";
import { TRADINGVIEW_BASE_CONFIG, TRADINGVIEW_SCRIPTS } from "@/lib/tradingview";
import {
  ASSET_CLASS_LABELS,
  formatQuotePrice,
  type Quote,
} from "@/lib/market";
import { cn } from "@/lib/utils";

/** Maps an internal instrument to the closest public TradingView symbol. */
function tradingViewSymbol(quote: Quote): string {
  switch (quote.class) {
    case "crypto":
      return `BINANCE:${quote.symbol}USDT`;
    case "forex":
      return `FX:${quote.symbol}`;
    case "stocks":
      return `${quote.symbol === "BRK.B" ? "NYSE" : "NASDAQ"}:${quote.symbol}`;
    case "commodities":
      if (quote.symbol === "XAUUSD") return "OANDA:XAUUSD";
      if (quote.symbol === "WTI") return "TVC:USOIL";
      if (quote.symbol === "BRENT") return "TVC:UKOIL";
      return `TVC:${quote.symbol}`;
    case "bonds":
    case "indices":
      return `TVC:${quote.symbol}`;
  }
}

function unitsLabel(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value >= 100) return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return value.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

export function LiveTradingDesk({ initialQuotes }: { initialQuotes: Quote[] }) {
  const [quotes, setQuotes] = useState(initialQuotes);
  const [symbol, setSymbol] = useState(
    initialQuotes.find((quote) => quote.symbol === "BTC")?.symbol ?? initialQuotes[0]?.symbol ?? "BTC",
  );
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("1000");

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/markets", { cache: "no-store" });
        if (!response.ok) return;
        const json = await response.json().catch(() => null);
        if (active && Array.isArray(json?.quotes)) setQuotes(json.quotes as Quote[]);
      } catch {
        // Keep the last known quotes if the feed is temporarily unavailable.
      }
    };
    const timer = window.setInterval(() => void refresh(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const quote = useMemo(
    () => quotes.find((item) => item.symbol === symbol) ?? quotes[0] ?? null,
    [quotes, symbol],
  );

  const watchlist = useMemo(() => {
    const term = search.trim().toLowerCase();
    const source = term
      ? quotes.filter(
          (item) =>
            item.symbol.toLowerCase().includes(term) ||
            item.name.toLowerCase().includes(term),
        )
      : quotes;
    return source.slice(0, 40);
  }, [quotes, search]);

  const chartConfig = useMemo(() => {
    if (!quote) return null;
    return {
      ...TRADINGVIEW_BASE_CONFIG,
      symbol: tradingViewSymbol(quote),
      interval: "60",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      enable_publishing: false,
      allow_symbol_change: true,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com",
    };
  }, [quote]);

  const amountNumber = Number(amount);
  const estimatedUnits =
    quote && Number.isFinite(amountNumber) && amountNumber > 0
      ? amountNumber / quote.price
      : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gold/25 bg-gold/[0.05] px-4 py-3 text-[0.74rem] leading-relaxed text-gold/90">
        <Icon name="AlertCircle" size={16} className="shrink-0" />
        <p>
          <span className="font-semibold">Live prices, simulated workflow.</span> Chart
          data comes from TradingView. No order is routed anywhere, no real funds are
          held, and the demo trade button opens the virtual trading desk.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[260px_1fr_300px]">
        <Card className="xl:sticky xl:top-4">
          <CardHeader
            title="Watchlist"
            subtitle={`${quotes.length} instruments`}
            icon={<Icon name="Star" size={15} />}
          />
          <CardBody className="space-y-3">
            <Field
              id="live-watchlist-search"
              name="live-watchlist-search"
              type="search"
              placeholder="Symbol or name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              icon={<Icon name="Search" size={14} />}
            />
            <div className="max-h-[460px] space-y-1 overflow-y-auto pr-1">
              {watchlist.map((item) => {
                const up = item.changePct >= 0;
                const selected = item.symbol === symbol;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => setSymbol(item.symbol)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors",
                      selected
                        ? "border-brand/40 bg-brand/10"
                        : "border-transparent hover:border-line hover:bg-white/[0.03]",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[0.78rem] font-semibold text-white">
                        {item.symbol}
                      </span>
                      <span className="block truncate text-[0.65rem] text-muted">
                        {item.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block tabular text-[0.75rem] font-semibold text-white">
                        {formatQuotePrice(item.price, item.decimals)}
                      </span>
                      <span className={cn("block tabular text-[0.65rem]", up ? "text-teal" : "text-rose")}>
                        {up ? "+" : ""}{item.changePct.toFixed(2)}%
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={quote ? `${quote.symbol} · ${quote.name}` : "Live chart"}
            subtitle={
              quote
                ? `${ASSET_CLASS_LABELS[quote.class]} · TradingView chart`
                : "Market data unavailable"
            }
            action={<Badge tone="teal" dot>Live chart</Badge>}
            icon={<Icon name="CandlestickChart" size={16} />}
          />
          <CardBody>
            {chartConfig ? (
              <TradingViewWidget
                key={chartConfig.symbol as string}
                scriptSrc={TRADINGVIEW_SCRIPTS.advancedChart}
                config={chartConfig}
                height={460}
              />
            ) : (
              <div className="grid h-[460px] place-items-center rounded-xl border border-dashed border-line text-[0.8rem] text-muted">
                No chart available for this instrument.
              </div>
            )}
            <p className="mt-3 text-[0.68rem] leading-relaxed text-muted">
              TradingView supplies the chart. Quotes in the watchlist below are
              indicative demo values and refresh automatically.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Order worksheet"
            subtitle="Planning only — nothing is submitted"
            icon={<Icon name="Receipt" size={16} />}
          />
          <CardBody className="space-y-4">
            {quote ? (
              <>
                <div className="rounded-xl border border-line bg-ink-2/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.68rem] uppercase tracking-[0.12em] text-muted">
                      Current quote
                    </span>
                    <Badge tone={quote.changePct >= 0 ? "teal" : "rose"}>
                      {quote.changePct >= 0 ? "+" : ""}{quote.changePct.toFixed(2)}%
                    </Badge>
                  </div>
                  <p className="mt-1 font-display text-[1.4rem] font-extrabold tabular text-white">
                    {formatQuotePrice(quote.price, quote.decimals)}
                  </p>
                  <p className="text-[0.68rem] text-muted">{quote.symbol} · indicative</p>
                </div>

                <div>
                  <p className="mb-1.5 text-[0.78rem] font-medium text-soft">Direction</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(["buy", "sell"] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => setDirection(side)}
                        className={cn(
                          "rounded-xl border py-2 text-[0.78rem] font-bold uppercase tracking-wide transition-colors",
                          direction === side && side === "buy"
                            ? "border-teal/50 bg-teal/15 text-teal"
                            : direction === side && side === "sell"
                              ? "border-rose/50 bg-rose/15 text-rose"
                              : "border-line text-muted hover:border-line-2 hover:text-soft",
                        )}
                      >
                        {side}
                      </button>
                    ))}
                  </div>
                </div>

                <Field
                  label="Notional amount (USD)"
                  type="number"
                  min={10}
                  step="10"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  hint="Used only to calculate the estimate below."
                />

                <div className="space-y-2 rounded-xl border border-line bg-ink-2/40 p-3 text-[0.75rem]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Estimated units</span>
                    <span className="font-semibold tabular text-white">{unitsLabel(estimatedUnits)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Selected side</span>
                    <span className="font-semibold uppercase text-white">{direction}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Order status</span>
                    <span className="font-semibold text-gold">Not placed</span>
                  </div>
                </div>

                <ButtonLink href={`/trade/demo?symbol=${encodeURIComponent(quote.symbol)}`} className="w-full">
                  <Icon name="FlaskConical" size={15} /> Practice in demo
                </ButtonLink>

                <p className="text-[0.66rem] leading-relaxed text-muted">
                  This worksheet does not place trades, move balances or promise a
                  return. Use the demo desk to place a simulated order with virtual
                  funds.
                </p>
              </>
            ) : (
              <p className="text-[0.78rem] text-muted">Select an instrument to begin.</p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
