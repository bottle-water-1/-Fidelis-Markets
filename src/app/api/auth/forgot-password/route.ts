import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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
    const code = await createAuthToken(db, user.id, "password_reset");
    await notify(db, {
      userId: user.id,
      type: "security",
      title: "Password reset code",
      body: "A 6-digit password reset code was sent to your email. It expires in 15 minutes.",
    }, {
      email: {
        to: user.email,
        subject: "Your password reset code",
        text: `Your Fidelis Markets password reset code is: ${code}\n\nThis code expires in 15 minutes. If you did not request this, you can ignore this message.`,
      },
    });
    // Server-side log only (never returned to the client).
    logger.info("auth.forgot_password.code_issued", { userId: user.id });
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

  // Never reveal whether the address is registered and never return the code.
  return NextResponse.json({ ok: true });
}
