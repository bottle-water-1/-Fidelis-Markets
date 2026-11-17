import { NextResponse } from "next/server";
import { apiError, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { listPendingApprovals } from "@/lib/hardening";

export const runtime = "nodejs";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "secret",
  "totpsecret",
  "token",
  "verificationcode",
]);

function redactSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, nested]) => [
      key,
      SENSITIVE_KEYS.has(key.toLowerCase()) ? "[redacted]" : redactSecrets(nested),
    ]),
  );
}

export async function GET(request: Request) {
  const guard = await guardApi("ledger.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  try {
    const approvals = await listPendingApprovals(db);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.approvals_listed",
      ip,
      after: { count: approvals.length },
    });
    const safeApprovals = approvals.map((approval) => ({
      ...approval,
      payload: redactSecrets(approval.payload),
    }));
    return NextResponse.json({ ok: true, approvals: safeApprovals, total: safeApprovals.length });
  } catch (error) {
    return apiError(error);
  }
}
