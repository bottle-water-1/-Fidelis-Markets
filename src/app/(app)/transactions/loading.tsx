import { SkeletonTable } from "@/components/ui/skeleton";

export default function TransactionsLoading() {
  return (
    <div className="space-y-5">
      <div>
        <div className="shimmer h-4 w-28 rounded bg-panel-2" />
        <div className="shimmer mt-4 h-8 w-72 rounded bg-panel-2" />
      </div>
      <SkeletonTable rows={10} cols={4} />
    </div>
  );
}
