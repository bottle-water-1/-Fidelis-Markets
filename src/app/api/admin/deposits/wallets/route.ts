import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import {
  DEPOSIT_WALLETS_SETTING_KEY,
  depositWalletsSchema,
  getDepositWallets,
  saveDepositWallets,
} from "@/lib/deposit-wallets";
import { firstIssue } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;

  const wallets = await getDepositWallets(guard.db);
  return NextResponse.json({ ok: true, wallets });
}

export async function PUT(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const wallets = depositWalletsSchema.parse(body);
    const before = await getDepositWallets(db);
    const saved = await saveDepositWallets(db, wallets);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "settings.deposit_wallets_updated",
      targetType: "setting",
      targetId: DEPOSIT_WALLETS_SETTING_KEY,
      ip,
      before: Object.fromEntries(before.map((w) => [w.method, Boolean(w.address)])),
      after: Object.fromEntries(saved.map((w) => [w.method, Boolean(w.address)])),
    });

    return NextResponse.json({ ok: true, wallets: saved });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: firstIssue(error) }, { status: 400 });
    }
    return apiError(error);
  }
}
