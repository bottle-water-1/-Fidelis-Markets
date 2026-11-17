import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import type { Executor } from "@/db/client";

/**
 * Small data-access helpers for client (non-staff) TOTP state. The TOTP columns
 * live on `users`, while `SessionUser` intentionally omits them, so these
 * functions keep the secret reads/writes in one auditable place.
 */

export type UserSecurityFlags = {
  totpEnabled: boolean;
  totpSecret: string | null;
  locale: string;
};

export async function getUserSecurityFlags(
  exec: Executor,
  userId: string,
): Promise<UserSecurityFlags | null> {
  const rows = await exec
    .select({
      totpEnabled: users.totpEnabled,
      totpSecret: users.totpSecret,
      locale: users.locale,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    totpEnabled: Boolean(row.totpEnabled),
    totpSecret: row.totpSecret ?? null,
    locale: row.locale,
  };
}

/** Stores a pending secret during setup. Never log the value passed here. */
export async function setUserTotpSecret(
  exec: Executor,
  userId: string,
  secret: string | null,
): Promise<void> {
  await exec.update(users).set({ totpSecret: secret }).where(eq(users.id, userId));
}

export async function enableUserTotp(
  exec: Executor,
  userId: string,
  secret: string,
): Promise<void> {
  await exec
    .update(users)
    .set({ totpSecret: secret, totpEnabled: true })
    .where(eq(users.id, userId));
}

export async function disableUserTotp(exec: Executor, userId: string): Promise<void> {
  await exec
    .update(users)
    .set({ totpSecret: null, totpEnabled: false })
    .where(eq(users.id, userId));
}
