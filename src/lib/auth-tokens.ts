import crypto from "node:crypto";
import { and, eq, isNull, gt } from "drizzle-orm";
import { authTokens } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

export type AuthTokenType = "email_verification" | "password_reset";

const TTL_MS: Record<AuthTokenType, number> = {
  email_verification: 24 * 60 * 60 * 1000,
  password_reset: 15 * 60 * 1000,
};

function hash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateResetCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

/** Creates a one-time token and returns the raw value for delivery to the user. */
export async function createAuthToken(
  db: Db,
  userId: string,
  type: AuthTokenType,
): Promise<string> {
  // Password reset uses a short 6-digit code delivered by email.
  // Email verification keeps the long opaque token used in links.
  const token = type === "password_reset" ? generateResetCode() : crypto.randomBytes(32).toString("base64url");
  // Invalidate previous unused tokens of the same type so only the latest code works.
  await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(authTokens.userId, userId), eq(authTokens.type, type), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({
    id: crypto.randomUUID(),
    userId,
    type,
    tokenHash: hash(token),
    expiresAt: new Date(Date.now() + TTL_MS[type]),
  });
  return token;
}

/**
 * Atomically consumes a valid one-time token. Returns the user id on success.
 * Uses a conditional UPDATE so two simultaneous redemptions cannot both succeed.
 */
export async function consumeAuthToken(
  db: Db,
  token: string,
  type: AuthTokenType,
): Promise<string | null> {
  const digest = hash(token);
  const rows = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, digest),
        eq(authTokens.type, type),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: authTokens.userId });
  return rows[0]?.userId ?? null;
}

export async function hasActiveToken(
  exec: Executor,
  userId: string,
  type: AuthTokenType,
): Promise<boolean> {
  const rows = await exec
    .select({ id: authTokens.id })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.userId, userId),
        eq(authTokens.type, type),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return Boolean(rows[0]);
}
