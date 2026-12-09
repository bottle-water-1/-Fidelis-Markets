import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authTokens } from "@/db/schema";
import { getDb } from "@/lib/db";
import { canExposeDemoSecrets } from "@/lib/demo-mode";
import { createAuthToken } from "@/lib/auth-tokens";
import { findUserByEmail } from "@/lib/users";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { resendVerificationSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { BRAND } from "@/lib/brand";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const parsed = await parseJson(request, resendVerificationSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { email } = parsed.data;
  const limit = await rateLimit(`resend-verification:${ip}:${email}`, 5, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const db = await getDb();
  const user = await findUserByEmail(db, email);
  // In explicit demo/dev-sink mode the token may be returned to the screen for local testing.
  // Production deployments must not expose it.
  let issuedToken: string | undefined;

  if (user && user.status === "pending_verification") {
    // Supersede any still-live verification links before issuing a replacement.
    await db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(authTokens.userId, user.id),
          eq(authTokens.type, "email_verification"),
          isNull(authTokens.usedAt),
        ),
      );

    const token = await createAuthToken(db, user.id, "email_verification");
    const demo = await canExposeDemoSecrets(db);
    if (demo) issuedToken = token;
    await notify(db, {
      userId: user.id,
      type: "verification",
      title: "Verify your email",
      body: "A new email verification code was sent to your email address. It expires in 24 hours.",
    }, {
      email: {
        to: user.email,
        subject: `${BRAND.name} email verification code`,
        text: `Your ${BRAND.name} email verification code is:\n\n${token}\n\nEnter this code on the verification page to activate your account. This code expires in 24 hours. If you did not request this, you can ignore this message.`,
      },
    });
    logger.info("auth.resend_verification.issued", { userId: user.id, demo });
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.verification_resent",
      targetType: "user",
      targetId: user.id,
      ip,
    });
  }

  // Deliberately identical status whether or not the account exists; the token
  // is only present for a pending account in the explicit demo sink.
  return NextResponse.json({ ok: true, ...(issuedToken ? { verificationToken: issuedToken } : {}) });
}
