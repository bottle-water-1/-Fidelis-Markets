import { authenticator } from "otplib";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getUserSecurityFlags } from "@/lib/client-2fa";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const stepUpSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit authenticator code"),
});

/** Step-up check used before sensitive account changes. */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const ip = clientIp(request);
  const limit = await rateLimit(`2fa-verify:${ip}:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = await parseJson(request, stepUpSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  const flags = await getUserSecurityFlags(db, user.id);
  if (!flags?.totpEnabled || !flags.totpSecret) {
    return NextResponse.json(
      { error: "Two-factor authentication is not enabled." },
      { status: 409 },
    );
  }

  if (!authenticator.verify({ token: parsed.data.code, secret: flags.totpSecret })) {
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.2fa_verify_failed",
      targetType: "user",
      targetId: user.id,
      ip,
    });
    return NextResponse.json(
      { error: "That code is not valid.", code: "totp_invalid" },
      { status: 401 },
    );
  }

  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    actorEmail: user.email,
    action: "user.2fa_verified",
    targetType: "user",
    targetId: user.id,
    ip,
  });

  return NextResponse.json({ ok: true });
}
