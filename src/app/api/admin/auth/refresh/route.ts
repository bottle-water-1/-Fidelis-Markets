import { NextResponse } from "next/server";
import { apiError, guardApi } from "@/lib/admin-api";
import { refreshSession } from "@/lib/auth/session";

export const runtime = "nodejs";

/** Rotates the current admin session token; the new cookie is set by refreshSession. */
export async function POST(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;

  try {
    const rotated = await refreshSession("admin");
    if (!rotated) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    return NextResponse.json({ ok: true, expiresAt: rotated.expiresAt });
  } catch (error) {
    return apiError(error);
  }
}
