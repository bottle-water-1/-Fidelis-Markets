/**
 * Public-facing alias for the loan application endpoints. Credit applications
 * and loans are the same demo workflow; this path keeps the two labels in sync.
 */
export { GET, POST } from "@/app/api/loans/route";

export const runtime = "nodejs";
