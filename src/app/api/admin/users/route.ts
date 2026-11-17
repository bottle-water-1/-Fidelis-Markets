import { NextResponse } from "next/server";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { userCashBalanceCents } from "@/lib/ledger";
import { listUsers } from "@/lib/users";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || undefined;
  const status = searchParams.get("status")?.trim() || undefined;
  const limit = intParam(searchParams.get("limit"), 25, 100);
  const offset = intParam(searchParams.get("offset"), 0, 1_000_000);

  try {
    const result = await listUsers(db, { search, status, limit, offset });
    const users = await Promise.all(
      result.users.map(async (user) => ({
        ...user,
        balanceCents: await userCashBalanceCents(db, user.id),
      })),
    );

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.users_listed",
      ip,
      after: { search: search ?? "", status: status ?? "", limit, offset },
    });

    return NextResponse.json({ ok: true, users, total: result.total });
  } catch (error) {
    return apiError(error);
  }
}
