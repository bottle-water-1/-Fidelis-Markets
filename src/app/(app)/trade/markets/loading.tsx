import { SkeletonTable } from "@/components/ui/skeleton";

export default function MarketsLoading() {
  return (
    <div className="space-y-5">
      <div>
        <div className="shimmer h-4 w-32 rounded bg-panel-2" />
        <div className="shimmer mt-4 h-8 w-80 rounded bg-panel-2" />
        <div className="shimmer mt-3 h-3 w-full max-w-xl rounded bg-panel-2" />
      </div>
      <SkeletonTable rows={8} cols={5} />
    </div>
  );
}
