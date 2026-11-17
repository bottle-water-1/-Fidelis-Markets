import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import {
  createSession,
  findSessionByToken,
  revokeSession,
  rotateSessionToken,
  SESSION_COOKIE,
  touchSession,
  type Audience,
} from "@/lib/auth/session-core";
import { findStaffById } from "@/lib/staff";
import { findUserById } from "@/lib/users";
import { activeImpersonation, IMPERSONATION_COOKIE } from "@/lib/hardening";
import { can, type Permission, type StaffRole } from "@/lib/rbac";

export type SessionUser = {
  id: string;
  email: string;
  status: string;
  role: string;
  firstName: string;
  lastName: string;
  displayName: string;
  username: string | null;
  country: string | null;
  emailVerifiedAt: string | null;
  createdAt: string;
  viewAs?: { id: string; staffId: string; displayName: string } | null;
};

export type SessionStaff = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  totpEnabled: boolean;
};

async function requestMeta() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "127.0.0.1",
    userAgent: h.get("user-agent") ?? "unknown",
  };
}

export async function startUserSession(userId: string) {
  const meta = await requestMeta();
  const db = await getDb();
  const { token, expiresAt } = await createSession(db, {
    userId,
    audience: "user",
    ...meta,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE.user, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return expiresAt;
}

export async function startAdminSession(staffId: string) {
  const meta = await requestMeta();
  const db = await getDb();
  const { token, expiresAt } = await createSession(db, {
    userId: staffId,
    audience: "admin",
    ...meta,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE.admin, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return expiresAt;
}

export async function endSession(audience: Audience) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE[audience])?.value;
  if (token) {
    const db = await getDb();
    await revokeSession(db, token);
  }
  jar.set(SESSION_COOKIE[audience], "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  if (audience === "user") await setViewAsCookie(null);
}

/** Active support impersonation, if any. Never grants admin privileges. */
export async function getViewAsSession() {
  const jar = await cookies();
  const eventId = jar.get(IMPERSONATION_COOKIE)?.value;
  if (!eventId) return null;
  const db = await getDb();
  return activeImpersonation(db, eventId);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE.user)?.value;
  const viewAsId = jar.get(IMPERSONATION_COOKIE)?.value;
  if (!token && !viewAsId) return null;

  const db = await getDb();
  const viewAs = viewAsId ? await activeImpersonation(db, viewAsId) : null;
  const session = token ? await findSessionByToken(db, token, "user") : null;
  if (!session && !viewAs) return null;

  const user = await findUserById(db, viewAs?.userId ?? session!.userId);
  if (!user) return null;
  if (user.status === "suspended" || user.status === "closed") return null;

  return {
    id: user.id,
    email: user.email,
    status: user.status,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    username: user.username,
    country: user.country,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
    viewAs: viewAs
      ? { id: viewAs.id, staffId: viewAs.staffId, displayName: viewAs.displayName }
      : null,
  };
}

export async function getSessionStaff(): Promise<SessionStaff | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE.admin)?.value;
  if (!token) return null;

  const db = await getDb();
  const session = await findSessionByToken(db, token, "admin");
  if (!session) return null;
  await touchSession(db, token);

  const staff = await findStaffById(db, session.userId);
  if (!staff || staff.status !== "active") return null;

  return {
    id: staff.id,
    email: staff.email,
    name: staff.name,
    role: staff.role,
    totpEnabled: staff.totpEnabled,
  };
}

export async function requireUser(nextPath = "/dashboard"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

export async function requireStaff(allowedRoles?: StaffRole[]): Promise<SessionStaff> {
  const staff = await getSessionStaff();
  if (!staff) {
    redirect("/admin/login");
  }
  if (allowedRoles && !allowedRoles.includes(staff.role)) {
    redirect("/admin?denied=1");
  }
  return staff;
}

/** Server-side read and write gate for admin pages and APIs. */
export async function requireStaffPermission(permission: Permission): Promise<SessionStaff> {
  const staff = await requireStaff();
  if (!can(staff.role, permission)) {
    redirect("/admin?denied=1");
  }
  return staff;
}

/** Refresh a session: rotates the token and returns it for the response cookie. */
export async function refreshSession(audience: Audience) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE[audience])?.value;
  if (!token) return null;
  const db = await getDb();
  const rotated = await rotateSessionToken(db, token, audience);
  if (!rotated) return null;
  jar.set(SESSION_COOKIE[audience], rotated.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return rotated;
}

export async function setViewAsCookie(eventId: string | null) {
  const jar = await cookies();
  if (!eventId) {
    jar.set(IMPERSONATION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return;
  }
  jar.set(IMPERSONATION_COOKIE, eventId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export { SESSION_TTL } from "@/lib/auth/session-core";
