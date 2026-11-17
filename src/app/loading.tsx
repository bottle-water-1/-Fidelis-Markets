import { PageSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-5 py-24 lg:px-8">
      <PageSkeleton />
    </div>
  );
}
