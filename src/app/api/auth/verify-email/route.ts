import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { consumeAuthToken } from "@/lib/auth-tokens";
import { markEmailVerified } from "@/lib/users";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { verifyEmailSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Verification tokens are single-use: `consumeAuthToken` atomically marks them
 * as used, so a second submission of the same token is rejected. A fresh token
 * can always be requested through `/api/auth/resend-verification`.
 */
export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = await rateLimit(`verify-email:${ip}`, 12, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = await parseJson(request, verifyEmailSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  const userId = await consumeAuthToken(db, parsed.data.token, "email_verification");
  if (!userId) {
    return NextResponse.json(
      { error: "Verification link is invalid or has expired." },
      { status: 400 },
    );
  }

  await markEmailVerified(db, userId);
  await notify(db, {
    userId,
    type: "verification",
    title: "Email verified",
    body: `Your email address is verified. Welcome to ${BRAND.name}.`,
  });
  await recordAudit(db, {
    actorType: "user",
    actorId: userId,
    action: "user.email_verified",
    targetType: "user",
    targetId: userId,
    ip,
  });

  return NextResponse.json({ ok: true });
}
