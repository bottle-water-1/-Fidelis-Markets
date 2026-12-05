import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { endSession, getSessionStaff, setViewAsCookie } from "@/lib/auth/session";
import {
  activeImpersonation,
  endImpersonation,
  IMPERSONATION_COOKIE,
} from "@/lib/hardening";
import { getDb } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (staff) {
    const db = await getDb();
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "staff.logout",
      ip: clientIp(request),
    });
  }
  await endSession("admin");

  // A view-as cookie is independent of the admin session cookie; clear it and
  // close its event so admin logout cannot leave a client session behind.
  const eventId = (await cookies()).get(IMPERSONATION_COOKIE)?.value;
  if (eventId) {
    const db = await getDb();
    const active = await activeImpersonation(db, eventId);
    if (active && staff && active.staffId === staff.id) {
      await endImpersonation(db, { eventId, staffId: staff.id });
    }
  }
  await setViewAsCookie(null);

  return NextResponse.json({ ok: true });
}
