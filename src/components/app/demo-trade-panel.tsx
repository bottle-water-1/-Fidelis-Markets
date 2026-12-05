"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { INSTRUMENTS, quoteFor, formatQuotePrice } from "@/lib/market";
import { cn, formatMoney } from "@/lib/utils";

const DURATIONS = [
  { label: "1m", value: 60 },
  { label: "5m", value: 300 },
  { label: "15m", value: 900 },
  { label: "30m", value: 1800 },
  { label: "1h", value: 3600 },
];

export function DemoTradePanel({
  balanceCents,
  initialSymbol,
  tradingPaused = false,
}: {
  balanceCents: number;
  initialSymbol?: string;
  tradingPaused?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [symbol, setSymbol] = useState(() =>
    INSTRUMENTS.some((item) => item.symbol === initialSymbol)
      ? initialSymbol!
      : (INSTRUMENTS[0]?.symbol ?? "BTC"),
  );
  const [direction, setDirection] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("100");
  const [leverage, setLeverage] = useState("1");
  const [duration, setDuration] = useState(300);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const instrument = useMemo(() => INSTRUMENTS.find((i) => i.symbol === symbol) ?? INSTRUMENTS[0], [symbol]);
  const quote = instrument ? quoteFor(instrument) : null;
  const amountNum = Number(amount) || 0;

  function place() {
    if (tradingPaused) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/demo/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          direction,
          amount: amountNum,
          leverage: Number(leverage) || 1,
          durationSeconds: duration,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Could not place trade.");
        return;
      }
      setMessage(`${direction.toUpperCase()} trade opened on ${symbol}.`);
      router.refresh();
    });
  }

  const selectCls =
    "h-10 w-full rounded-xl border border-line bg-ink-2/80 px-3 text-[0.82rem] text-fg focus:border-brand/60 focus:outline-none";
  const inputCls = selectCls;

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-[0.74rem] text-rose">{error}</div>}
      {message && <div className="rounded-lg border border-teal/30 bg-teal/10 px-3 py-2 text-[0.74rem] text-teal">{message}</div>}
      {tradingPaused && (
        <div className="rounded-lg border border-gold/30 bg-gold/[0.07] px-3 py-2 text-[0.74rem] leading-relaxed text-gold/90">
          Trading is paused for this account. Contact support if you need the status changed.
        </div>
      )}

      <label className="block min-w-0 space-y-1">
        <span className="text-[0.7rem] font-medium text-soft">Asset</span>
        <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className={selectCls}>
          {INSTRUMENTS.map((i) => (
            <option key={i.symbol} value={i.symbol}>
              {i.symbol} — {i.name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid min-w-0 grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setDirection("buy")}
          className={cn(
            "h-10 min-w-0 rounded-xl border text-[0.82rem] font-semibold transition-colors",
            direction === "buy" ? "border-teal/40 bg-teal/15 text-teal" : "border-line bg-ink-2/60 text-muted hover:text-soft",
          )}
        >
          <span className="inline-flex items-center justify-center gap-1.5"><Icon name="TrendingUp" size={15} /> BUY</span>
        </button>
        <button
          type="button"
          onClick={() => setDirection("sell")}
          className={cn(
            "h-10 min-w-0 rounded-xl border text-[0.82rem] font-semibold transition-colors",
            direction === "sell" ? "border-rose/40 bg-rose/15 text-rose" : "border-line bg-ink-2/60 text-muted hover:text-soft",
          )}
        >
          <span className="inline-flex items-center justify-center gap-1.5"><Icon name="TrendingDown" size={15} /> SELL</span>
        </button>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-3">
        <label className="block min-w-0 space-y-1">
          <span className="text-[0.7rem] font-medium text-soft">Amount (USD)</span>
          <input type="number" min={10} max={25000} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} />
        </label>
        <label className="block min-w-0 space-y-1">
          <span className="text-[0.7rem] font-medium text-soft">Leverage</span>
          <select value={leverage} onChange={(e) => setLeverage(e.target.value)} className={selectCls}>
            {[1, 2, 5, 10, 25, 50, 100].map((x) => (
              <option key={x} value={x}>{x}x</option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1">
        <span className="text-[0.7rem] font-medium text-soft">Duration</span>
        <div className="flex flex-wrap gap-1.5">
          {DURATIONS.map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() => setDuration(d.value)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-[0.74rem] font-semibold",
                duration === d.value ? "border-brand/40 bg-brand/15 text-brand-soft" : "border-line bg-ink-2/60 text-muted hover:text-soft",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-line bg-ink-2/50 p-3 text-[0.76rem]">
        <p className="font-semibold text-fg">Trade summary</p>
        <div className="mt-2 min-w-0 space-y-1 text-muted">
          <div className="flex min-w-0 justify-between gap-3"><span>Asset</span><span className="min-w-0 break-words text-right text-soft">{symbol}</span></div>
          <div className="flex min-w-0 justify-between gap-3"><span>Price</span><span className="tabular min-w-0 break-words text-right text-soft">{quote ? formatQuotePrice(quote.price, instrument?.decimals ?? 2) : "—"}</span></div>
          <div className="flex min-w-0 justify-between gap-3"><span>Investment</span><span className="tabular min-w-0 break-words text-right text-soft">{formatMoney(Math.round(amountNum * 100))}</span></div>
          <div className="flex min-w-0 justify-between gap-3"><span>Max risk</span><span className="tabular min-w-0 break-words text-right text-rose">{formatMoney(Math.round(amountNum * 100))}</span></div>
          <div className="flex min-w-0 justify-between gap-3"><span>Trading balance</span><span className="tabular min-w-0 break-words text-right text-soft">{formatMoney(balanceCents)}</span></div>
        </div>
      </div>

      <Button
        type="button"
        className="w-full"
        loading={pending}
        onClick={place}
        disabled={tradingPaused || pending || amountNum < 10}
      >
        <Icon name="CandlestickChart" size={16} /> Place trade
      </Button>
    </div>
  );
}
