import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { consumeAuthToken } from "@/lib/auth-tokens";
import { revokeAllSessions } from "@/lib/auth/session-core";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { resetPasswordSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { withTiming } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = await rateLimit(`reset-password:${ip}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = await parseJson(request, resetPasswordSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  const userId = await consumeAuthToken(db, parsed.data.token, "password_reset");
  if (!userId) {
    return NextResponse.json(
      { error: "Reset link is invalid or has expired." },
      { status: 400 },
    );
  }

  await withTiming("auth.reset_password", { userId, ip }, async () => {
    const passwordHash = await hashPassword(parsed.data.password);
    await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
    // A password reset invalidates every existing client session.
    await revokeAllSessions(db, userId, "user");
    await notify(db, {
      userId,
      type: "security",
      title: "Password changed",
      body: "Your password was reset. If this was not you, contact support immediately.",
    });
    await recordAudit(db, {
      actorType: "user",
      actorId: userId,
      action: "user.password_reset",
      targetType: "user",
      targetId: userId,
      ip,
    });
  });

  return NextResponse.json({ ok: true });
}
