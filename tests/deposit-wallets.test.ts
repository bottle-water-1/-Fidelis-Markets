import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import {
  activeWalletForMethod,
  defaultDepositWallets,
  depositWalletsSchema,
  getDepositWallets,
  normalizeDepositWallets,
  saveDepositWallets,
} from "@/lib/deposit-wallets";

let conn: TestDatabase | null = null;

afterEach(async () => {
  await conn?.close();
  conn = null;
});

test("deposit wallets default to one inactive row per method with no real address", () => {
  const wallets = defaultDepositWallets();
  assert.equal(wallets.length, 4);
  assert.deepEqual(
    wallets.map((wallet) => wallet.method),
    ["usdt_trc20", "usdt_erc20", "bitcoin", "ethereum"],
  );
  assert.ok(wallets.every((wallet) => wallet.address === "" && wallet.active === false));
  assert.equal(activeWalletForMethod(wallets, "usdt_trc20"), null);
});

test("normalisation merges valid stored rows and drops malformed data", () => {
  const wallets = normalizeDepositWallets([
    {
      method: "usdt_trc20",
      coin: "USDT",
      network: "TRON (TRC20)",
      address: "TDemoWalletAddress123",
      active: true,
    },
    { method: "bitcoin", address: " bad address " },
    { method: "unknown_method", address: "TUnknown123456" },
  ]);

  assert.equal(wallets.length, 4);
  assert.equal(wallets[0]?.address, "TDemoWalletAddress123");
  assert.equal(wallets[0]?.active, true);
  assert.equal(wallets[2]?.address, "");
  assert.equal(activeWalletForMethod(wallets, "usdt_trc20")?.coin, "USDT");
});

test("wallet schema rejects duplicate methods and unsafe address characters", () => {
  const base = defaultDepositWallets()[0]!;
  const duplicate = depositWalletsSchema.safeParse([base, base]);
  assert.equal(duplicate.success, false);

  const unsafe = depositWalletsSchema.safeParse([
    { ...base, address: "<script>alert(1)</script>" },
  ]);
  assert.equal(unsafe.success, false);
});

test("deposit wallets round-trip through settings and keep method order", async () => {
  conn = await freshDatabase();
  const wallets = defaultDepositWallets().map((wallet, index) => ({
    ...wallet,
    address: index === 1 ? "0xDemoWalletAddress987654" : "",
    active: index === 1,
  }));

  await saveDepositWallets(conn.db, wallets);
  const stored = await getDepositWallets(conn.db);

  assert.deepEqual(
    stored.map((wallet) => wallet.method),
    ["usdt_trc20", "usdt_erc20", "bitcoin", "ethereum"],
  );
  assert.equal(stored[1]?.address, "0xDemoWalletAddress987654");
  assert.equal(activeWalletForMethod(stored, "usdt_erc20")?.address, "0xDemoWalletAddress987654");
  assert.equal(activeWalletForMethod(stored, "bitcoin"), null);
});
