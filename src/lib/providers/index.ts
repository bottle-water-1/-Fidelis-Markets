import "server-only";
import crypto from "node:crypto";
import { INSTRUMENTS, candlesFor, getQuote, getQuotes, quoteFor, type Instrument, type Quote } from "@/lib/market";
import { notify, type NotificationType } from "@/lib/notifications";
import type { Executor } from "@/db/client";
import { storageHealth } from "@/lib/storage";
import { logger } from "@/lib/logger";
import { config } from "@/lib/config";

/**
 * Adapter contracts. Each interface has a mock implementation today; a real
 * vendor can be dropped in behind the same surface without touching callers.
 * `PROVIDER_MODE` selects the implementation and defaults to mock.
 */

export type PaymentIntent = {
  id: string;
  method: string;
  amountCents: number;
  currency: string;
  reference: string;
  address?: string;
  network?: string;
  expiresAt: string;
  status: "awaiting_payment" | "confirming" | "confirmed" | "failed";
};

export interface PaymentsProvider {
  createDepositIntent(input: { method: string; amountCents: number; reference: string }): Promise<PaymentIntent>;
  confirmDeposit(intentId: string): Promise<PaymentIntent>;
  createPayout(input: { method: string; amountCents: number; destination: string; reference: string }): Promise<{ id: string; status: string }>;
  getStatus(intentId: string): Promise<string>;
}

export interface KycProvider {
  submitDocuments(input: { userId: string; documents: Array<{ type: string; path: string }> }): Promise<{ providerRef: string; status: string }>;
  getStatus(providerRef: string): Promise<string>;
}

export interface MarketDataProvider {
  listInstruments(): Instrument[];
  getQuote(symbol: string): Quote | null;
  listQuotes(symbols?: string[]): Quote[];
  candles(symbol: string, count?: number): ReturnType<typeof candlesFor>;
}

export interface ExecutionProvider {
  placeOrder(input: { symbol: string; side: "buy" | "sell"; amountCents: number; leverage: number }): Promise<{ fillPrice: number; slippageBps: number; status: string }>;
  cancelOrder(orderId: string): Promise<{ status: string }>;
  markToMarket(symbol: string): number;
}

export interface WalletProvider {
  supportedWallets(): Array<{ id: string; name: string }>;
  connect(walletId: string): Promise<{ address: string; chainId: number }>;
  signMessage(address: string, message: string): Promise<{ signature: string }>;
}

export interface NotificationProvider {
  send(input: { userId: string; type: NotificationType; title: string; body?: string; channel: "in_app" | "email" }): Promise<void>;
}

export interface StorageProvider {
  health(): Promise<{ ok: boolean; bucket: string; detail?: string }>;
}

const DEMO_ADDRESSES: Record<string, { address: string; network: string }> = {
  usdt_trc20: { address: "TQfidelisDemoTRC20WalletAddress9xK2", network: "TRC20" },
  usdt_erc20: { address: "0xF1DE1i5DemoERC20WalletAddress00000000000000000000", network: "ERC20" },
  bitcoin: { address: "bc1qfidelisdemo0bitcoinaddress00000000000000", network: "BTC" },
  ethereum: { address: "0xF1DE1i5DemoETHWalletAddress000000000000000000000", network: "ERC20" },
};

export const mockPaymentsProvider: PaymentsProvider = {
  async createDepositIntent({ method, amountCents, reference }) {
    const config = DEMO_ADDRESSES[method] ?? DEMO_ADDRESSES.usdt_trc20;
    return {
      id: `pi_demo_${crypto.randomUUID().slice(0, 12)}`,
      method,
      amountCents,
      currency: "USD",
      reference,
      address: config.address,
      network: config.network,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      status: "awaiting_payment",
    };
  },
  async confirmDeposit(intentId) {
    return {
      id: intentId,
      method: "demo",
      amountCents: 0,
      currency: "USD",
      reference: "",
      expiresAt: new Date().toISOString(),
      status: "confirmed",
    };
  },
  async createPayout({ method, amountCents, destination, reference }) {
    return { id: `po_demo_${crypto.randomUUID().slice(0, 12)}`, status: "processing", method, amountCents, destination, reference };
  },
  async getStatus() {
    return "confirmed";
  },
};

export const mockKycProvider: KycProvider = {
  async submitDocuments({ documents }) {
    return { providerRef: `kyc_demo_${documents.length}`, status: "submitted" };
  },
  async getStatus() {
    return "in_review";
  },
};

export const mockMarketDataProvider: MarketDataProvider = {
  listInstruments: () => INSTRUMENTS,
  getQuote,
  listQuotes: getQuotes,
  candles: candlesFor,
};

export const mockExecutionProvider: ExecutionProvider = {
  async placeOrder({ symbol, side, amountCents, leverage }) {
    const quote = quoteFor(INSTRUMENTS.find((i) => i.symbol === symbol) ?? INSTRUMENTS[0]);
    const slippageBps = side === "buy" ? 2 : -2;
    return {
      fillPrice: quote.price * (1 + slippageBps / 10_000),
      slippageBps,
      status: "filled",
      // amount and leverage are accepted to mirror a real execution request
      ...(amountCents > 0 && leverage >= 1 ? {} : {}),
    };
  },
  async cancelOrder() {
    return { status: "cancelled" };
  },
  markToMarket(symbol) {
    return getQuote(symbol)?.price ?? 0;
  },
};

export const mockWalletProvider: WalletProvider = {
  supportedWallets: () => [
    { id: "metamask", name: "MetaMask" },
    { id: "trust", name: "Trust Wallet" },
    { id: "coinbase", name: "Coinbase Wallet" },
    { id: "other", name: "Other WalletConnect wallet" },
  ],
  async connect(walletId) {
    const wallet = this.supportedWallets().find((w) => w.id === walletId);
    if (!wallet) throw new Error("Unsupported wallet");
    return {
      address: `0xDEMO${crypto.randomBytes(8).toString("hex").toUpperCase()}`,
      chainId: 1,
    };
  },
  async signMessage(address, message) {
    return {
      signature: `0x${crypto.createHash("sha256").update(`${address}:${message}`).digest("hex")}`,
    };
  },
};

export function notificationProvider(exec: Executor): NotificationProvider {
  return {
    async send({ userId, type, title, body, channel }) {
      if (channel === "in_app") {
        await notify(exec, { userId, type, title, body });
        return;
      }
      // Dev email sink: structured log only. A real ESP replaces this method.
      logger.info("notification.email", { userId, type, title, body, transport: "dev-sink" });
    },
  };
}

export const mockStorageProvider: StorageProvider = {
  health: storageHealth,
};

export type Providers = {
  payments: PaymentsProvider;
  kyc: KycProvider;
  marketData: MarketDataProvider;
  execution: ExecutionProvider;
  wallet: WalletProvider;
  storage: StorageProvider;
};

/**
 * Single access point for provider selection. Mock mode keeps the demo working;
 * live mode fails closed until real adapters are installed behind this factory.
 */
export function providers(): Providers {
  if (config.liveMode) {
    throw new Error(
      "PROVIDER_MODE=live is not configured. Install real payments, KYC, market data, execution, wallet and notification adapters before enabling live mode.",
    );
  }
  return {
    payments: mockPaymentsProvider,
    kyc: mockKycProvider,
    marketData: mockMarketDataProvider,
    execution: mockExecutionProvider,
    wallet: mockWalletProvider,
    storage: mockStorageProvider,
  };
}
