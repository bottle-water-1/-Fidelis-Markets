"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { useDismissableMenu } from "@/lib/use-dismissable-menu";

export function QuickTrade({ symbols }: { symbols: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const { open, setOpen, menuRef } = useDismissableMenu("quick-trade");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    symbol: symbols[0] ?? "BTC",
    direction: "buy",
    amount: "100",
    leverage: "1",
    durationSeconds: "900",
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/demo/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(json.error ?? "Could not place this demo trade.");
        return;
      }
      toast.success("Demo trade placed. Track it in your demo dashboard.");
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={menuRef} className="relative hidden md:block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="quick-trade-panel"
        className="inline-flex h-9 items-center gap-2 rounded-xl bg-brand/15 px-3 text-[0.78rem] font-semibold text-brand-soft ring-1 ring-brand/25 transition-colors hover:bg-brand/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
      >
        <Icon name="Zap" size={15} />
        Quick Trade
        <Icon name="ChevronDown" size={13} className={cn("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          id="quick-trade-panel"
          className="absolute right-0 top-11 z-50 w-[320px] rounded-2xl border border-line bg-panel p-4 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[0.86rem] font-bold text-white">Place a demo trade</p>
              <p className="text-[0.68rem] text-muted">Simulated execution · virtual funds</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close quick trade"
              className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-white"
            >
              <Icon name="X" size={14} />
            </button>
          </div>
          <form onSubmit={submit} className="space-y-3">
            <Select
              label="Instrument"
              name="quick-symbol"
              value={form.symbol}
              onChange={(event) => setForm({ ...form, symbol: event.target.value })}
            >
              {symbols.map((symbol) => (
                <option key={symbol} value={symbol}>
                  {symbol}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-2">
              {(["buy", "sell"] as const).map((direction) => (
                <button
                  key={direction}
                  type="button"
                  onClick={() => setForm({ ...form, direction })}
                  aria-pressed={form.direction === direction}
                  className={cn(
                    "h-9 rounded-xl border text-[0.76rem] font-bold uppercase tracking-wide",
                    form.direction === direction
                      ? direction === "buy"
                        ? "border-teal/40 bg-teal/15 text-teal"
                        : "border-rose/40 bg-rose/15 text-rose"
                      : "border-line text-muted hover:text-white",
                  )}
                >
                  {direction}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field
                label="Amount (USD)"
                name="quick-amount"
                type="number"
                min={10}
                max={25000}
                step="1"
                value={form.amount}
                onChange={(event) => setForm({ ...form, amount: event.target.value })}
                required
              />
              <Select
                label="Leverage"
                name="quick-leverage"
                value={form.leverage}
                onChange={(event) => setForm({ ...form, leverage: event.target.value })}
              >
                {[1, 2, 5, 10, 20].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </Select>
            </div>
            <Select
              label="Duration"
              name="quick-duration"
              value={form.durationSeconds}
              onChange={(event) => setForm({ ...form, durationSeconds: event.target.value })}
            >
              <option value="60">1 minute</option>
              <option value="300">5 minutes</option>
              <option value="900">15 minutes</option>
              <option value="1800">30 minutes</option>
              <option value="3600">1 hour</option>
            </Select>
            {error && (
              <p role="alert" className="rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-[0.72rem] text-rose">
                {error}
              </p>
            )}
            <Button type="submit" size="sm" className="w-full" loading={loading}>
              Place demo trade
            </Button>
            <p className="text-center text-[0.64rem] text-muted">
              Leverage magnifies gains and losses. All results are illustrative.
            </p>
          </form>
        </div>
      )}
    </div>
  );
}
