import { test } from "node:test";
import assert from "node:assert/strict";
import { isInsufficientFunds, redirectToDeposit } from "@/lib/purchase-error";

test("detects structured insufficient-funds responses", () => {
  assert.equal(isInsufficientFunds(409, { code: "insufficient_funds", error: "Insufficient available balance." }), true);
});

test("detects legacy message-only insufficient-balance responses", () => {
  assert.equal(isInsufficientFunds(409, { error: "Insufficient available balance." }), true);
  assert.equal(isInsufficientFunds(409, { error: "Insufficient funds" }), true);
});

test("does not treat other 409s or statuses as insufficient funds", () => {
  assert.equal(isInsufficientFunds(409, { error: "You already have an active subscription." }), false);
  assert.equal(isInsufficientFunds(400, { code: "insufficient_funds" }), false);
  assert.equal(isInsufficientFunds(409, null), false);
});

test("redirects purchases to the deposit page", () => {
  const calls: string[] = [];
  redirectToDeposit({ push: (href) => calls.push(href) });
  assert.deepEqual(calls, ["/wallet/deposit"]);
});
