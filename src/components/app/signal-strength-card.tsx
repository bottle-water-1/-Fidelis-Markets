import type { CSSProperties } from "react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { signalStrengthInfo, SIGNAL_STRENGTH_TICKS } from "@/lib/signal-strength";

const FILL_CLASSES = {
  rose: "bg-rose",
  gold: "bg-[#f59e0b]",
  brand: "bg-brand",
  teal: "bg-teal",
} as const;

export function SignalStrengthCard({ value }: { value: number }) {
  const info = signalStrengthInfo(value);

  return (
    <section
      aria-labelledby="signal-strength-heading"
      className="panel-glow rounded-2xl border border-line bg-panel/80 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-soft">
            <Icon name="Gauge" size={18} />
          </span>
          <div className="min-w-0">
            <h2 id="signal-strength-heading" className="text-[0.92rem] font-bold text-fg">
              Signal strength
            </h2>
            <p className="text-[0.7rem] text-muted">Admin-set account signal level</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="tabular text-[1.15rem] font-extrabold text-fg">{info.value}%</span>
          <Badge tone={info.tone}>{info.level}</Badge>
        </div>
      </div>

      <div className="mt-4">
        <div
          role="progressbar"
          aria-label="Signal strength"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={info.value}
          className="h-2.5 w-full overflow-hidden rounded-full bg-ink-2 ring-1 ring-line"
        >
          <div
            className={cn("signal-fill h-full rounded-full", FILL_CLASSES[info.tone])}
            style={{ "--signal-fill": `${info.value}%` } as CSSProperties}
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1 text-[0.62rem] leading-tight text-muted sm:grid-cols-4 sm:text-[0.7rem]">
          {SIGNAL_STRENGTH_TICKS.map((tick) => (
            <span key={tick.value} className="min-w-0 break-words first:text-left last:text-right">
              {tick.value}% {tick.label}
            </span>
          ))}
        </div>
      </div>

      <p className="mt-3 text-[0.78rem] leading-relaxed text-soft">{info.message}</p>
    </section>
  );
}
