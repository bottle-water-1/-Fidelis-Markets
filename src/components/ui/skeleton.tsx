import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("shimmer rounded-lg border border-line/50 bg-panel/60", className)}
    />
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-panel/60 p-5", className)} aria-hidden>
      <div className="shimmer h-4 w-1/3 rounded bg-panel-2" />
      <div className="shimmer mt-4 h-8 w-2/3 rounded bg-panel-2" />
      <div className="shimmer mt-3 h-3 w-1/2 rounded bg-panel-2" />
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-2xl border border-line bg-panel/60 p-5" aria-hidden>
      <div className="shimmer h-4 w-40 rounded bg-panel-2" />
      <div className="mt-5 space-y-3">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((__, c) => (
              <div key={c} className="shimmer h-8 rounded bg-panel-2" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton({ title = true, cards = 4 }: { title?: boolean; cards?: number }) {
  return (
    <div className="space-y-5" role="status" aria-label="Loading content">
      {title && (
        <div>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-4 h-9 w-64" />
          <Skeleton className="mt-3 h-3 w-96 max-w-full" />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: cards }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
      <SkeletonTable />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
