import { z } from "zod";
import { getSetting, setSetting, type Executor } from "@/lib/db";
import {
  DEPOSIT_METHODS,
  DEPOSIT_METHOD_META,
  type DepositMethod,
} from "@/lib/deposit-methods";

export const DEPOSIT_WALLETS_SETTING_KEY = "deposit_wallets";

const walletSchema = z.object({
  method: z.enum(DEPOSIT_METHODS),
  coin: z.string().trim().min(1).max(24),
  network: z.string().trim().min(1).max(80),
  // Empty is valid for an unconfigured row; a configured address must be safe
  // to render as text and to embed in a QR payload.
  address: z
    .string()
    .trim()
    .max(256, "Wallet address is too long")
    .refine(
      (value) => value === "" || /^[A-Za-z0-9][A-Za-z0-9._:@-]{7,255}$/.test(value),
      "Enter a valid address (at least 8 characters; letters, numbers and . _ : @ - only)",
    ),
  active: z.boolean().default(true),
});

export const depositWalletsSchema = z
  .array(walletSchema)
  .length(DEPOSIT_METHODS.length, "Configure one wallet row per payment method")
  .superRefine((wallets, ctx) => {
    const seen = new Set<DepositMethod>();
    for (const [index, wallet] of wallets.entries()) {
      if (seen.has(wallet.method)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "method"],
          message: "Only one wallet can be configured per payment method",
        });
      }
      seen.add(wallet.method);
    }
  });

export type DepositWallet = z.infer<typeof walletSchema>;

/** One editable row per rail, with safe defaults that never display a real address. */
export function defaultDepositWallets(): DepositWallet[] {
  return DEPOSIT_METHODS.map((method) => ({
    method,
    coin: DEPOSIT_METHOD_META[method].coin,
    network: DEPOSIT_METHOD_META[method].network,
    address: "",
    active: false,
  }));
}

/** Merge stored config over defaults so newly added rails always appear in admin. */
export function normalizeDepositWallets(value: unknown): DepositWallet[] {
  const defaults = defaultDepositWallets();
  if (!Array.isArray(value)) return defaults;

  const byMethod = new Map<string, unknown>();
  for (const row of value) {
    if (row && typeof row === "object" && "method" in row) {
      byMethod.set(String((row as { method: unknown }).method), row);
    }
  }

  return defaults.map((fallback) => {
    const candidate = byMethod.get(fallback.method);
    if (!candidate) return fallback;
    const parsed = walletSchema.safeParse({
      ...fallback,
      ...(candidate as Record<string, unknown>),
    });
    return parsed.success ? parsed.data : fallback;
  });
}

export async function getDepositWallets(exec: Executor): Promise<DepositWallet[]> {
  const raw = await getSetting(exec, DEPOSIT_WALLETS_SETTING_KEY);
  if (!raw) return defaultDepositWallets();
  try {
    return normalizeDepositWallets(JSON.parse(raw));
  } catch {
    return defaultDepositWallets();
  }
}

export async function saveDepositWallets(
  exec: Executor,
  wallets: DepositWallet[],
): Promise<DepositWallet[]> {
  const parsed = depositWalletsSchema.parse(wallets);
  const sorted = DEPOSIT_METHODS.map(
    (method) => parsed.find((wallet) => wallet.method === method)!,
  );
  await setSetting(exec, DEPOSIT_WALLETS_SETTING_KEY, JSON.stringify(sorted));
  return sorted;
}

/** A wallet is only usable when an address is present and the row is enabled. */
export function activeWalletForMethod(
  wallets: DepositWallet[],
  method: DepositMethod,
): DepositWallet | null {
  return (
    wallets.find((wallet) => wallet.method === method && wallet.active && wallet.address) ?? null
  );
}
