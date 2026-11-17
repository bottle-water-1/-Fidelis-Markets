"use client";

import { RouteError } from "@/components/app/route-error";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError reset={reset} title="your dashboard" />;
}
