import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { changePasswordSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`change-password:${ip}:${user.id}`, 6, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });

  const parsed = await parseJson(request, changePasswordSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const db = await getDb();
  const rows = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  const row = rows[0];
  if (!row?.passwordHash) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  const ok = await verifyPassword(parsed.data.currentPassword, row.passwordHash);
  if (!ok) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return NextResponse.json({ error: "New password must be different from your current password." }, { status: 400 });
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));

  await notify(db, { userId: user.id, type: "security", title: "Password changed", body: "Your account password was changed. If this wasn't you, contact support immediately." });
  await recordAudit(db, { actorType: "user", actorId: user.id, actorEmail: user.email, action: "user.password_changed", targetType: "user", targetId: user.id, ip });

  return NextResponse.json({ ok: true });
}
