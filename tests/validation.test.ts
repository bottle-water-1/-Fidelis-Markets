import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adminLoginSchema,
  depositRequestSchema,
  loginSchema,
  registerSchema,
  totpEnableSchema,
  withdrawalRequestSchema,
} from "@/lib/validation";
import {
  botProductUpsertSchema,
  leaderUpsertSchema,
  planPatchSchema,
} from "@/lib/validation-extended";

test("normalises emails and accepts a valid registration", () => {
  const result = registerSchema.safeParse({
    firstName: "Ada",
    lastName: "Lovelace",
    email: "  ADA@Example.COM ",
    password: "Password123",
    country: "UK",
    acceptTerms: true,
  });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.email, "ada@example.com");
});

test("rejects weak passwords and missing consent", () => {
  const weak = registerSchema.safeParse({
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    password: "password",
    country: "USA",
    acceptTerms: true,
  });
  assert.equal(weak.success, false);

  const noConsent = registerSchema.safeParse({
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    password: "Password123",
    country: "USA",
    acceptTerms: false,
  });
  assert.equal(noConsent.success, false);
});

test("requires a country at registration", () => {
  const result = registerSchema.safeParse({
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    password: "Password123",
    acceptTerms: true,
  });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(result.error.issues.some((issue) => issue.path[0] === "country"));
  }
});

test("validates login and admin login payloads", () => {
  assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success, true);
  assert.equal(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success, false);
  assert.equal(
    adminLoginSchema.safeParse({
      email: "admin@fidelismarkets.demo",
      password: "x",
      code: "123456",
    }).success,
    true,
  );
});

test("requires exactly six digits for TOTP codes", () => {
  assert.equal(totpEnableSchema.safeParse({ code: "123456" }).success, true);
  assert.equal(totpEnableSchema.safeParse({ code: "12345" }).success, false);
  assert.equal(totpEnableSchema.safeParse({ code: "abcdef" }).success, false);
});

test("plan PATCH does not default omitted fields", () => {
  assert.deepEqual(planPatchSchema.parse({}), {});
  assert.deepEqual(planPatchSchema.parse({ active: false }), { active: false });
});

test("catalogue schemas accept seeded tiers and editable leader profiles", () => {
  const product = botProductUpsertSchema.parse({
    id: "s1111111-1111-4111-8111-111111111104",
    kind: "signal",
    name: "Premium Trading Signals",
    category: "mixed",
    successRatePct: 70,
    priceMonthly: 1500,
    tier: "Premium",
  });
  assert.equal(product.tier, "Premium");
  assert.equal(botProductUpsertSchema.safeParse({ ...product, tier: "Unknown" }).success, false);

  const leader = leaderUpsertSchema.parse({
    id: "smoke-leader",
    name: "Smoke Leader",
    riskLevel: "low",
    minAllocation: 100,
    status: "pending",
  });
  assert.equal(leader.status, "pending");
  assert.equal(leader.performancePct, "0");
  assert.equal(
    leaderUpsertSchema.safeParse({
      name: "Invalid Leader",
      riskLevel: "extreme",
      minAllocation: 100,
    }).success,
    false,
  );
});

test("deposits and withdrawals no longer accept bank transfer", () => {
  assert.equal(
    depositRequestSchema.safeParse({ method: "bank_transfer", amount: 100 }).success,
    false,
  );
  assert.equal(depositRequestSchema.safeParse({ method: "usdt_trc20", amount: 100 }).success, true);

  assert.equal(
    withdrawalRequestSchema.safeParse({ method: "bank_transfer", amount: 100, destination: "Bank acct 1234" }).success,
    false,
  );
  assert.equal(
    withdrawalRequestSchema.safeParse({ method: "usdt_trc20", amount: 100, destination: "USDT TRC20 TTestWallet" }).success,
    true,
  );
  assert.equal(
    withdrawalRequestSchema.safeParse({ method: "crypto", amount: 100, destination: "USDT TRC20 TTestWallet" }).success,
    false,
  );
});
