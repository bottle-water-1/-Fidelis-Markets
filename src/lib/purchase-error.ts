/**
 * Shared handling for purchase API failures caused by an empty cash balance.
 * Server routes return 409 with `code: "insufficient_funds"`; some older
 * routes only return a message, so the text check keeps those covered too.
 */
export function isInsufficientFunds(status: number, body: unknown): boolean {
  if (status !== 409) return false;
  if (typeof body !== "object" || body === null) return false;

  const payload = body as { code?: unknown; error?: unknown };
  if (payload.code === "insufficient_funds") return true;

  if (typeof payload.error !== "string") return false;
  return /insufficient\s+(available\s+)?(balance|funds)/i.test(payload.error);
}

export function redirectToDeposit(router: { push: (href: string) => void }): void {
  router.push("/wallet/deposit");
}
