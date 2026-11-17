import type { Metadata } from "next";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllTickets } from "@/lib/support";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Support" };

export default async function AdminSupportPage() {
  await requireStaff();
  const db = await getDb();
  const tickets = await listAllTickets(db, "all");
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Support</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Support tickets</h1><p className="mt-1 text-[0.85rem] text-muted">View and manage customer support requests.</p></div>
      <Card><CardHeader title="Tickets" subtitle={`${tickets.length} total`} /><CardBody className="px-0 pb-0">{tickets.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">No support tickets.</p>:<div className="divide-y divide-line/60">{tickets.map((t)=>(<div key={t.id} className="px-5 py-3 flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[0.82rem] font-semibold text-white">{t.subject}</p><p className="text-[0.7rem] text-muted">{t.name} · {t.email}</p><p className="text-[0.66rem] text-muted/70 mt-0.5">Updated {formatDateTime(t.updatedAt)}</p></div><StatusBadge status={t.status} /></div>))}</div>}</CardBody></Card>
    </div>
  );
}
