/**
 * Shared, browser-safe deposit rail metadata.
 *
 * This module is intentionally free of server-only imports so both the deposit
 * form and the payment page can use the same labels as the persistence layer.
 */
export const DEPOSIT_METHODS = [
  "usdt_trc20",
  "usdt_erc20",
  "bitcoin",
  "ethereum",
] as const;

export type DepositMethod = (typeof DEPOSIT_METHODS)[number];

export const DEPOSIT_METHOD_LABELS: Record<DepositMethod, string> = {
  usdt_trc20: "USDT (TRC20)",
  usdt_erc20: "USDT (ERC20)",
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
};

export const DEPOSIT_METHOD_META: Record<
  DepositMethod,
  { coin: string; network: string; shortLabel: string }
> = {
  usdt_trc20: { coin: "USDT", network: "TRON (TRC20)", shortLabel: "USDT · TRC20" },
  usdt_erc20: { coin: "USDT", network: "Ethereum (ERC20)", shortLabel: "USDT · ERC20" },
  bitcoin: { coin: "BTC", network: "Bitcoin", shortLabel: "BTC" },
  ethereum: { coin: "ETH", network: "Ethereum", shortLabel: "ETH" },
};

export function isDepositMethod(value: string): value is DepositMethod {
  return (DEPOSIT_METHODS as readonly string[]).includes(value);
}

export function depositMethodLabel(method: string): string {
  return isDepositMethod(method) ? DEPOSIT_METHOD_LABELS[method] : method.replace(/_/g, " ");
}
