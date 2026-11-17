import crypto from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { sessions } from "@/db/schema";
import type { Executor } from "@/db/client";

export type Audience = "user" | "admin";

export const SESSION_COOKIE: Record<Audience, string> = {
  user: "fm_user",
  admin: "fm_admin",
};

/** Session lifetime in seconds. Clients get 7 days, staff get 12 hours. */
export const SESSION_TTL: Record<Audience, number> = {
  user: 60 * 60 * 24 * 7,
  admin: 60 * 60 * 12,
};

/** Staff sessions also expire after 30 minutes of inactivity. */
export const IDLE_TIMEOUT_MS: Record<Audience, number> = {
  user: Number.POSITIVE_INFINITY,
  admin: 30 * 60 * 1000,
};

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export type SessionRecord = {
  id: string;
  userId: string;
  audience: Audience;
  expiresAt: string;
  createdAt: string;
};

export async function createSession(
  exec: Executor,
  input: { userId: string; audience: Audience; ip?: string | null; userAgent?: string | null },
): Promise<{ token: string; expiresAt: string }> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL[input.audience] * 1000);

  await exec.insert(sessions).values({
    id: crypto.randomUUID(),
    userId: input.userId,
    audience: input.audience,
    tokenHash: hashToken(token),
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    expiresAt,
  });

  return { token, expiresAt: expiresAt.toISOString() };
}

export async function findSessionByToken(
  exec: Executor,
  token: string,
  audience: Audience,
): Promise<SessionRecord | null> {
  const rows = await exec
    .select({
      id: sessions.id,
      userId: sessions.userId,
      audience: sessions.audience,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      expiresAt: sessions.expiresAt,
      revokedAt: sessions.revokedAt,
    })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, hashToken(token)), eq(sessions.audience, audience)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  if (row.revokedAt) return null;
  if (row.expiresAt.getTime() <= Date.now()) return null;
  // Staff sessions expire after a short idle window as well as the absolute TTL.
  if (audience === "admin" && Date.now() - row.lastSeenAt.getTime() > IDLE_TIMEOUT_MS.admin) {
    return null;
  }

  return {
    id: row.id,
    userId: row.userId,
    audience: row.audience as Audience,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

/**
 * Rotates a live session token (refresh). The old hash stops working
 * immediately; absolute expiry is preserved.
 */
export async function rotateSessionToken(
  exec: Executor,
  token: string,
  audience: Audience,
): Promise<{ token: string; expiresAt: string } | null> {
  const session = await findSessionByToken(exec, token, audience);
  if (!session) return null;
  const next = generateToken();
  await exec
    .update(sessions)
    .set({ tokenHash: hashToken(next) })
    .where(eq(sessions.id, session.id));
  return { token: next, expiresAt: session.expiresAt };
}

/** Marks a session as freshly seen. Used for idle-timeout enforcement. */
export async function touchSession(exec: Executor, token: string) {
  await exec
    .update(sessions)
    .set({ lastSeenAt: new Date() })
    .where(and(eq(sessions.tokenHash, hashToken(token)), sql`${sessions.revokedAt} is null`));
}

export async function revokeSession(exec: Executor, token: string) {
  await exec
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, hashToken(token)), sql`${sessions.revokedAt} is null`));
}

export async function revokeAllSessions(exec: Executor, userId: string, audience: Audience) {
  await exec
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(sessions.userId, userId),
        eq(sessions.audience, audience),
        sql`${sessions.revokedAt} is null`,
      ),
    );
}

export async function countActiveSessions(exec: Executor, audience: Audience): Promise<number> {
  const rows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(sessions)
    .where(
      and(
        eq(sessions.audience, audience),
        sql`${sessions.revokedAt} is null`,
        sql`${sessions.expiresAt} > now()`,
      ),
    );
  return Number(rows[0]?.count ?? 0);
}

export async function pruneExpiredSessions(exec: Executor) {
  await exec.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
