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

  let resetToken: string | undefined;

  if (user) {
    const token = await createAuthToken(db, user.id, "password_reset");
    const exposeToken = await canExposeDemoSecrets(db);
    const site = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "https://fidelismarkets.com").replace(/\/$/, "");
    const resetUrl = `${site}/reset-password?token=${encodeURIComponent(token)}`;
    await notify(db, {
      userId: user.id,
      type: "security",
      title: "Reset your password",
      body: exposeToken
        ? `Use this one-time token to reset your password: ${token}`
        : "We received a request to reset your password. Use the link sent to your email to continue.",
    }, {
      email: {
        to: user.email,
        subject: "Reset your password",
        text: `We received a request to reset your Fidelis Markets password.\n\nReset link: ${resetUrl}\n\nIf you did not request this, you can ignore this message.`,
      },
    });
    if (exposeToken) {
      logger.info("auth.forgot_password.dev_sink", { userId: user.id, resetUrl });
      resetToken = token;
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

  // Never reveal whether the address is registered; the token is only handed
  // to the caller when local mock mode allows one-time secrets to be shown.
  return NextResponse.json(resetToken ? { ok: true, resetToken } : { ok: true });
}
