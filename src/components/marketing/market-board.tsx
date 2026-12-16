"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { formatQuotePrice, type Quote } from "@/lib/market";
import { cn } from "@/lib/utils";

const DEFAULT_SYMBOLS = ["BTC", "ETH", "EURUSD", "AAPL", "XAUUSD", "SOL"];

function Spark({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return <span className="inline-block h-4 w-12" aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 48;
  const h = 16;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={cn("shrink-0", up ? "text-teal" : "text-rose")} aria-hidden="true">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" points={pts} />
    </svg>
  );
}

export function MarketBoard({
  initialQuotes = [],
  symbols = DEFAULT_SYMBOLS,
  className,
  compact = false,
}: {
  initialQuotes?: Quote[];
  symbols?: string[];
  className?: string;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [live, setLive] = useState<Quote[]>(initialQuotes);
  const [flash, setFlash] = useState<Record<string, "up" | "down" | null>>({});
  const prevRef = useRef<Record<string, number>>({});
  const historyRef = useRef<Record<string, number[]>>({});

  const symbolsKey = useMemo(() => symbols.join(","), [symbols]);

  useEffect(() => {
    const prev: Record<string, number> = {};
    const hist: Record<string, number[]> = { ...historyRef.current };
    for (const q of initialQuotes) {
      prev[q.symbol] = q.price;
      if (!hist[q.symbol]) hist[q.symbol] = [q.price];
    }
    prevRef.current = { ...prevRef.current, ...prev };
    historyRef.current = hist;
    if (initialQuotes.length > 0) setLive(initialQuotes);
  }, [initialQuotes]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/markets?symbols=${encodeURIComponent(symbolsKey)}`, { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (!alive || !json?.quotes) return;
        const next: Quote[] = json.quotes;
        const nextFlash: Record<string, "up" | "down" | null> = {};
        for (const q of next) {
          const prev = prevRef.current[q.symbol];
          if (!reduce && typeof prev === "number" && q.price !== prev) {
            nextFlash[q.symbol] = q.price > prev ? "up" : "down";
          }
          const arr = [...(historyRef.current[q.symbol] ?? [prev ?? q.price]), q.price].slice(-12);
          historyRef.current[q.symbol] = arr;
          prevRef.current[q.symbol] = q.price;
        }
        setLive(next);
        if (!reduce) {
          setFlash(nextFlash);
          window.setTimeout(() => { if (alive) setFlash({}); }, 450);
        }
      } catch {
        // keep last known quotes
      }
    };

    load();
    if (reduce) return () => { alive = false; };
    const id = window.setInterval(load, 5000);
    return () => { alive = false; window.clearInterval(id); };
  }, [symbolsKey, reduce]);

  const rows = live.length > 0 ? live : symbols.map((s) => ({ symbol: s, name: s, class: "crypto", price: 0, changePct: 0, changeAbs: 0, decimals: 2, volume: 0 } as Quote));

  return (
    <div className={cn("rounded-xl border border-line bg-panel/50", className)}>
      <div className="flex items-center justify-between gap-4 border-b border-line/70 px-4 py-3">
        <div>
          <p className="text-sm font-medium text-fg">Market board</p>
          {!compact && <p className="mt-1 text-xs text-muted">Live reference prices</p>}
        </div>
        <span className="inline-flex items-center gap-2 text-xs text-muted">
          <span className={cn("h-1.5 w-1.5 rounded-full bg-teal", !reduce && "animate-pulse")} />
          Live
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm">
          <thead>
            <tr className="border-b border-line/70 text-left text-xs text-muted">
              <th className="px-4 py-3 font-medium">Instrument</th>
              <th className="px-4 py-3 font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Change</th>
              {!compact && <th className="px-4 py-3 font-medium">Trend</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => {
              const up = q.changePct >= 0;
              const f = flash[q.symbol];
              return (
                <tr key={q.symbol} className="border-b border-line/50 last:border-b-0">
                  <td className="px-4 py-3 font-medium text-fg">{q.symbol}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "tabular inline-block rounded px-1 transition-colors duration-300",
                        f === "up" ? "bg-teal/10 text-teal" : f === "down" ? "bg-rose/10 text-rose" : "text-fg",
                      )}
                    >
                      {q.price ? formatQuotePrice(q.price, q.decimals) : "—"}
                    </span>
                  </td>
                  <td className={cn("px-4 py-3 tabular font-medium", up ? "text-teal" : "text-rose")}>
                    {q.price ? `${up ? "+" : ""}${q.changePct.toFixed(2)}%` : "—"}
                  </td>
                  {!compact && (
                    <td className="px-4 py-3">
                      <Spark values={historyRef.current[q.symbol] ?? (q.price ? [q.price] : [])} up={up} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}