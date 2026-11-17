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
    acceptTerms: true,
  });
  assert.equal(weak.success, false);

  const noConsent = registerSchema.safeParse({
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    password: "Password123",
    acceptTerms: false,
  });
  assert.equal(noConsent.success, false);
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
    withdrawalRequestSchema.safeParse({ method: "crypto", amount: 100, destination: "USDT TRC20 TTestWallet" }).success,
    true,
  );
});
