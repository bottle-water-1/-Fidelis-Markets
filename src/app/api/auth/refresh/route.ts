import { NextResponse } from "next/server";
import { refreshSession } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = await rateLimit(`auth-refresh:${ip}`, 60, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  // rotateSessionToken preserves the original absolute expiry.
  const rotated = await refreshSession("user");
  if (!rotated) {
    return NextResponse.json({ error: "Session is no longer valid." }, { status: 401 });
  }

  return NextResponse.json({ ok: true, expiresAt: rotated.expiresAt });
}
