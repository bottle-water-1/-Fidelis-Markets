import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { queryRows, type Db } from "@/db/client";
import { sql } from "drizzle-orm";
import { getSessionStaff, type SessionStaff } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/rbac";
import { clientIp } from "@/lib/rate-limit";
import { hasRecentStepUp, isIpAllowed, SecurityError } from "@/lib/hardening";
import { logger } from "@/lib/logger";

export type GuardResult =
  | { ok: true; staff: SessionStaff; db: Db; ip: string }
  | { ok: false; response: NextResponse };

/**
 * Single server-side gate for every admin API. Authentication, role → permission
 * mapping and the optional IP allowlist are checked before any handler work.
 */
export async function guardApi(permission: Permission, request?: Request): Promise<GuardResult> {
  const staff = await getSessionStaff();
  if (!staff) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (!can(staff.role, permission)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "You do not have permission for this action" }, { status: 403 }),
    };
  }
  const db = await getDb();
  const ip = request ? clientIp(request) : "127.0.0.1";
  if (request && !(await isIpAllowed(db, ip))) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Your IP address is not allowed" }, { status: 403 }),
    };
  }
  return { ok: true, staff, db, ip };
}

export async function stepUpRequired(exec: Db): Promise<boolean> {
  const rows = await queryRows<{ value: string }>(
    exec,
    sql`select value from settings where key = 'step_up_required'`,
  );
  return rows[0]?.value === "true";
}

/**
 * Returns a 428 response when step-up is enabled and the staff member has not
 * re-authenticated recently. Returns null when the action may proceed.
 */
export async function enforceStepUp(db: Db, staffId: string): Promise<NextResponse | null> {
  if (!(await stepUpRequired(db))) return null;
  if (await hasRecentStepUp(db, staffId)) return null;
  return NextResponse.json(
    { error: "Step-up authentication required", code: "step_up_required" },
    { status: 428 },
  );
}

/** Normalises common domain errors into JSON responses for API route catch blocks. */
export function apiError(error: unknown): NextResponse {
  if (error instanceof SecurityError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.code === "step_up_required" ? 428 : error.code === "not_found" ? 404 : 403 },
    );
  }
  const name = error instanceof Error ? error.name : "";
  const status = name === "KycGateError" ? 403 : name === "LedgerError" ? 400 : 500;
  const message =
    status === 500 ? "Unexpected server error" : error instanceof Error ? error.message : "Request failed";
  if (status === 500) logger.error("api.unhandled", { error: message });
  return NextResponse.json({ error: message }, { status });
}

function csvCell(value: unknown): string {
  if (value == null) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** RFC-4180 CSV response with a UTF-8 BOM for spreadsheet compatibility. */
export function csvResponse(
  rows: Array<Record<string, unknown>>,
  filename: string,
): NextResponse {
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const lines = [
    columns.map(csvCell).join(","),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(",")),
  ];
  return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename.replace(/[^a-z0-9._-]/gi, "_")}"`,
      "cache-control": "no-store",
    },
  });
}

export function intParam(value: string | null | undefined, fallback: number, max = 200): number {
  const safeFallback = Math.min(Math.floor(fallback), max);
  if (value === null || value === undefined || value === "") return safeFallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.min(Math.floor(parsed), max) : safeFallback;
}
