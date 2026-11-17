import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { getPasswordHash } from "@/lib/users";
import { disableUserTotp } from "@/lib/client-2fa";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { clientTotpDisableSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const ip = clientIp(request);
  const limit = await rateLimit(`2fa-disable:${ip}:${user.id}`, 6, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = await parseJson(request, clientTotpDisableSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  const hash = await getPasswordHash(db, user.id);
  const valid = hash ? await verifyPassword(parsed.data.password, hash) : false;
  if (!valid) {
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.2fa_disable_failed",
      targetType: "user",
      targetId: user.id,
      ip,
    });
    return NextResponse.json({ error: "Password is incorrect." }, { status: 401 });
  }

  await disableUserTotp(db, user.id);
  await notify(db, {
    userId: user.id,
    type: "security",
    title: "Two-factor authentication disabled",
    body: "Your account no longer requires an authenticator code at sign-in.",
  });
  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    actorEmail: user.email,
    action: "user.2fa_disabled",
    targetType: "user",
    targetId: user.id,
    ip,
  });

  return NextResponse.json({ ok: true, totpEnabled: false });
}
