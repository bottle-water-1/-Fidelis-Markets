import { authenticator } from "otplib";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { enableUserTotp, getUserSecurityFlags } from "@/lib/client-2fa";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { clientTotpEnableSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const ip = clientIp(request);
  const limit = await rateLimit(`2fa-enable:${ip}:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = await parseJson(request, clientTotpEnableSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  const flags = await getUserSecurityFlags(db, user.id);
  if (!flags?.totpSecret) {
    return NextResponse.json(
      { error: "Start two-factor setup first to generate a secret." },
      { status: 409 },
    );
  }
  if (!authenticator.verify({ token: parsed.data.code, secret: flags.totpSecret })) {
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.2fa_failed",
      targetType: "user",
      targetId: user.id,
      ip,
    });
    return NextResponse.json(
      { error: "That code did not match. Check your authenticator and try again." },
      { status: 401 },
    );
  }

  await enableUserTotp(db, user.id, flags.totpSecret);
  await notify(db, {
    userId: user.id,
    type: "security",
    title: "Two-factor authentication enabled",
    body: "Your account now requires a code from your authenticator app at sign-in.",
  });
  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    actorEmail: user.email,
    action: "user.2fa_enabled",
    targetType: "user",
    targetId: user.id,
    ip,
  });

  return NextResponse.json({ ok: true, totpEnabled: true });
}
