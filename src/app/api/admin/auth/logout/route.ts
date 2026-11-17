import { NextResponse } from "next/server";
import { endSession, getSessionStaff } from "@/lib/auth/session";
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
  return NextResponse.json({ ok: true });
}
