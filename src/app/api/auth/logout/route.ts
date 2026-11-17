import { NextResponse } from "next/server";
import { endSession, getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (user) {
    const db = await getDb();
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.logout",
      ip: clientIp(request),
    });
    logger.info("auth.logout", { userId: user.id });
  }
  await endSession("user");
  return NextResponse.json({ ok: true });
}
