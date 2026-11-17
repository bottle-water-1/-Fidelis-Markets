import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { staffUsers } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";
import type { StaffRole } from "@/lib/rbac";

export type StaffRecord = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  status: string;
  totpEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

type StaffRow = typeof staffUsers.$inferSelect;

function mapStaff(row: StaffRow): StaffRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as StaffRole,
    status: row.status,
    totpEnabled: row.totpEnabled,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function findStaffByEmail(exec: Executor, email: string): Promise<StaffRecord | null> {
  const rows = await exec
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.email, email.trim().toLowerCase()))
    .limit(1);
  return rows[0] ? mapStaff(rows[0]) : null;
}

export async function findStaffById(exec: Executor, id: string): Promise<StaffRecord | null> {
  const rows = await exec.select().from(staffUsers).where(eq(staffUsers.id, id)).limit(1);
  return rows[0] ? mapStaff(rows[0]) : null;
}

export async function getStaffPasswordHash(exec: Executor, staffId: string): Promise<string | null> {
  const rows = await exec
    .select({ passwordHash: staffUsers.passwordHash })
    .from(staffUsers)
    .where(eq(staffUsers.id, staffId))
    .limit(1);
  return rows[0]?.passwordHash ?? null;
}

export async function getStaffTotpSecret(exec: Executor, staffId: string): Promise<string | null> {
  const rows = await exec
    .select({ totpSecret: staffUsers.totpSecret })
    .from(staffUsers)
    .where(eq(staffUsers.id, staffId))
    .limit(1);
  return rows[0]?.totpSecret ?? null;
}

export async function createStaff(
  db: Db,
  input: { email: string; name: string; role: StaffRole; passwordHash: string },
): Promise<StaffRecord> {
  const id = crypto.randomUUID();
  await db.insert(staffUsers).values({
    id,
    email: input.email.trim().toLowerCase(),
    name: input.name,
    passwordHash: input.passwordHash,
    role: input.role,
    status: "active",
  });
  const created = await findStaffById(db, id);
  if (!created) throw new Error("Failed to create staff user");
  return created;
}

export async function listStaff(exec: Executor): Promise<StaffRecord[]> {
  const rows = await exec.select().from(staffUsers).orderBy(staffUsers.createdAt);
  return rows.map(mapStaff);
}

export async function setStaffTotpSecret(exec: Executor, staffId: string, secret: string | null) {
  await exec
    .update(staffUsers)
    .set({ totpSecret: secret, totpEnabled: false })
    .where(eq(staffUsers.id, staffId));
}

export async function enableStaffTotp(exec: Executor, staffId: string) {
  await exec
    .update(staffUsers)
    .set({ totpEnabled: true })
    .where(eq(staffUsers.id, staffId));
}

export async function disableStaffTotp(exec: Executor, staffId: string) {
  await exec
    .update(staffUsers)
    .set({ totpSecret: null, totpEnabled: false })
    .where(eq(staffUsers.id, staffId));
}

export async function markStaffLogin(exec: Executor, staffId: string) {
  await exec
    .update(staffUsers)
    .set({ lastLoginAt: new Date() })
    .where(eq(staffUsers.id, staffId));
}

export async function staffStats(exec: Executor) {
  const rows = await queryRows<{ total: number; active: number; two_factor: number }>(
    exec,
    sql`
      select
        count(*)::int as total,
        count(*) filter (where status = 'active')::int as active,
        count(*) filter (where totp_enabled)::int as two_factor
      from staff_users
    `,
  );
  const row = rows[0];
  return {
    total: Number(row?.total ?? 0),
    active: Number(row?.active ?? 0),
    twoFactorEnabled: Number(row?.two_factor ?? 0),
  };
}
