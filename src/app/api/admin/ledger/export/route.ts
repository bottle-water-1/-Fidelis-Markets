import { apiError, csvResponse, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { searchLedger, type LedgerSearchRow } from "@/lib/ledger";

export const runtime = "nodejs";

const PAGE_SIZE = 200;
const MAX_EXPORT_ROWS = 2000;

export async function GET(request: Request) {
  const guard = await guardApi("ledger.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || undefined;
  const type = searchParams.get("type")?.trim() || undefined;

  try {
    const rows: LedgerSearchRow[] = [];
    let offset = 0;
    while (rows.length < MAX_EXPORT_ROWS) {
      const page = await searchLedger(db, { search, type, limit: PAGE_SIZE, offset });
      rows.push(...page.rows);
      if (page.rows.length < PAGE_SIZE || rows.length >= page.total) break;
      offset += PAGE_SIZE;
    }

    const csvRows = rows.flatMap((transaction) =>
      transaction.entries.map((entry) => ({
        id: transaction.id,
        type: transaction.type,
        reference: transaction.reference ?? "",
        created_at: transaction.createdAt,
        account: `${entry.ownerType}:${entry.ownerId}:${entry.kind}`,
        direction: entry.direction,
        amount_cents: entry.amountCents,
        currency: entry.currency,
      })),
    );

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.ledger_exported",
      ip,
      after: { transactions: rows.length, entries: csvRows.length, search: search ?? "", type: type ?? "" },
    });

    return csvResponse(csvRows, "ledger-export.csv");
  } catch (error) {
    return apiError(error);
  }
}
