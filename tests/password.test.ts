import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, passwordIssues, verifyPassword } from "@/lib/auth/password";

test("hashes and verifies a password", async () => {
  const hash = await hashPassword("Password123!");
  assert.ok(!hash.includes("Password123!"));
  assert.ok(hash.startsWith("$2"));
  assert.equal(await verifyPassword("Password123!", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
});

test("does not throw on malformed hashes", async () => {
  assert.equal(await verifyPassword("anything", "not-a-hash"), false);
});

test("reports concrete strength issues", () => {
  assert.deepEqual(passwordIssues("abc"), [
    "Use at least 8 characters",
    "Add an uppercase letter",
    "Add a number",
  ]);
  assert.deepEqual(passwordIssues("Password123!"), []);
});
