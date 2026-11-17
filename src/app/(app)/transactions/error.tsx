"use client";

import { RouteError } from "@/components/app/route-error";

export default function TransactionsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError reset={reset} title="your transaction history" />;
}
