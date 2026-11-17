import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canExposeDemoSecrets } from "@/lib/demo-mode";
import { createAuthToken } from "@/lib/auth-tokens";
import { findUserByEmail } from "@/lib/users";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { forgotPasswordSchema } from "@/lib/validation-extended";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const parsed = await parseJson(request, forgotPasswordSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { email } = parsed.data;
  const limit = await rateLimit(`forgot-password:${ip}:${email}`, 5, 15 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const db = await getDb();
  const user = await findUserByEmail(db, email);

  if (user) {
    const token = await createAuthToken(db, user.id, "password_reset");
    const demo = await canExposeDemoSecrets(db);
    await notify(db, {
      userId: user.id,
      type: "security",
      title: "Reset your password",
      body: demo
        ? `Use this one-time token to reset your password: ${token}\nThis is a demo token — no email was sent.`
        : "If that account exists, a password reset link has been sent.",
    });
    if (demo) {
      logger.info("auth.forgot_password.dev_sink", { userId: user.id });
    }
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.password_reset_requested",
      targetType: "user",
      targetId: user.id,
      ip,
    });
  }

  // Never reveal whether the address is registered.
  return NextResponse.json({ ok: true });
}
