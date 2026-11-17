import { authenticator } from "otplib";
import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { getSessionUser } from "@/lib/auth/session";
import { getUserSecurityFlags, setUserTotpSecret } from "@/lib/client-2fa";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const ip = clientIp(request);
  const limit = await rateLimit(`2fa-setup:${ip}:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const db = await getDb();
  const flags = await getUserSecurityFlags(db, user.id);
  if (!flags) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }
  if (flags.totpEnabled) {
    // Never re-expose the secret once 2FA is active.
    return NextResponse.json({ ok: true, enabled: true });
  }

  // Reuse a pending secret so reloading setup keeps showing the same QR code.
  const secret = flags.totpSecret ?? authenticator.generateSecret();
  if (!flags.totpSecret) {
    await setUserTotpSecret(db, user.id, secret);
  }

  const otpauthUrl = authenticator.keyuri(user.email, BRAND.name, secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
    margin: 1,
    width: 260,
    color: { dark: "#04060c", light: "#eaf0fa" },
  });

  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    actorEmail: user.email,
    action: "user.2fa_setup_started",
    targetType: "user",
    targetId: user.id,
    ip,
  });

  return NextResponse.json({
    ok: true,
    enabled: false,
    secret,
    otpauthUrl,
    qrDataUrl,
  });
}
