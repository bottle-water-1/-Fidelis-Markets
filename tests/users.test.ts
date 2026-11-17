import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { createUser, findUserByEmail, listUsers, userStats } from "@/lib/users";
import { userCashBalanceCents } from "@/lib/ledger";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

test("creates a user with profile, cash account and referral id", async () => {
  const db = await fresh();
  const user = await createUser(db, {
    firstName: "Grace",
    lastName: "Hopper",
    email: "grace@example.com",
    passwordHash: "hash",
    country: "USA",
  });

  assert.equal(user.email, "grace@example.com");
  assert.equal(user.displayName, "Grace Hopper");
  assert.ok(user.referralId);
  assert.ok(user.username);
  assert.equal(await userCashBalanceCents(db, user.id), 0);

  assert.equal((await findUserByEmail(db, "GRACE@example.com"))?.id, user.id);
});

test("rejects duplicate emails case-insensitively", async () => {
  const db = await fresh();
  await createUser(db, {
    firstName: "A",
    lastName: "B",
    email: "dup@example.com",
    passwordHash: "hash",
  });

  await assert.rejects(
    createUser(db, {
      firstName: "C",
      lastName: "D",
      email: "DUP@example.com",
      passwordHash: "hash",
    }),
  );

  assert.equal((await listUsers(db)).total, 1);
});

test("searches and paginates users", async () => {
  const db = await fresh();
  for (const name of ["Ada", "Liam", "Sofia"]) {
    await createUser(db, {
      firstName: name,
      lastName: "Demo",
      email: `${name.toLowerCase()}@example.com`,
      passwordHash: "hash",
    });
  }
  assert.equal((await listUsers(db, { search: "liam" })).total, 1);
  assert.equal((await listUsers(db, { limit: 2 })).users.length, 2);
  assert.deepEqual(await userStats(db), { total: 3, active: 3, newThisWeek: 3 });
});
