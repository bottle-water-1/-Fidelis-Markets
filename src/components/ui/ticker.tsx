import { cn } from "@/lib/utils";
import { formatQuotePrice, type Quote } from "@/lib/market";

function strip(quote: Quote) {
  const up = quote.changePct >= 0;
  return (
    <span
      key={quote.symbol}
      className="inline-flex items-center gap-2.5 border-r border-line/70 px-5 py-2.5 text-[0.78rem]"
    >
      <span className="font-semibold text-soft">{quote.symbol}</span>
      <span className="tabular text-white">{formatQuotePrice(quote.price, quote.decimals)}</span>
      <span className={cn("tabular font-medium", up ? "text-teal" : "text-rose")}>
        {up ? "+" : ""}
        {quote.changePct.toFixed(2)}%
      </span>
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
  const doubled = [...quotes, ...quotes];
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
      <div className="marquee-track flex items-center">
        {doubled.map((q, i) => (
          <span key={`${q.symbol}-${i}`}>{strip(q)}</span>
        ))}
      </div>
    </div>
  );
}
