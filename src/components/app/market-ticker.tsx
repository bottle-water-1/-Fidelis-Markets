"use client";

import { useEffect, useState } from "react";
import { formatQuotePrice, type Quote } from "@/lib/market";
import { cn } from "@/lib/utils";

const SYMBOLS = ["BTC", "ETH", "SOL", "EURUSD", "GBPUSD", "AAPL", "TSLA"];

export function MarketTicker({ initial }: { initial: Quote[] }) {
  const [quotes, setQuotes] = useState(initial);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/markets?symbols=${SYMBOLS.join(",")}`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Ticker unavailable");
        const json = (await response.json()) as { quotes?: Quote[] };
        if (active && Array.isArray(json.quotes) && json.quotes.length) {
          setQuotes(json.quotes);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="flex min-w-0 items-center gap-3 overflow-hidden" aria-label="Market price ticker">
      <span className="hidden shrink-0 items-center gap-1.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted xl:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-teal animate-pulse-ring" />
        Markets
      </span>
      <div className="flex min-w-0 flex-1 gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {quotes.slice(0, 6).map((quote) => (
          <div key={quote.symbol} className="flex shrink-0 items-center gap-1.5 text-[0.68rem]">
            <span className="font-semibold text-soft">{quote.symbol}</span>
            <span className="tabular text-white">{formatQuotePrice(quote.price, quote.decimals)}</span>
            <span
              className={cn(
                "tabular font-semibold",
                quote.changePct >= 0 ? "text-teal" : "text-rose",
              )}
            >
              {quote.changePct >= 0 ? "+" : ""}
              {quote.changePct.toFixed(2)}%
            </span>
          </div>
        ))}
        {failed && (
          <span className="shrink-0 text-[0.66rem] text-gold" title="Showing indicative prices">
            Indicative prices
          </span>
        )}
      </div>
    </div>
  );
}
