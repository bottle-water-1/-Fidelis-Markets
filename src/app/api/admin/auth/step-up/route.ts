import { NextResponse } from "next/server";
import { authenticator } from "otplib";
import { getStaffPasswordHash, getStaffTotpSecret } from "@/lib/staff";
import { verifyPassword } from "@/lib/auth/password";
import { parseJson } from "@/lib/validation";
import { adminStepUpSchema } from "@/lib/validation-extended";
import { apiError, guardApi, stepUpRequired } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import {
  hasRecentStepUp,
  recordStepUp,
  STEP_UP_WINDOW_MS,
} from "@/lib/hardening";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const RATE_LIMIT = 8;
const RATE_WINDOW_MS = 10 * 60 * 1000;

export async function GET(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db } = guard;

  try {
    return NextResponse.json({
      ok: true,
      enabled: await stepUpRequired(db),
      recent: await hasRecentStepUp(db, staff.id),
      windowMs: STEP_UP_WINDOW_MS,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const parsed = await parseJson(request, adminStepUpSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const limit = await rateLimit(`admin-step-up:${staff.id}`, RATE_LIMIT, RATE_WINDOW_MS, db);
    if (!limit.ok) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "staff.step_up_rate_limited",
        ip,
      });
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait a few minutes." },
        { status: 429 },
      );
    }

    const { method } = parsed.data;
    let valid = false;
    if (method === "totp") {
      const secret = await getStaffTotpSecret(db, staff.id);
      valid = Boolean(
        secret && parsed.data.code && authenticator.check(parsed.data.code, secret),
      );
    } else {
      const hash = await getStaffPasswordHash(db, staff.id);
      valid = Boolean(
        hash && parsed.data.password && (await verifyPassword(parsed.data.password, hash)),
      );
    }

    if (!valid) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "staff.step_up_failed",
        ip,
        after: { method },
      });
      return NextResponse.json(
        { error: method === "totp" ? "That authenticator code is not valid." : "Password is incorrect." },
        { status: 401 },
      );
    }

    await recordStepUp(db, { staffId: staff.id, method, ip });
    return NextResponse.json({ ok: true, expiresAt: Date.now() + STEP_UP_WINDOW_MS });
  } catch (error) {
    return apiError(error);
  }
}
