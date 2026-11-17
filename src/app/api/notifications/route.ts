import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { listNotifications, markNotificationRead, unreadNotificationCount } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const markReadSchema = z.object({
  id: z.string().trim().optional(),
  all: z.boolean().optional(),
});

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const rawLimit = Number(new URL(request.url).searchParams.get("limit") ?? "30");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 30;
  const db = await getDb();
  const notifications = await listNotifications(db, user.id, limit);
  const unread = await unreadNotificationCount(db, user.id);

  return NextResponse.json({ ok: true, notifications, unread });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const parsed = await parseJson(request, markReadSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  // `markNotificationRead` always scopes by the session user's id, so another
  // client's notification can never be modified through this endpoint.
  if (parsed.data.all || !parsed.data.id) {
    await markNotificationRead(db, user.id);
  } else {
    await markNotificationRead(db, user.id, parsed.data.id);
  }

  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    actorEmail: user.email,
    action: "user.notifications_marked_read",
    targetType: "user",
    targetId: user.id,
    ip: clientIp(request),
    after: { id: parsed.data.id ?? null, all: parsed.data.all ?? false },
  });

  return NextResponse.json({ ok: true });
}
