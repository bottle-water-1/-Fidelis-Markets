import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { queryRows } from "@/db/client";
import {
  countActiveSessions,
  createSession,
  findSessionByToken,
  hashToken,
  revokeAllSessions,
  revokeSession,
} from "@/lib/auth/session-core";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

test("creates a hashed session token that resolves back to the user", async () => {
  const db = await fresh();
  const { token, expiresAt } = await createSession(db, { userId: "u1", audience: "user" });

  assert.ok(token.length > 20);
  assert.ok(new Date(expiresAt).getTime() > Date.now());

  const rows = await queryRows<{ token_hash: string }>(
    db,
    sql`select token_hash from sessions where user_id = ${"u1"}`,
  );
  const row = rows[0];
  assert.equal(row.token_hash, hashToken(token));
  assert.ok(!row.token_hash.includes(token));

  const session = await findSessionByToken(db, token, "user");
  assert.equal(session?.userId, "u1");
  assert.equal(session?.audience, "user");
});

test("does not resolve a token under the wrong audience", async () => {
  const db = await fresh();
  const { token } = await createSession(db, { userId: "staff1", audience: "admin" });
  assert.equal(await findSessionByToken(db, token, "user"), null);
  assert.ok(await findSessionByToken(db, token, "admin"));
});

test("rejects expired sessions", async () => {
  const db = await fresh();
  const { token } = await createSession(db, { userId: "u2", audience: "user" });
  await db.execute(
    sql`update sessions set expires_at = ${new Date(Date.now() - 1000)} where user_id = ${"u2"}`,
  );
  assert.equal(await findSessionByToken(db, token, "user"), null);
});

test("revokes one session or all sessions for a user", async () => {
  const db = await fresh();
  const a = await createSession(db, { userId: "u3", audience: "user" });
  const b = await createSession(db, { userId: "u3", audience: "user" });
  assert.equal(await countActiveSessions(db, "user"), 2);

  await revokeSession(db, a.token);
  assert.equal(await findSessionByToken(db, a.token, "user"), null);
  assert.ok(await findSessionByToken(db, b.token, "user"));

  await revokeAllSessions(db, "u3", "user");
  assert.equal(await findSessionByToken(db, b.token, "user"), null);
  assert.equal(await countActiveSessions(db, "user"), 0);
});

test("uses different lifetimes for clients and staff", async () => {
  const db = await fresh();
  const user = await createSession(db, { userId: "u4", audience: "user" });
  const admin = await createSession(db, { userId: "s1", audience: "admin" });

  const userDays = (new Date(user.expiresAt).getTime() - Date.now()) / 864e5;
  const adminHours = (new Date(admin.expiresAt).getTime() - Date.now()) / 36e5;

  assert.ok(userDays > 6.9);
  assert.ok(adminHours <= 12.1);
});
