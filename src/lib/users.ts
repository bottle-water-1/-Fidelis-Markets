import crypto from "node:crypto";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { userProfiles, users } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";
import { ensureUserAccount, isUniqueViolation } from "@/lib/ledger";

export type UserRecord = {
  id: string;
  email: string;
  status: string;
  role: string;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  firstName: string;
  lastName: string;
  displayName: string;
  username: string | null;
  country: string | null;
  phone: string | null;
  adminNotes: string;
  locale: string;
  referralId: string | null;
};

const iso = (value: Date | string | null): string | null =>
  value ? new Date(value).toISOString() : null;

type UserJoinRow = {
  id: string;
  email: string;
  status: string;
  role: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  firstName: string | null;
  lastName: string | null;
  displayName: string | null;
  username: string | null;
  country: string | null;
  phone: string | null;
  adminNotes: string;
  locale: string;
  referralId: string | null;
};

function mapUser(row: UserJoinRow): UserRecord {
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    role: row.role,
    emailVerifiedAt: iso(row.emailVerifiedAt),
    lastLoginAt: iso(row.lastLoginAt),
    createdAt: new Date(row.createdAt).toISOString(),
    firstName: row.firstName ?? "",
    lastName: row.lastName ?? "",
    displayName: row.displayName ?? `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim(),
    username: row.username ?? null,
    country: row.country ?? null,
    phone: row.phone ?? null,
    adminNotes: row.adminNotes ?? "",
    locale: row.locale ?? "en",
    referralId: row.referralId ?? null,
  };
}

function baseQuery(exec: Executor) {
  return exec
    .select({
      id: users.id,
      email: users.email,
      status: users.status,
      role: users.role,
      emailVerifiedAt: users.emailVerifiedAt,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
      firstName: userProfiles.firstName,
      lastName: userProfiles.lastName,
      displayName: userProfiles.displayName,
      username: userProfiles.username,
      country: userProfiles.country,
      phone: userProfiles.phone,
      adminNotes: users.adminNotes,
      locale: users.locale,
      referralId: userProfiles.referralId,
    })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id));
}

export async function findUserByEmail(exec: Executor, email: string): Promise<UserRecord | null> {
  const rows = await baseQuery(exec)
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUserById(exec: Executor, id: string): Promise<UserRecord | null> {
  const rows = await baseQuery(exec).where(eq(users.id, id)).limit(1);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function getPasswordHash(exec: Executor, userId: string): Promise<string | null> {
  const rows = await exec
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0]?.passwordHash ?? null;
}

export type CreateUserInput = {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  country?: string;
  status?: string;
  locale?: string;
};

export async function createUser(db: Db, input: CreateUserInput): Promise<UserRecord> {
  const id = crypto.randomUUID();
  const email = input.email.trim().toLowerCase();
  const displayName = `${input.firstName} ${input.lastName}`.trim();
  const baseUsername = email.split("@")[0].replace(/[^a-z0-9._-]/gi, "").toLowerCase() || "client";
  const referralId = `${baseUsername.slice(0, 8)}${crypto.randomBytes(3).toString("hex")}`;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const username = `${baseUsername.slice(0, 20)}_${crypto.randomInt(1000, 9999)}`;
    try {
      await db.transaction(async (tx) => {
        await tx.insert(users).values({
          id,
          email,
          passwordHash: input.passwordHash,
          status: input.status ?? "active",
          locale: input.locale ?? "en",
          role: "client",
        });

        await tx.insert(userProfiles).values({
          userId: id,
          firstName: input.firstName,
          lastName: input.lastName,
          displayName,
          country: input.country ?? null,
          username,
          referralId,
        });

        await ensureUserAccount(tx as unknown as Executor, id, "cash");
      });

      const created = await findUserById(db, id);
      if (!created) throw new Error("Failed to create user");
      return created;
    } catch (error) {
      if (isUniqueViolation(error) && attempt < 4) continue;
      throw error;
    }
  }

  throw new Error("Failed to create user after several attempts");
}

export type UserListFilter = {
  search?: string;
  status?: string;
  limit?: number;
  offset?: number;
};

function buildFilters(filter: UserListFilter): SQL | undefined {
  const clauses: SQL[] = [];
  if (filter.search) {
    const needle = `%${filter.search.trim()}%`;
    const search = or(
      ilike(users.email, needle),
      ilike(userProfiles.displayName, needle),
      ilike(userProfiles.username, needle),
    );
    if (search) clauses.push(search);
  }
  if (filter.status) clauses.push(eq(users.status, filter.status));
  if (clauses.length === 0) return undefined;
  return and(...clauses);
}

export async function listUsers(exec: Executor, filter: UserListFilter = {}) {
  const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);
  const offset = Math.max(filter.offset ?? 0, 0);
  const where = buildFilters(filter);

  const rows = await baseQuery(exec)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(limit)
    .offset(offset);

  const countRows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where);

  return { users: rows.map(mapUser), total: Number(countRows[0]?.count ?? 0) };
}

export async function userStats(exec: Executor) {
  const rows = await queryRows<{ total: number; active: number; new_this_week: number }>(
    exec,
    sql`
      select
        count(*)::int as total,
        count(*) filter (where status = 'active')::int as active,
        count(*) filter (where created_at > now() - interval '7 days')::int as new_this_week
      from users
    `,
  );
  const row = rows[0];
  return {
    total: Number(row?.total ?? 0),
    active: Number(row?.active ?? 0),
    newThisWeek: Number(row?.new_this_week ?? 0),
  };
}

export async function markUserLogin(exec: Executor, userId: string) {
  await exec.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
}

export async function markEmailVerified(exec: Executor, userId: string) {
  await exec
    .update(users)
    .set({
      emailVerifiedAt: new Date(),
      // Verification is what activates a newly registered account.
      status: sql`case when ${users.status} = 'pending_verification' then 'active' else ${users.status} end`,
    })
    .where(eq(users.id, userId));
}

export async function setUserStatus(exec: Executor, userId: string, status: string) {
  await exec.update(users).set({ status }).where(eq(users.id, userId));
}
