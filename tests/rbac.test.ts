import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  can,
  isStaffRole,
  permissionsFor,
} from "@/lib/rbac";

test("gives super admins every permission", () => {
  for (const permission of PERMISSIONS) {
    assert.equal(can("super_admin", permission), true, permission);
  }
});

test("keeps auditors read-only", () => {
  assert.equal(can("auditor", "audit.read"), true);
  assert.equal(can("auditor", "users.read"), true);
  assert.equal(can("auditor", "users.write"), false);
  assert.equal(can("auditor", "ledger.adjust"), false);
  assert.equal(can("auditor", "settings.manage"), false);
});

test("limits finance to money operations and read access", () => {
  assert.equal(can("finance", "deposits.review"), true);
  assert.equal(can("finance", "withdrawals.review"), true);
  assert.equal(can("finance", "ledger.adjust"), true);
  assert.equal(can("finance", "staff.manage"), false);
  assert.equal(can("finance", "cms.manage"), false);
});

test("gives support tickets and funding review but not ledger adjustments", () => {
  assert.equal(can("support", "tickets.manage"), true);
  assert.equal(can("support", "deposits.review"), true);
  assert.equal(can("support", "ledger.adjust"), false);
});

test("defines permissions for every role", () => {
  for (const role of STAFF_ROLES) {
    assert.ok(ROLE_PERMISSIONS[role].length > 0, role);
    assert.deepEqual(permissionsFor(role), ROLE_PERMISSIONS[role]);
  }
});

test("validates role strings", () => {
  assert.equal(isStaffRole("super_admin"), true);
  assert.equal(isStaffRole("hacker"), false);
});
