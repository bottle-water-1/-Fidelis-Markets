/**
 * Browser-safe withdrawal rail metadata.
 *
 * Shared by the payout form, request validation and the admin queue so the
 * rails offered to clients match the rails the database and ops team know.
 * Legacy rows may still hold `crypto`; `withdrawalMethodLabel` keeps those
 * readable without offering the old value to new requests.
 */
export const WITHDRAWAL_METHODS = [
  "usdt_trc20",
  "usdt_erc20",
  "bitcoin",
  "ethereum",
] as const;

export type WithdrawalMethod = (typeof WITHDRAWAL_METHODS)[number];

export const WITHDRAWAL_METHOD_LABELS: Record<WithdrawalMethod, string> = {
  usdt_trc20: "USDT (TRC20)",
  usdt_erc20: "USDT (ERC20)",
  bitcoin: "Bitcoin (BTC)",
  ethereum: "Ethereum (ETH)",
};

export const WITHDRAWAL_METHOD_META: Record<
  WithdrawalMethod,
  { coin: string; network: string; destinationLabel: string; destinationHint: string }
> = {
  usdt_trc20: {
    coin: "USDT",
    network: "TRON (TRC20)",
    destinationLabel: "TRC20 wallet address",
    destinationHint: "TRON address starting with T",
  },
  usdt_erc20: {
    coin: "USDT",
    network: "Ethereum (ERC20)",
    destinationLabel: "ERC20 wallet address",
    destinationHint: "Ethereum address starting with 0x",
  },
  bitcoin: {
    coin: "BTC",
    network: "Bitcoin",
    destinationLabel: "Bitcoin wallet address",
    destinationHint: "BTC address or Lightning-enabled wallet",
  },
  ethereum: {
    coin: "ETH",
    network: "Ethereum",
    destinationLabel: "Ethereum wallet address",
    destinationHint: "Ethereum address starting with 0x",
  },
};

/** Older requests were all stored as a single `crypto` rail. */
const LEGACY_METHOD_LABELS: Record<string, string> = {
  crypto: "Crypto wallet (legacy)",
};

export function isWithdrawalMethod(value: string): value is WithdrawalMethod {
  return (WITHDRAWAL_METHODS as readonly string[]).includes(value);
}

export function withdrawalMethodLabel(method: string): string {
  if (isWithdrawalMethod(method)) return WITHDRAWAL_METHOD_LABELS[method];
  return LEGACY_METHOD_LABELS[method] ?? method.replace(/_/g, " ");
}

export function withdrawalDestinationHint(method: string): string {
  return isWithdrawalMethod(method) ? WITHDRAWAL_METHOD_META[method].destinationHint : "Wallet address or network details";
}
