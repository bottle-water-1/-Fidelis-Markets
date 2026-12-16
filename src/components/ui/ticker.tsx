"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { formatQuotePrice, type Quote } from "@/lib/market";

function Spark({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return <span className="inline-block h-4 w-10" aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 40;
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

function strip(quote: Quote, flash: "up" | "down" | null, history: number[]) {
  const up = quote.changePct >= 0;
  return (
    <span className="inline-flex items-center gap-2.5 border-r border-line/70 px-5 py-2.5 text-[0.78rem]">
      <span className="font-semibold text-soft">{quote.symbol}</span>
      <span
        className={cn(
          "tabular rounded px-1 transition-colors duration-300",
          flash === "up" ? "bg-teal/10 text-teal" : flash === "down" ? "bg-rose/10 text-rose" : "text-fg",
        )}
      >
        {formatQuotePrice(quote.price, quote.decimals)}
      </span>
      <span className={cn("tabular font-medium", up ? "text-teal" : "text-rose")}>
        {up ? "+" : ""}
        {quote.changePct.toFixed(2)}%
      </span>
      <Spark values={history} up={up} />
    </span>
  );
}

export function PriceTicker({
  quotes,
  className,
  compact,
}: {
  quotes: Quote[];
  className?: string;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [live, setLive] = useState<Quote[]>(quotes);
  const [flash, setFlash] = useState<Record<string, "up" | "down" | null>>({});
  const prevRef = useRef<Record<string, number>>({});
  const historyRef = useRef<Record<string, number[]>>({});

  useEffect(() => {
    const prev: Record<string, number> = {};
    const hist: Record<string, number[]> = {};
    for (const q of quotes) { prev[q.symbol] = q.price; hist[q.symbol] = [q.price]; }
    prevRef.current = prev;
    historyRef.current = hist;
    setLive(quotes);
  }, [quotes]);

  useEffect(() => {
    if (reduce) return;
    const symbols = quotes.map((q) => q.symbol).join(",");
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/markets?symbols=${encodeURIComponent(symbols)}`, { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (!alive || !json?.quotes) return;
        const next: Quote[] = json.quotes;
        const nextFlash: Record<string, "up" | "down" | null> = {};
        for (const q of next) {
          const prev = prevRef.current[q.symbol];
          if (typeof prev === "number" && q.price !== prev) {
            nextFlash[q.symbol] = q.price > prev ? "up" : "down";
          }
          const arr = [...(historyRef.current[q.symbol] ?? [prev ?? q.price]), q.price].slice(-12);
          historyRef.current[q.symbol] = arr;
          prevRef.current[q.symbol] = q.price;
        }
        setLive(next);
        setFlash(nextFlash);
        window.setTimeout(() => { if (alive) setFlash({}); }, 450);
      } catch {
        // keep last known quotes
      }
    };
    const id = window.setInterval(tick, 5000);
    return () => { alive = false; window.clearInterval(id); };
  }, [quotes, reduce]);

  const doubled = useMemo(() => [...live, ...live], [live]);
  return (
    <div
      className={cn(
        "relative overflow-hidden border-y border-line/70 bg-ink-2/60",
        compact && "border-0 bg-transparent",
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-ink to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-ink to-transparent" />
      <div className={cn("flex items-center", !reduce && "marquee-track")}> 
        {doubled.map((q, i) => (
          <span key={`${q.symbol}-${i}`}>{strip(q, flash[q.symbol] ?? null, historyRef.current[q.symbol] ?? [q.price])}</span>
        ))}
      </div>
    </div>
  );
}
