import { NextResponse } from "next/server";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { searchLedger } from "@/lib/ledger";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("ledger.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || undefined;
  const type = searchParams.get("type")?.trim() || undefined;
  const limit = intParam(searchParams.get("limit"), 50, 200);
  const offset = intParam(searchParams.get("offset"), 0, 1_000_000);

  try {
    const result = await searchLedger(db, { search, type, limit, offset });
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.ledger_searched",
      ip,
      after: { search: search ?? "", type: type ?? "", limit, offset },
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
